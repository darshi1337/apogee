// shortcut: a readable-text reduction, not a TeX engine. A file's own commands
// are only substituted, without scoping, conditionals or delimited parameters.

const set = (words) => new Set(words.split(" "));

const VERBATIM = set("verbatim verbatim* Verbatim lstlisting minted alltt");
const MATH = set(
  "math displaymath equation equation* align align* alignat alignat* flalign flalign* gather gather* multline multline* eqnarray eqnarray*",
);
const TABULAR = set("tabular tabular* tabularx longtable array");
// Environments whose \begin takes this many groups that are not text.
const ENVIRONMENT_ARGUMENTS = {
  tabular: 1,
  "tabular*": 2,
  tabularx: 2,
  longtable: 1,
  array: 1,
  minipage: 1,
  multicols: 1,
  thebibliography: 1,
};
// Commands dropped together with this many arguments.
const DROPPED = {
  label: 1,
  nocite: 1,
  includegraphics: 1,
  vspace: 1,
  hspace: 1,
  bibliography: 1,
  bibliographystyle: 1,
  documentclass: 1,
  usepackage: 1,
  input: 1,
  include: 1,
  pagestyle: 1,
  thispagestyle: 1,
  color: 1,
  textcolor: 1,
  href: 1,
  hyperref: 0,
  cline: 1,
  cmidrule: 1,
  phantom: 1,
  vphantom: 1,
  hphantom: 1,
  multicolumn: 2,
  multirow: 2,
  setlength: 2,
  addtolength: 2,
  setcounter: 2,
  fontsize: 2,
  rule: 2,
  newtheorem: 2,
  newcommand: 2,
  renewcommand: 2,
  providecommand: 2,
  definecolor: 3,
  newenvironment: 3,
  renewenvironment: 3,
};
const HEADINGS = {
  part: 1,
  chapter: 1,
  section: 1,
  subsection: 2,
  subsubsection: 3,
  paragraph: 4,
  subparagraph: 5,
};
const WORDS = {
  ss: "ß",
  ae: "æ",
  AE: "Æ",
  oe: "œ",
  OE: "Œ",
  o: "ø",
  O: "Ø",
  aa: "å",
  AA: "Å",
  l: "ł",
  L: "Ł",
  i: "ı",
  j: "ȷ",
  S: "§",
  P: "¶",
  LaTeX: "LaTeX",
  TeX: "TeX",
  ldots: "…",
  dots: "…",
  copyright: "©",
  pounds: "£",
  euro: "€",
  textdegree: "°",
  textbackslash: "\\",
  textasciitilde: "~",
  and: ", ",
  par: "\n\n",
  newline: "\n",
  linebreak: "\n",
};
const ACCENTS = {
  "'": "\u0301",
  "`": "\u0300",
  "^": "\u0302",
  '"': "\u0308",
  "~": "\u0303",
  "=": "\u0304",
  ".": "\u0307",
  c: "\u0327",
  v: "\u030c",
  u: "\u0306",
  H: "\u030b",
  k: "\u0328",
  r: "\u030a",
  d: "\u0323",
  b: "\u0331",
};
const SYMBOLS = {
  "%": "%",
  $: "$",
  "&": "&",
  "#": "#",
  _: "_",
  "{": "{",
  "}": "}",
  " ": " ",
  "\n": " ",
  ",": " ",
  ";": " ",
  ":": " ",
};

// Environments whose optional argument is a placement or a setting.
const SETTING_ONLY = set("figure figure* table table* itemize enumerate");

// Commands the walk reads itself, so a file's own version is not expanded.
const HANDLED = new Set([
  ...Object.keys({ ...HEADINGS, ...WORDS, ...DROPPED, ...ACCENTS }),
  ..."begin end item caption footnote footnotetext thanks title author date emph textbf textit texttt textsc textrm textsf textsl underline".split(
    " ",
  ),
]);
const DEFINITION = /^(?:(?:re)?newcommand|providecommand|[gex]?def)$/;
// A body that needs a real TeX engine.
const NEEDS_TEX =
  /\\(?:if|csname|expandafter|[gex]?def|(?:re)?newcommand|providecommand)/;
const COMMAND_END = /\\[a-zA-Z@]+$/;
const MAX_EXPANSION_DEPTH = 10;
// What all expansions of one file may produce together.
const MAX_EXPANSION_CHARS = 1_000_000;

const isLetter = (c) => /^\p{L}$/u.test(c ?? "");

// Drops comments and sets verbatim passages aside, so that nothing later reads
// their %, braces or commands. Each becomes \0<index>\0.
function stripComments(source) {
  const parts = [];
  const verbatim = [];
  const missing = new Set();
  const keep = (text) => `\0${verbatim.push(text) - 1}\0`;
  // A URL is matched whole because % is literal inside it.
  const token =
    /\\verb\*?(?![a-zA-Z*])|\\begin[ \t]*\{([a-zA-Z*]+)\}|\\(?:url|href)\{[^{}\n]*\}|\\[\s\S]|%/g;
  let copied = 0;
  let match;
  const replace = (from, to, text) => {
    parts.push(source.slice(copied, from), text);
    copied = token.lastIndex = to;
  };
  while ((match = token.exec(source))) {
    const [found, environment] = match;
    const at = match.index;
    if (found === "%") {
      let end = source.indexOf("\n", at);
      if (end < 0) end = source.length;
      let start = at;
      while (start > copied && " \t".includes(source[start - 1])) start--;
      // A line that is only a comment leaves no blank line behind.
      if (start === 0 || source[start - 1] === "\n") end++;
      replace(start, Math.min(end, source.length), "");
    } else if (found.startsWith("\\verb")) {
      const open = token.lastIndex;
      // Bounded look-ahead: the argument is short and ends on its own line.
      const rest = source.slice(open + 1, open + 501);
      const close = open < source.length ? rest.indexOf(source[open]) : -1;
      if (close >= 0) {
        replace(at, open + close + 2, keep(rest.slice(0, close)));
      }
    } else if (environment === "comment" || VERBATIM.has(environment)) {
      if (missing.has(environment)) continue;
      const marker = `\\end{${environment}}`;
      const end = source.indexOf(marker, token.lastIndex);
      if (end < 0) {
        missing.add(environment);
        if (environment !== "comment") {
          replace(at, source.length, keep(source.slice(token.lastIndex)));
        }
        continue;
      }
      const body = source.slice(token.lastIndex, end).replace(/^\n|\n$/g, "");
      replace(
        at,
        end + marker.length,
        environment === "comment" ? "" : keep(body),
      );
    }
  }
  parts.push(source.slice(copied));
  return { text: parts.join(""), verbatim };
}

// Where each { and [ closes, found once so no argument is ever scanned twice.
function matchDelimiters(text) {
  const close = new Int32Array(text.length);
  const braces = [];
  const brackets = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") i++;
    else if (c === "{") braces.push(i);
    else if (c === "[") brackets.push(i, braces.length);
    else if (c === "}" && braces.length) {
      while (brackets.length && brackets.at(-1) >= braces.length) {
        brackets.length -= 2;
      }
      close[braces.pop()] = i;
    } else if (c === "]" && brackets.at(-1) === braces.length) {
      brackets.pop();
      close[brackets.pop()] = i;
    }
  }
  return close;
}

// A command name keeps its letters apart from whatever is put after it.
function joinTeX(before, after) {
  return /^[a-zA-Z@]/.test(after) && COMMAND_END.test(before)
    ? ` ${after}`
    : after;
}

// Replaces calls to the commands a file defines for itself, as far as plain
// substitution goes. Definitions are taken out on the way.
function expandMacros(source) {
  // A name maps to null when its latest definition cannot be followed.
  const macros = new Map();
  let budget = MAX_EXPANSION_CHARS;

  const expand = (text, depth) => {
    const close = matchDelimiters(text);
    let i = 0;
    const sticky = (pattern) => {
      pattern.lastIndex = i;
      const found = pattern.exec(text)?.[0];
      if (found) i += found.length;
      return found;
    };
    // The inside of the group that comes next; spaces stay when there is none.
    const group = (open = "{") => {
      const start = i;
      sticky(/\s+/y);
      if (text[i] !== open || !close[i]) {
        i = start;
        return null;
      }
      const inside = text.slice(i + 1, close[i]);
      i = close[i] + 1;
      return inside;
    };
    // One argument as TeX reads it: a group, a command or a single character.
    const argument = () => {
      sticky(/\s+/y);
      const braced = group();
      if (braced !== null) return braced;
      const command = sticky(/\\(?:[a-zA-Z@]+|[^])/y);
      if (command) return command;
      if (i >= text.length || "{}\0".includes(text[i])) return null;
      const character = String.fromCodePoint(text.codePointAt(i));
      i += character.length;
      return character;
    };

    // Reads the definition after `command`; false leaves it to the walk.
    const define = (command) => {
      const def = command.endsWith("def");
      sticky(/\*/y);
      const braced = def ? null : group();
      sticky(/\s+/y);
      const name = (braced?.trim() ?? sticky(/\\[a-zA-Z@]+/y))?.match(
        /^\\([a-zA-Z@]+)$/,
      )?.[1];
      if (!name) return false;
      let count = 0;
      let fallback = null;
      let plain = true;
      if (def) {
        // Only #1#2... in order; anything else is delimited parameters. The
        // scan stops at a backslash so unfinished definitions stay linear.
        const parameters = (sticky(/[^{}\n\\]*/y) ?? "").trimStart();
        count = parameters.length / 2;
        plain = "#1#2#3#4#5#6#7#8#9".slice(0, parameters.length) === parameters;
      } else {
        const given = group("[");
        if (given !== null) {
          count = given.length < 8 ? Number(given) : NaN;
          fallback = group("[");
        }
      }
      const body = group();
      if (body === null) return false;
      if (command === "providecommand" && macros.has(name)) return true;
      const usable =
        plain &&
        Number.isInteger(count) &&
        count >= 0 &&
        count <= 9 &&
        command !== "edef" &&
        command !== "xdef" &&
        !HANDLED.has(name) &&
        !/cite|ref$/i.test(name) &&
        !NEEDS_TEX.test(body);
      if (!usable) {
        macros.set(name, null);
        return true;
      }
      // Literal text and argument numbers. `\#1` is not an argument.
      const pieces = body
        .split(/(\\\\|\\#|##|#[1-9])/)
        .map((piece) =>
          /^#[1-9]$/.test(piece)
            ? Number(piece[1]) - 1
            : piece === "##"
              ? "#"
              : piece,
        )
        .filter((piece) => piece !== "");
      const uses = Array(count).fill(0);
      let literal = 0;
      for (const piece of pieces) {
        if (typeof piece === "string") literal += piece.length;
        else if (piece < count) uses[piece]++;
      }
      macros.set(name, {
        count,
        fallback,
        pieces,
        uses,
        literal,
        cost: body.length,
      });
      return true;
    };

    // The expansion of one call, or null to leave it as written.
    const call = (macro) => {
      const args = [];
      if (macro.fallback !== null) args.push(group("[") ?? macro.fallback);
      while (args.length < macro.count) {
        const next = argument();
        if (next === null) return null;
        args.push(next);
      }
      // Priced before it is built: a few calls can ask for gigabytes.
      const size = macro.uses.reduce(
        (sum, times, k) => sum + times * args[k].length,
        macro.literal,
      );
      if (size + macro.cost > budget) return null;
      budget -= size + macro.cost;
      let result = "";
      let last = "";
      for (const piece of macro.pieces) {
        const part = typeof piece === "number" ? (args[piece] ?? "") : piece;
        if (!part) continue;
        result += joinTeX(last, part);
        last = part;
      }
      // A verbatim passage is never copied, it could be megabytes long.
      return result.includes("\0") ? null : result;
    };

    let out = "";
    let last = "";
    let copied = 0;
    const append = (part) => {
      if (!part) return;
      out += joinTeX(last, part);
      last = part.slice(-64);
    };
    const commands = /\\([a-zA-Z@]+|[^])/g;
    let found;
    while ((found = commands.exec(text))) {
      const name = found[1];
      const at = found.index;
      i = commands.lastIndex;
      let result = null;
      if (DEFINITION.test(name)) {
        if (define(name)) result = "";
      } else if (depth < MAX_EXPANSION_DEPTH && macros.get(name)) {
        const macro = macros.get(name);
        // Once the budget is spent, calls are not even read.
        if (macro.cost > budget) continue;
        result = call(macro);
        if (result?.includes("\\")) result = expand(result, depth + 1);
      }
      if (result === null) continue;
      append(text.slice(copied, at));
      append(result);
      copied = commands.lastIndex = i;
    }
    append(text.slice(copied));
    return out;
  };

  return expand(source, 0);
}

export function latexToText(source, { maxChars }) {
  const stripped = stripComments(source.replaceAll("\0", ""));
  const { verbatim } = stripped;
  const text = expandMacros(stripped.text);
  const close = matchDelimiters(text);
  const closers = new Map();
  const unclosed = new Set();
  const out = [];
  let length = 0;
  let tabular = 0;
  // Set when the cap leaves something unread.
  let cut = false;
  let i = 0;

  const emit = (value) => {
    out.push(value);
    length += value.length;
  };
  const sticky = (pattern) => {
    pattern.lastIndex = i;
    const found = pattern.exec(text)?.[0] ?? "";
    i += found.length;
    return found;
  };
  const space = () => sticky(/\s*/y);
  // The end of `marker`, searched for once: after a miss there is none left.
  const endOf = (marker) => {
    if (unclosed.has(marker)) return -1;
    const at = text.indexOf(marker, i);
    if (at < 0) unclosed.add(marker);
    return at < 0 ? -1 : at + marker.length;
  };
  const optional = () => {
    const before = i;
    space();
    if (text[i] === "[" && close[i]) i = close[i] + 1;
    else i = before;
  };
  // Steps over one argument: a group, or a lone command as in \newcommand\x.
  const skipArgument = () => {
    optional();
    space();
    if (text[i] === "{" && close[i]) i = close[i] + 1;
    else sticky(/\\[a-zA-Z@]+/y);
  };
  // Leaves the walk inside the next group, to emit `after` where it closes.
  const enter = (before, after) => {
    optional();
    space();
    if (text[i] !== "{" || !close[i]) return;
    emit(before);
    closers.set(close[i], after);
    i++;
  };
  const argumentText = () => {
    optional();
    optional();
    space();
    if (text[i] !== "{" || !close[i]) return "";
    const value = text.slice(i + 1, close[i]);
    i = close[i] + 1;
    return value;
  };
  const accent = (mark) => {
    const before = i;
    space();
    const braced = text[i] === "{";
    if (braced) i++;
    if (text[i] === "\\" && "ij".includes(text[i + 1])) i++;
    const letter = text[i];
    if (!isLetter(letter) || (braced && text[i + 1] !== "}")) {
      i = before;
      return;
    }
    i += braced ? 2 : 1;
    emit((letter + mark).normalize("NFC"));
  };
  const environment = (name, begins) => {
    if (begins && MATH.has(name)) {
      const start = i;
      const end = endOf(`\\end{${name}}`);
      if (end >= 0) {
        i = end;
        emit(`\n\\begin{${name}}${text.slice(start, end)}\n`);
        return;
      }
    }
    if (TABULAR.has(name)) tabular = Math.max(0, tabular + (begins ? 1 : -1));
    if (begins) {
      const count = Object.hasOwn(ENVIRONMENT_ARGUMENTS, name)
        ? ENVIRONMENT_ARGUMENTS[name]
        : 0;
      if (count || SETTING_ONLY.has(name)) optional();
      for (let k = 0; k < count; k++) skipArgument();
    }
    emit("\n");
  };

  const command = () => {
    const name = sticky(/[a-zA-Z@]+/y);
    if (!name) {
      const symbol = text[i++] ?? "";
      if (symbol === "\\") {
        sticky(/\*/y);
        if (text[i] === "[" && close[i]) i = close[i] + 1;
        emit("\n");
      } else if (symbol === "[" || symbol === "(") {
        const start = i - 2;
        const end = endOf(symbol === "[" ? "\\]" : "\\)");
        if (end >= 0) {
          emit(text.slice(start, end));
          i = end;
        }
      } else if (Object.hasOwn(ACCENTS, symbol)) accent(ACCENTS[symbol]);
      else if (Object.hasOwn(SYMBOLS, symbol)) emit(SYMBOLS[symbol]);
      return;
    }
    sticky(/\*/y);
    const next = text.slice(i, i + 8);
    if (Object.hasOwn(ACCENTS, name) && /^[ \t]*[{a-zA-Z]/.test(next)) {
      accent(ACCENTS[name]);
    } else if (name === "begin" || name === "end") {
      environment(argumentText(), name === "begin");
    } else if (Object.hasOwn(HEADINGS, name)) {
      enter(`\n\n${"#".repeat(HEADINGS[name])} `, "\n\n");
    } else if (name === "item") {
      emit("\n- ");
      space();
      if (text[i] === "[" && close[i]) {
        closers.set(close[i], " ");
        i++;
      }
    } else if (
      name === "footnote" ||
      name === "footnotetext" ||
      name === "thanks"
    ) {
      enter(" [note: ", "]");
    } else if (name === "caption") {
      enter("\n", "\n");
    } else if (/^[gex]?def$/.test(name)) {
      // The name being defined, its #1#2 parameter text, then the body.
      space();
      sticky(/\\(?:[a-zA-Z@]+|[^])/y);
      sticky(/[^{}\n]*/y);
      if (text[i] === "{" && close[i]) i = close[i] + 1;
    } else if (Object.hasOwn(DROPPED, name)) {
      if (name === "hyperref") optional();
      for (let k = 0; k < DROPPED[name]; k++) skipArgument();
    } else if (name !== "nocite" && /cite|ref$/i.test(name)) {
      const key = argumentText();
      if (key) emit(`[${key}]`);
    } else if (Object.hasOwn(WORDS, name)) {
      emit(WORDS[name]);
      sticky(/[ \t]*(?:\{\})?/y);
    } else {
      // Unknown command: the name goes, braced text stays.
      sticky(/[ \t]*/y);
    }
  };

  const walk = (start, end) => {
    i = start;
    // A lone $ was lone only up to the end of the last range walked.
    unclosed.delete("$");
    while (i < end && length <= maxChars) {
      const plain = sticky(/[^\\{}[\]$&~\0]+/y);
      if (plain) {
        if (plain.length > maxChars + 1) cut = true;
        emit(plain.slice(0, maxChars + 1));
        continue;
      }
      const at = i;
      const c = text[i++];
      if (c === "\\") command();
      else if (c === "$") {
        const double = text[i] === "$";
        let j = double ? i + 1 : i;
        if (unclosed.has("$")) j = end;
        while (j < end && text[j] !== "$") j += text[j] === "\\" ? 2 : 1;
        if (j < end) {
          i = Math.min(end, j + (double && text[j + 1] === "$" ? 2 : 1));
          emit(text.slice(at, i));
        } else {
          unclosed.add("$");
          emit("$");
        }
      } else if (c === "&") emit(tabular ? " | " : "&");
      else if (c === "~") emit(" ");
      else if (c === "\0") {
        // Passed through and filled in at the end, counted now.
        i = text.indexOf("\0", i) + 1;
        const placeholder = text.slice(at, i);
        emit(placeholder);
        length += verbatim[Number(placeholder.slice(1, -1))].length;
      } else if (closers.has(at)) emit(closers.get(at));
      else if (c === "[" || c === "]") emit(c);
    }
    if (i < end) cut = true;
  };

  const begin = text.indexOf("\\begin{document}");
  if (begin < 0) walk(0, text.length);
  else {
    // From the preamble only the title block is text.
    for (const [name, before] of [
      ["title", "# "],
      ["author", ""],
      ["date", ""],
    ]) {
      const found = new RegExp(`\\\\${name}(?![a-zA-Z])`).exec(
        text.slice(0, begin),
      );
      if (!found) continue;
      i = found.index + found[0].length;
      optional();
      space();
      if (text[i] !== "{" || !close[i]) continue;
      emit(before);
      walk(i + 1, close[i]);
      emit("\n");
    }
    const body = begin + "\\begin{document}".length;
    const finish = text.indexOf("\\end{document}", body);
    emit("\n");
    walk(body, finish < 0 ? text.length : finish);
  }
  return {
    text: out
      .join("")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/\0(\d+)\0/g, (_, index) => verbatim[index])
      .trim(),
    truncated: cut,
  };
}
