// MDX is Markdown with JavaScript in it. The Markdown, frontmatter and code are
// kept; import and export statements, comments and JSX tags are removed.

// How an import or export statement starts, as opposed to prose that opens with
// the same word.
const ESM =
  /(?:import(?:\s+type(?=\s))?(?:\s*\{|\s*\*\s*as\s|\s+[\w$]+\s*(?:,\s*[{*]|from\s*["'])|\s*(?:"[^"\n]*"|'[^'\n]*')[ \t]*;?[ \t]*(?=\r?\n|$))|export\s+(?:default\s+(?:(?:async\s+)?function\b|class\b|[{([]|[\w$]+[ \t]*;?[ \t]*(?=\r?\n|$))|(?:const|let|var)\s+(?:[\w$]+\s*=|[[{])|(?:async\s+)?function\b[\s*]*[\w$]*\s*\(|class\s+[\w$]+\s*(?:\{|extends\b)|\{|\*\s*(?:from|as)\b))/y;

const FENCE = /[ \t]*(`{3,}|~{3,})/y;
const TAG_NAME = /[A-Za-z][\w.-]*/y;

// Index after the string that opens at `start`, or -1 when it never closes.
// Only a template literal may span lines.
function skipString(text, start) {
  const quote = text[start];
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === quote) return i + 1;
    else if (text[i] === "\n" && quote !== "`") return -1;
  }
  return -1;
}

// Index after the "}" matching the "{" at `start`, or -1.
function skipBraces(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    // Skipped in pairs, or a run of \" would be scanned once per quote.
    if (c === "\\") i++;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
    else if (c === '"' || c === "'" || c === "`") {
      const end = skipString(text, i);
      // An apostrophe in JSX text is not a string.
      if (end >= 0) i = end - 1;
    }
  }
  return -1;
}

// Index after the statement at `start`: the first line end with every bracket
// closed and nothing left to continue. -1 when it never closes.
function statementEnd(text, start) {
  let depth = 0;
  let last = "";
  let previous = "";
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === "\n") {
      const continues =
        "=+-&|?:,.".includes(last) || (previous === "=" && last === ">");
      if (depth <= 0 && !continues) return i + 1;
      continue;
    }
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === "/" && text[i + 1] === "/") {
      const end = text.indexOf("\n", i);
      i = (end < 0 ? text.length : end) - 1;
      continue;
    } else if (c === '"' || c === "'" || c === "`") {
      const end = skipString(text, i);
      if (end >= 0) i = end - 1;
    }
    if (c !== " " && c !== "\t" && c !== "\r") {
      previous = last;
      last = c;
    }
  }
  return depth <= 0 ? text.length : -1;
}

// Scans the JSX tag at `start`. `end` is the index after its ">", or -1 when it
// is not a whole tag, with `at` where the scan gave up.
function scanTag(text, start) {
  let i = start + 1;
  const closing = text[i] === "/";
  if (closing) i++;
  TAG_NAME.lastIndex = i;
  const name = TAG_NAME.exec(text);
  if (name) i += name[0].length;
  // A fragment has no name. Anything else after the name is an autolink, an
  // email address or a comparison.
  if (name ? !/[\s/>]/.test(text[i] ?? "") : text[i] !== ">") {
    return { end: -1, at: i };
  }
  while (i < text.length) {
    const c = text[i];
    if (c === ">") return { end: i + 1 };
    if (c === "<") return { end: -1, at: i };
    if (c === "{") {
      i = skipBraces(text, i);
      if (i < 0) break;
    } else if (c === '"' || c === "'") {
      const close = text.indexOf(c, i + 1);
      if (close < 0) break;
      i = close + 1;
    } else i++;
  }
  return { end: -1, at: text.length };
}

// Positions of every backtick run by length, and of every blank line.
function inlineIndex(text) {
  const runs = new Map();
  for (const { 0: run, index } of text.matchAll(/`+/g)) {
    if (!runs.has(run.length)) runs.set(run.length, { at: [], next: 0 });
    runs.get(run.length).at.push(index);
  }
  const blanks = [];
  for (const { index } of text.matchAll(/\n(?=[ \t]*\r?\n)/g)) {
    blanks.push(index);
  }
  return { runs, blanks, blank: 0 };
}

// End of the code span opened by the run of `size` backticks at `start`, or -1.
function codeSpanEnd(index, start, size) {
  const same = index.runs.get(size);
  if (!same) return -1;
  while (same.at[same.next] <= start) same.next++;
  const close = same.at[same.next];
  while (index.blanks[index.blank] < start) index.blank++;
  // A code span does not cross a paragraph.
  if (close === undefined || close > index.blanks[index.blank]) return -1;
  return close + size;
}

export function mdxToText(source, { maxChars }) {
  const out = [];
  let length = 0;
  let i = 0;
  let copied = 0;
  let failedUpTo = 0;
  let esm = true;
  let comments = true;
  const index = inlineIndex(source);

  const keep = (end) => {
    out.push(source.slice(copied, end));
    length += end - copied;
    copied = end;
  };
  const drop = (from, to) => {
    keep(from);
    copied = i = to;
  };
  const lineEnd = (from) => {
    const at = source.indexOf("\n", from);
    return at < 0 ? source.length : at + 1;
  };

  if (/^---\r?\n/.test(source)) {
    const close = source.indexOf("\n---", 3);
    if (close >= 0) i = lineEnd(close + 1);
  }

  const special = /[<{`\n]/g;
  let lineStart = true;
  while (i < source.length && length + (i - copied) <= maxChars) {
    if (lineStart) {
      lineStart = false;
      FENCE.lastIndex = i;
      const fence = FENCE.exec(source)?.[1];
      // ```like this``` on one line is a code span, not a fence.
      const inline =
        fence?.[0] === "`" &&
        source.slice(FENCE.lastIndex, lineEnd(i)).includes("`");
      if (fence && !inline) {
        // Everything up to the matching fence is code.
        let at = lineEnd(i);
        while (at < source.length) {
          FENCE.lastIndex = at;
          const closing = FENCE.exec(source)?.[1];
          at = lineEnd(at);
          if (closing?.[0] === fence[0] && closing.length >= fence.length)
            break;
        }
        i = at;
        lineStart = true;
        continue;
      }
      ESM.lastIndex = i;
      if (esm && ESM.test(source)) {
        const end = statementEnd(source, i);
        // One statement that never closes ends the removal, not a rescan.
        if (end < 0) esm = false;
        else {
          drop(i, end);
          lineStart = true;
          continue;
        }
      }
    }
    special.lastIndex = i;
    const found = special.exec(source);
    if (!found) break;
    i = found.index;
    const c = found[0];
    if (c === "\n") {
      i++;
      lineStart = true;
    } else if (c === "`") {
      let size = 1;
      while (source[i + size] === "`") size++;
      const end = codeSpanEnd(index, i, size);
      i = end < 0 ? i + size : end;
    } else if (c === "{") {
      const end =
        comments && source.startsWith("{/*", i)
          ? source.indexOf("*/}", i + 3)
          : -2;
      if (end === -1) comments = false;
      if (end >= 0) drop(i, end + 3);
      else i++;
    } else if (i >= failedUpTo && source[i - 1] !== "\\") {
      const { end, at } = scanTag(source, i);
      if (end >= 0) drop(i, end);
      else {
        // Nothing before this point is tried again, so the scan stays linear.
        failedUpTo = at;
        i++;
      }
    } else i++;
  }
  const stopped = i < source.length && length + (i - copied) > maxChars;
  keep(stopped ? i : source.length);
  return {
    text: out
      .join("")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    truncated: stopped,
  };
}
