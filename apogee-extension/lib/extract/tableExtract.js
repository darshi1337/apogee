import { truncateWithNote } from "./fileLimits.js";

// One table block stays inside a 1000-character retrieval chunk.
const MIN_BLOCK_CHARS = 960;
// shortcut: only the first 256 columns are shown, raise it if real exports
// with wider sheets need summarizing.
const MAX_COLUMNS = 256;
const DELIMITERS = [",", ";", "\t", "|"];
// An amount or a count: 12, -3.5%, $1,234.50, (40).
const NUMBER = /^[-+(]?[$€£¥₹]?\d[\d.,]*%?\)?$/;
// A full date, ISO or day/month/year, with an optional time.
const DATE =
  /^(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2})|\d{1,2}[.-]\d{1,2}[.-]\d{4})(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?: ?(?:Z|[AP]M|[+-]\d{2}:?\d{2}))?)?$/i;
const MISSING = /^(?:na|n\/a|null|nan|-)?$/i;
// Rows below a candidate header that are compared with it.
const EVIDENCE_ROWS = 100;
// Lines sampled to tell a title's delimiters from the table's.
const DETECT_LINES = 10;

// The delimiter used most consistently outside quotes across the first lines.
// An export may put a title line above the header, and that line can itself
// contain a delimiter that is not the table's.
function detectDelimiter(source) {
  const perLine = [];
  let counts = new Map(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  let fieldStart = true;
  for (let i = 0; i < source.length && perLine.length < DETECT_LINES; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') continue;
      if (source[i + 1] === '"') i++;
      else quoted = false;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      perLine.push(counts);
      counts = new Map(DELIMITERS.map((d) => [d, 0]));
      fieldStart = true;
    } else {
      if (c === '"' && fieldStart) quoted = true;
      fieldStart = counts.has(c);
      if (fieldStart) counts.set(c, counts.get(c) + 1);
    }
  }
  perLine.push(counts);

  const score = (d) => {
    let best = 0;
    let streak = 0;
    let last = 0;
    let lines = 0;
    let total = 0;
    for (const counts of perLine) {
      const n = counts.get(d);
      if (!n) continue;
      lines++;
      total += n;
      streak = n === last ? streak + 1 : 1;
      last = n;
      if (streak > best) best = streak;
    }
    return [best, lines, total];
  };
  // Stable sort: a comma wins a tie, and no candidate at all.
  return [...DELIMITERS]
    .map((d) => [d, score(d)])
    .sort((a, b) => {
      for (let i = 0; i < 3; i++) {
        if (a[1][i] !== b[1][i]) return b[1][i] - a[1][i];
      }
      return 0;
    })[0][0];
}

// Keeps the first `keep` non-empty rows and only counts the rest: millions of
// short rows held at once run the tab out of memory.
function parseRows(source, delimiter, keep) {
  const rows = [];
  const widths = new Map();
  let count = 0;
  let row = [];
  let quoting = true;
  let recordStart = 0;
  let i = 0;
  while (i < source.length) {
    let field = "";
    if (quoting && source[i] === '"') {
      let from = i + 1;
      for (;;) {
        const quote = source.indexOf('"', from);
        if (quote < 0) {
          from = -1;
          break;
        }
        if (source[quote + 1] !== '"') {
          field += source.slice(from, quote);
          i = quote + 1;
          break;
        }
        field += source.slice(from, quote + 1);
        from = quote + 2;
      }
      // Never closed: the quotes are literal from this record on. Restarting
      // once, not per quote, keeps the parse linear.
      if (from < 0) {
        quoting = false;
        i = recordStart;
        row = [];
        continue;
      }
    }
    const start = i;
    while (
      i < source.length &&
      source[i] !== delimiter &&
      source[i] !== "\n" &&
      source[i] !== "\r"
    ) {
      i++;
    }
    row.push(field + source.slice(start, i));
    if (source[i] === delimiter) {
      i++;
      if (i < source.length) continue;
      row.push("");
    }
    if (source[i] === "\r" && source[i + 1] === "\n") i++;
    i++;
    if (row.some((cell) => cell.trim())) {
      const width = usedWidth(row);
      widths.set(width, (widths.get(width) ?? 0) + 1);
      if (rows.length < keep) rows.push(row);
      count++;
    }
    row = [];
    recordStart = i;
  }
  return { rows, count, widths };
}

function cellText(value) {
  const parts = value.replace(/\s+/g, " ").trim().split("|");
  // A pipe would read as a column edge, and a backslash before it would undo
  // the escape. Counted by hand: a regex for this is quadratic.
  for (let i = 0; i < parts.length - 1; i++) {
    let end = parts[i].length;
    while (end && parts[i][end - 1] === "\\") end--;
    parts[i] += parts[i].slice(end) + "\\";
  }
  return parts.join("|");
}

function usedWidth(row) {
  let width = row.length;
  while (width && !row[width - 1].trim()) width--;
  return width;
}

function kind(cell = "") {
  const value = cell.trim();
  if (MISSING.test(value)) return null;
  if (DATE.test(value)) return "date";
  return NUMBER.test(value) ? "number" : "text";
}

const wholeNumber = (cell = "") =>
  /^\d{1,15}$/.test(cell.trim()) ? Number(cell) : null;

// What the rows below say about `row`. In the columns they hold only numbers
// or only dates, it either names them (a cell of another kind, so a header) or
// holds one more of the same.
function compare(row, below) {
  let names = 0;
  const same = new Set();
  row.slice(0, MAX_COLUMNS).forEach((cell, column) => {
    const mine = kind(cell);
    if (!mine) return;
    const kinds = below.map((other) => kind(other[column])).filter(Boolean);
    if (kinds.length < 3 || kinds[0] === "text") return;
    if (kinds.some((other) => other !== kinds[0])) return;
    if (mine === kinds[0]) same.add(mine);
    else names++;
  });
  return { names, same };
}

// Whether the first full row is data, in a file that has no header row.
// Numbers over numbers alone prove nothing: years and store numbers are names.
function looksLikeData(row, below, { names, same }) {
  if (names || below.length < 3) return false;
  if (same.has("date")) return true;
  // Row numbers in the first column, but not the 0, 1, 2 that stands in for
  // column names.
  const first = wholeNumber(row[0]);
  if (
    first !== null &&
    [1, 2, 3].every((i) => wholeNumber(below[i - 1][0]) === first + i) &&
    wholeNumber(row[1]) !== first + 1
  ) {
    return true;
  }
  if (!same.has("number")) return false;
  // A category that keeps coming back. Joined files repeat their header, so
  // copies of the row do not count.
  const key = row.join("\0");
  const others = below.filter((other) => other.join("\0") !== key);
  return row.slice(0, MAX_COLUMNS).some((cell, column) => {
    if (kind(cell) !== "text") return false;
    const value = cell.trim();
    return others.filter((o) => o[column]?.trim() === value).length >= 2;
  });
}

const tableRow = (cells) => `| ${cells.join(" | ")} |`;

// Delimited text as Markdown tables in small blocks that each repeat the
// header. Later stages collapse whitespace and cut long input by characters,
// so this is what keeps every value next to its column name.
export function tableToText(
  source,
  { delimiter, maxChars, sourceTruncated = false },
) {
  let body = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const declared = body.match(/^sep=(.)(?:\r\n|\r|\n)/i);
  if (declared) body = body.slice(declared[0].length);
  const parsed = parseRows(
    body,
    delimiter ?? declared?.[1] ?? detectDelimiter(body),
    // Every row takes at least two characters of output, so no more can show.
    maxChars / 2,
  );
  const { rows, widths } = parsed;
  // The last record of a cut source is probably half a row.
  const count =
    sourceTruncated && parsed.count > 1 ? parsed.count - 1 : parsed.count;
  if (!count) return { text: "", truncated: false };

  // The usual width of the table, the narrower one on a tie.
  let mode = 1;
  let columns = 1;
  let seen = 0;
  for (const [width, times] of widths) {
    if (times > seen || (times === seen && width < mode)) {
      mode = width;
      seen = times;
    }
    columns = Math.max(columns, width);
  }
  const full = rows.findIndex((row) => usedWidth(row) >= mode);
  const plain = () => truncateWithNote(source, maxChars, "file", { cut: true });
  // Title lines alone fill the whole budget.
  if (full < 0 || full >= count) return plain();

  const below = rows.slice(full + 1, Math.min(count, full + 1 + EVIDENCE_ROWS));
  const evidence = compare(rows[full], below);
  const isData = looksLikeData(rows[full], below, evidence);
  // R writes its header one name short, above the row labels. A preamble line
  // can have that shape too.
  const above = rows[full - 1];
  let rHeader = false;
  if (above && mode > 2 && usedWidth(above) === mode - 1 && !evidence.names) {
    const numeric = above.some((cell) => NUMBER.test(cell.trim()));
    rHeader = evidence.same.size ? !(numeric && isData) : !numeric;
  }

  // shortcut: a headerless file of only text, or only numbers, shows its first
  // row as the header. So does a two-name line such as `Name,Acme` above a
  // table too short or too plain to tell it from R's header.
  let header = isData ? [] : rows[full];
  let preamble = full;
  let first = isData ? full : full + 1;
  if (rHeader) {
    header = above.length === mode - 1 ? ["", ...above] : above;
    preamble = full - 1;
    first = full;
  }
  const data = rows.slice(first, count);
  const dataCount = count - first;
  const shownColumns = Math.min(columns, MAX_COLUMNS);
  const cells = (row) =>
    Array.from({ length: shownColumns }, (_, i) => cellText(row[i] ?? ""));
  const head = [
    tableRow(cells(header).map((name, i) => name || `Column ${i + 1}`)),
    tableRow(Array(shownColumns).fill("---")),
  ].join("\n");

  const total = `${sourceTruncated ? "at least " : ""}${dataCount}`;
  let intro = `${sourceTruncated ? "Table: at least" : "Table:"} ${dataCount} rows, ${columns} columns`;
  if (columns > shownColumns) intro += ` (first ${shownColumns} shown)`;
  intro += isData && !rHeader ? ", no header row.\n" : ".\n";
  for (let i = 0; i < preamble && intro.length <= maxChars; i++) {
    intro += `${rows[i].map(cellText).filter(Boolean).join(" ")}\n`;
  }

  const target = Math.max(MIN_BLOCK_CHARS, 3 * head.length);
  const pieces = [intro + head];
  let length = pieces[0].length;
  let blockLength = length;
  for (const row of data) {
    const line = tableRow(cells(row));
    const newBlock =
      pieces.length > 1 && blockLength + 1 + line.length > target;
    const piece = newBlock ? `\n\n${head}\n${line}` : `\n${line}`;
    if (length + piece.length > maxChars) break;
    pieces.push(piece);
    length += piece.length;
    blockLength = newBlock ? piece.length - 2 : blockLength + piece.length;
  }

  let shown = pieces.length - 1;
  const note = () =>
    `\n\n[...table truncated: first ${shown} of ${total} rows shown...]`;
  const cut = sourceTruncated || shown < dataCount;
  while (cut && shown && length + note().length > maxChars) {
    length -= pieces.pop().length;
    shown--;
  }
  const text = pieces.join("") + (cut ? note() : "");
  // Not even one row fits beside the header: plain text keeps more than an
  // empty table would.
  if ((dataCount && !shown) || text.length > maxChars) return plain();
  return { text, truncated: cut || columns > shownColumns };
}
