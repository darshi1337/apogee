import { UserFacingError } from "../util/userError.js";

const MAX_GROUP_DEPTH = 1000;

// Destinations whose content is not body text. Anything introduced by \* is
// skipped too, apart from those in KEPT, which hold text boxes, notes and
// equations.
const SKIPPED = new Set(
  "fonttbl filetbl colortbl stylesheet listtable listoverridetable revtbl info pict header headerl headerr headerf footer footerl footerr footerf ftnsep ftnsepc aftnsep aftnsepc fldinst nonshppict shprslt sn sv xe tc txe rxe private mmathPict".split(
    " ",
  ),
);

const KEPT = new Set(["shpinst", "do", "footnote", "moMath", "moMathPara"]);

// The parts of a Word equation that change how its text reads.
const MATH_PARTS = new Set(
  "me mnum mden msup msub mlim mlimUpp mdeg mrad mfName md mnary macc mm mmr meqArr mbegChr mendChr mchr".split(
    " ",
  ),
);
const MATH_CHARS = { mbegChr: 0, mendChr: 1, mchr: 0 };
const MATH_SEPARATORS = { md: ", ", mmr: " ", meqArr: "; " };

// What goes before and after a part, so that a fraction or a power does not
// read as a plain row of letters.
function mathAround({ word, parent, follows, chars: [open, close] }) {
  switch (word) {
    case "mnum":
      return ["(", ")"];
    case "mden":
      return ["/(", ")"];
    case "msup":
      return ["^(", ")"];
    case "msub":
      return ["_(", ")"];
    case "mlim":
      return [parent?.word === "mlimUpp" ? "^(" : "_(", ")"];
    case "mdeg":
      return ["[", "]"];
    case "mrad":
      return ["\u221a", ""];
    case "mfName":
      return ["", " "];
    case "md":
      return [open ?? "(", close ?? ")"];
    case "mnary":
      return [open ?? "\u222b", ""];
    case "macc":
      return ["", open ?? "\u0302"];
    case "mmr":
      return [follows ? "; " : "", ""];
    case "me":
      if (parent?.word === "mrad") return ["(", ")"];
      return [(follows && MATH_SEPARATORS[parent?.word]) || "", ""];
    default:
      return ["", ""];
  }
}

const WORDS = {
  par: "\n",
  line: "\n",
  sect: "\n",
  page: "\n",
  column: "\n",
  row: "\n",
  nestrow: "\n",
  cell: " | ",
  nestcell: " | ",
  tab: "\t",
  emdash: "\u2014",
  endash: "\u2013",
  lquote: "\u2018",
  rquote: "\u2019",
  ldblquote: "\u201c",
  rdblquote: "\u201d",
  bullet: "\u2022",
  emspace: " ",
  enspace: " ",
  qmspace: " ",
};
const SYMBOLS = { "~": "\u00a0", _: "-" };

const CODEPAGES = {
  874: "windows-874",
  932: "shift_jis",
  936: "gbk",
  949: "euc-kr",
  950: "big5",
  866: "ibm866",
  20866: "koi8-r",
  10000: "macintosh",
  65001: "utf-8",
};
for (let page = 1250; page <= 1258; page++) {
  CODEPAGES[page] = `windows-${page}`;
}
// \fcharsetN to codepage. 1 (default) and 2 (symbol) follow the document.
const CHARSETS = {
  0: 1252,
  77: 10000,
  128: 932,
  129: 949,
  134: 936,
  136: 950,
  161: 1253,
  162: 1254,
  163: 1258,
  177: 1255,
  178: 1256,
  186: 1257,
  204: 1251,
  222: 874,
  238: 1250,
};

const isLetter = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const isDigit = (c) => c >= 48 && c <= 57;
const hexValue = (c) => {
  if (isDigit(c)) return c - 48;
  const lower = c | 32;
  return lower >= 97 && lower <= 102 ? lower - 87 : -1;
};

// Body text of an RTF document. Text bytes are collected in runs and decoded
// together, so multi-byte codepages survive being written one \'hh at a time.
export function rtfToText(bytes, { maxChars }) {
  const n = bytes.length;
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (i < n && " \t\r\n".includes(String.fromCharCode(bytes[i]))) i++;
  if (String.fromCharCode(...bytes.subarray(i, i + 5)) !== "{\\rtf") {
    throw new UserFacingError("This is not a valid RTF file.");
  }

  const fonts = new Map();
  const decoders = new Map();
  const out = [];
  let length = 0;
  let run = [];
  let runCodepage = 1252;
  let documentCodepage = 1252;
  let defaultFont = null;
  let definedFont = null;
  let fallback = 0;
  let starred = false;
  // `out` ends with a paragraph break that a table cell may still take back.
  let paragraphEnd = false;
  const stack = [];
  let state = {
    skip: false,
    fontTable: false,
    inNote: false,
    closesNote: false,
    uc: 1,
    font: null,
    hidden: false,
    deleted: false,
    math: false,
    // Inside an equation's property group, and the part this group belongs to.
    properties: false,
    part: null,
    closesPart: false,
  };

  const write = (text) => {
    out.push(text);
    length += text.length;
    paragraphEnd = false;
  };
  const flush = () => {
    if (!run.length) return;
    let decoder = decoders.get(runCodepage);
    if (!decoder) {
      decoder = new TextDecoder(CODEPAGES[runCodepage] ?? "windows-1252");
      decoders.set(runCodepage, decoder);
    }
    write(decoder.decode(Uint8Array.from(run)));
    run = [];
  };
  const visible = () => !state.skip && !state.hidden && !state.deleted;
  const emit = (text) => {
    if (!visible()) return;
    flush();
    write(text);
  };
  const byte = (value) => {
    if (fallback) {
      fallback--;
      return;
    }
    if (!visible()) return;
    const codepage = fonts.get(state.font ?? defaultFont) ?? documentCodepage;
    if (codepage !== runCodepage) {
      flush();
      runCodepage = codepage;
    }
    run.push(value);
  };
  const openPart = (word) => {
    flush();
    const parent = state.part;
    state.part = {
      word,
      parent,
      follows: parent !== null && length > parent.from,
      at: out.length,
      from: length,
      chars: [],
    };
    state.closesPart = true;
    // Holds the place of what goes in front, known only once the part ends.
    out.push("");
  };
  const closePart = ({ part }) => {
    flush();
    const { word, parent, at, from } = part;
    if (Object.hasOwn(MATH_CHARS, word)) {
      // A delimiter or operator named in the properties: hand it to its owner.
      const text = out.splice(at).join("");
      length = from;
      if (parent) parent.chars[MATH_CHARS[word]] = text;
    } else if (length === from) {
      out.length = at;
    } else {
      const [before, after] = mathAround(part);
      out[at] = before;
      length += before.length;
      if (after) write(after);
    }
  };

  // A character is at most four bytes, so this much pending text is enough.
  while (i < n && length + run.length / 4 <= maxChars) {
    const c = bytes[i++];
    if (c === 123) {
      fallback = 0;
      starred = false;
      if (stack.length >= MAX_GROUP_DEPTH) {
        throw new UserFacingError("This RTF file is corrupt.");
      }
      stack.push(state);
      state = { ...state, closesNote: false, closesPart: false };
    } else if (c === 125) {
      fallback = 0;
      starred = false;
      if (state.closesNote) {
        flush();
        write("]");
      }
      if (state.closesPart) closePart(state);
      state = stack.pop();
      if (!stack.length) break;
    } else if (c === 13 || c === 10) {
      continue;
    } else if (c !== 92) {
      if (c === 9) emit("\t");
      else byte(c);
    } else if (isLetter(bytes[i])) {
      let start = i;
      while (i < n && isLetter(bytes[i])) i++;
      const word = String.fromCharCode(
        ...bytes.subarray(start, Math.min(i, start + 32)),
      );
      start = i;
      if (bytes[i] === 45) i++;
      while (i < n && isDigit(bytes[i])) i++;
      const digits = String.fromCharCode(
        ...bytes.subarray(start, Math.min(i, start + 12)),
      );
      const value = digits ? Number(digits) || 0 : null;
      if (bytes[i] === 32) i++;
      const ignorable = starred;
      starred = false;

      // \binN is raw data that may hold braces, so it is stepped over even
      // where the text is being skipped.
      if (word === "bin") {
        i += Math.max(0, Math.min(value ?? 0, n - i));
        if (fallback) fallback--;
        continue;
      }
      if (fallback) {
        fallback--;
        continue;
      }
      if (word === "u" && value !== null) {
        emit(String.fromCharCode(value < 0 ? value + 65536 : value));
        fallback = state.uc;
      } else if (word === "uc") {
        state.uc = Math.max(0, value ?? 1);
      } else if (ignorable && !KEPT.has(word)) {
        state.skip = true;
      } else if (SKIPPED.has(word)) {
        state.skip = true;
        if (word === "fonttbl") state.fontTable = true;
      } else if (state.fontTable) {
        if (word === "f") definedFont = value;
        else if (word === "fcharset" && CHARSETS[value] !== undefined) {
          fonts.set(definedFont, CHARSETS[value]);
        } else if (word === "cpg") fonts.set(definedFont, value);
      } else if (word === "moMath" || word === "moMathPara") {
        state.math = true;
      } else if (state.math && /^m\w*Pr$/.test(word)) {
        // Property values such as "bar" or "on" are not part of the equation.
        if (visible()) {
          state.skip = true;
          state.properties = true;
        }
      } else if (
        state.math &&
        MATH_PARTS.has(word) &&
        // One part per group, so placeholders never outnumber groups.
        !state.closesPart
      ) {
        if (state.properties && Object.hasOwn(MATH_CHARS, word)) {
          state.skip = false;
        }
        openPart(word);
      } else if (word === "ansicpg") {
        documentCodepage = value;
      } else if (word === "mac") {
        documentCodepage = 10000;
      } else if (word === "deff") {
        defaultFont = value;
      } else if (word === "f") {
        state.font = value;
      } else if (word === "plain") {
        state.font = null;
        state.hidden = false;
        state.deleted = false;
      } else if (word === "v") {
        state.hidden = value !== 0;
      } else if (word === "deleted") {
        state.deleted = value !== 0;
      } else if (word === "footnote" && visible()) {
        emit(" [note: ");
        state.inNote = true;
        state.closesNote = true;
      } else if (word === "pard") {
        paragraphEnd = false;
      } else if (/^(nest)?(cell|row)$/.test(word) && visible()) {
        flush();
        // The paragraph that ends a cell is not a line of its own.
        if (paragraphEnd) length -= out.pop().length;
        paragraphEnd = false;
        // The last cell's separator has nothing after it.
        if (word.endsWith("row") && out.at(-1) === " | ") {
          length -= out.pop().length;
        }
        emit(WORDS[word]);
      } else if (Object.hasOwn(WORDS, word)) {
        // A paragraph break inside a footnote would split the bracket.
        const text = state.inNote && WORDS[word] === "\n" ? " " : WORDS[word];
        emit(text);
        if (word === "par" && text === "\n" && visible()) paragraphEnd = true;
      }
    } else if (i < n) {
      const symbol = String.fromCharCode(bytes[i++]);
      if (symbol === "'") {
        const high = hexValue(bytes[i]);
        const low = hexValue(bytes[i + 1]);
        if (high >= 0 && low >= 0) {
          i += 2;
          byte(high * 16 + low);
        }
      } else if (symbol === "*") {
        starred = true;
      } else if (symbol === "{" || symbol === "}" || symbol === "\\") {
        // As a byte: it can be the second half of a double-byte character.
        byte(symbol.charCodeAt(0));
      } else if (fallback) {
        fallback--;
      } else if (Object.hasOwn(SYMBOLS, symbol)) {
        emit(SYMBOLS[symbol]);
      } else if (symbol === "\n" || symbol === "\r") {
        emit("\n");
        if (visible()) paragraphEnd = true;
      }
    }
  }
  const cut = i < n && length + run.length / 4 > maxChars;
  flush();
  // Word never puts a control character in text, so one is a stray byte.
  const text = out.join("").replace(/(?![\t\n])\p{Cc}/gu, "");
  return { text, truncated: cut };
}
