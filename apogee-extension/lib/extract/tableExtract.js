import { truncateWithNote } from "./fileLimits.js";

// One table block stays inside a 1000-character retrieval chunk.
const MIN_BLOCK_CHARS = 960;
// shortcut: only the first 256 columns are shown, raise it if real exports
// with wider sheets need summarizing.
const MAX_COLUMNS = 256;
const DELIMITERS = [",", ";", "\t", "|"];
// An amount or a count: 12, -3.5%, $1,234.50, (40).
const NUMBER = /^[-+(]?[$€£¥₹]?\d[\d.,]*%?\)?$/;

// The delimiter most frequent outside quotes on the first line that has one.
// An export may put a title line, with no delimiter at all, above the header.
function detectDelimiter(source) {
  const counts = new Map(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  let fieldStart = true;
  let found = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') continue;
      if (source[i + 1] === '"') i++;
      else quoted = false;
    } else if (c === "\n" || c === "\r") {
      if (found) break;
      fieldStart = true;
    } else {
      if (c === '"' && fieldStart) quoted = true;
      fieldStart = counts.has(c);
      if (fieldStart) {
        counts.set(c, counts.get(c) + 1);
        found = true;
      }
    }
  }
  // Stable sort: a comma wins a tie, and no candidate at all.
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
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
  // shortcut: a file with no header row has its first row shown as the header,
  // and a two-name line such as `Name,Acme` or `Date,2024-01-01` above a
  // three-column table cannot be told from R's header without its row labels.
  // R column names that are numbers, such as years, are taken for preamble.
  // Compare cell types if that matters.
  const headerIndex = rows.findIndex((row) => {
    const width = usedWidth(row);
    if (width >= mode) return true;
    // One short is R's header, or a preamble line if it holds a number.
    return (
      width >= 2 &&
      width === mode - 1 &&
      !row.some((cell) => NUMBER.test(cell.trim()))
    );
  });
  const plain = () => truncateWithNote(source, maxChars, "file", { cut: true });
  // Title lines alone fill the whole budget.
  if (headerIndex < 0 || headerIndex >= count) return plain();
  // One name short of the usual width means unnamed row labels come first,
  // as R writes them.
  const header =
    rows[headerIndex].length === mode - 1
      ? ["", ...rows[headerIndex]]
      : rows[headerIndex];
  const data = rows.slice(headerIndex + 1, count);
  const dataCount = count - headerIndex - 1;
  const shownColumns = Math.min(columns, MAX_COLUMNS);
  const cells = (row) =>
    Array.from({ length: shownColumns }, (_, i) => cellText(row[i] ?? ""));
  const head = [
    tableRow(cells(header).map((name, i) => name || `Column ${i + 1}`)),
    tableRow(Array(shownColumns).fill("---")),
  ].join("\n");

  const total = `${sourceTruncated ? "at least " : ""}${dataCount}`;
  let intro = `${sourceTruncated ? "Table: at least" : "Table:"} ${dataCount} rows, ${columns} columns`;
  intro += columns > shownColumns ? ` (first ${shownColumns} shown).\n` : ".\n";
  for (let i = 0; i < headerIndex && intro.length <= maxChars; i++) {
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
