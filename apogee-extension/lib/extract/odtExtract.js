import { UserFacingError } from "../util/userError.js";
import { createZipReader } from "./zipExtract.js";

function decodeXml(text) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([\da-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&amp;/g, "&");
}

// Each formula is an object of its own inside the archive.
const MAX_FORMULAS = 1000;
const MAX_FORMULA_BYTES = 2 * 1024 * 1024;
const MAX_FORMULA_CHARS = 2000;

// Subtrees that are not body text. Tracked changes hold the deleted passages.
const SKIPPED = new Set([
  "text:tracked-changes",
  "text:note-citation",
  "office:annotation",
  "office:binary-data",
  "office:scripts",
  "office:forms",
  "svg:title",
  "svg:desc",
]);

async function readXml(read, name, budget) {
  const bytes = await read(name, budget);
  return bytes && new TextDecoder().decode(bytes);
}

// Index of the ">" that closes the tag opened at `start`, or -1. A ">" inside
// a quoted attribute value does not close it.
function tagEnd(xml, start) {
  for (let i = start + 1; i < xml.length; i++) {
    const c = xml[i];
    if (c === ">") return i;
    if (c === '"' || c === "'") {
      i = xml.indexOf(c, i + 1);
      if (i < 0) return -1;
    }
  }
  return -1;
}

// The archive entry an embedded object's tag points at. It is only ever looked
// up by name, so a link that leads elsewhere finds nothing.
function objectName(tag) {
  const href = tag.match(/\sxlink:href="([^"]*)"/)?.[1];
  if (!href) return null;
  let path;
  try {
    path = decodeXml(href);
  } catch {
    // A character reference outside Unicode: this link leads nowhere.
    return null;
  }
  return `${path.replace(/^\.\//, "").replace(/\/$/, "")}/content.xml`;
}

// The signs MathML leaves to the layout, by the position of the child.
const SIGNS = {
  mfrac: { 1: "/" },
  msup: { 1: "^" },
  msub: { 1: "_" },
  msubsup: { 1: "_", 2: "^" },
  munder: { 1: "_" },
  mover: { 1: "^" },
  munderover: { 1: "_", 2: "^" },
  mroot: { 1: "^(1/" },
  accent: { 1: "" },
};
const SEPARATORS = { mtable: "; ", mfenced: ", " };
const TOKENS = new Set(["mi", "mn", "mo", "mtext", "ms"]);
// Function application and the other operators that are never drawn.
const INVISIBLE = /[\u2061-\u2064]/g;

// Writes MathML as one line. Each element adds what goes before it when it opens
// and brackets itself when it closes, so no text is ever copied per level.
function mathWriter() {
  const out = [];
  let length = 0;
  const stack = [{ name: "", from: 0, children: 0 }];
  const write = (text) => {
    out.push(text);
    length += text.length;
  };
  return {
    text: (value) => write(value.replace(INVISIBLE, "")),
    open(name, tag) {
      const parent = stack.at(-1);
      const index = parent.children++;
      const follows = length > parent.from;
      const sign = SIGNS[parent.name]?.[index];
      const at = out.length;
      const separator = Object.hasOwn(SEPARATORS, parent.name)
        ? SEPARATORS[parent.name]
        : " ";
      write(sign ?? (follows ? separator : ""));
      if (name === "mover" && /\saccent="true"/.test(tag)) name = "accent";
      stack.push({ name, tag, at, from: length, children: 0, sign, parent });
    },
    close() {
      if (stack.length < 2) return;
      const { name, tag, at, from, sign, parent } = stack.pop();
      if (length === from && name !== "mtd") {
        length -= out.slice(at).join("").length;
        out.length = at;
        return;
      }
      let before = "";
      let after = "";
      const long = length - from > 1 && !TOKENS.has(name);
      if (name === "mfenced") {
        before = tag.match(/\sopen="([^"]*)"/)?.[1] ?? "(";
        after = tag.match(/\sclose="([^"]*)"/)?.[1] ?? ")";
      } else if (long && Object.hasOwn(SIGNS, parent.name)) {
        [before, after] = ["(", ")"];
      }
      if (name === "msqrt") {
        before += long ? "\u221a(" : "\u221a";
        if (long) after = `)${after}`;
      }
      // "^(1/" opened a bracket of its own.
      if (sign === "^(1/") after += ")";
      out[at] += before;
      write(after);
    },
    toString: () => out.join(""),
  };
}

// A MathML object's source: the TeX pandoc notes, else what was typed into the
// formula editor, else the MathML itself. "" for any other kind of object.
function formulaText(xml) {
  let root = "";
  let annotating = false;
  let annotation = "";
  const math = mathWriter();
  for (let i = 0; i < xml.length;) {
    const open = xml.indexOf("<", i);
    const text = xml.slice(i, open < 0 ? xml.length : open);
    if (annotating) annotation += text;
    else if (root && text.trim()) math.text(decodeXml(text.trim()));
    if (open < 0) break;
    const end = tagEnd(xml, open);
    if (end < 0) break;
    i = end + 1;
    const [, closing, name] =
      xml.slice(open, end).match(/^<(\/?)(?:[\w-]+:)?([\w-]+)/) ?? [];
    if (!name) continue;
    root ||= name;
    if (root !== "math") return "";
    if (name === "annotation") annotating = !closing;
    else if (closing) math.close();
    else {
      const tag = xml.slice(open, end);
      math.open(name, tag);
      if (tag.endsWith("/")) math.close();
    }
  }
  const tex = annotation.indexOf("%% TeX:");
  const source = tex < 0 ? annotation : annotation.slice(tex + 7);
  return (source.trim() ? decodeXml(source) : math.toString())
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FORMULA_CHARS);
}

// The text of every formula the document shows, by archive entry.
async function readFormulas(read, xml) {
  const names = new Set();
  let at = xml.indexOf("<draw:object");
  while (at >= 0 && names.size < MAX_FORMULAS) {
    const end = tagEnd(xml, at);
    if (end < 0) break;
    const name = objectName(xml.slice(at, end));
    if (name) names.add(name);
    at = xml.indexOf("<draw:object", end);
  }
  const formulas = new Map();
  const budget = { left: MAX_FORMULA_BYTES };
  for (const name of names) {
    if (budget.left <= 0) break;
    try {
      const object = await readXml(read, name, budget);
      if (object) formulas.set(name, formulaText(object));
    } catch {
      // A damaged object costs only its own formula.
    }
  }
  return formulas;
}

// One pass over content.xml. Separators are held back until more text arrives,
// so empty elements leave nothing behind.
function contentText(xml, maxChars, formulas) {
  const out = [];
  let length = 0;
  let separator = "";
  let inBody = false;
  let paragraph = 0;
  let cell = 0;
  let note = 0;
  let cells = 0;
  let bullet = false;
  let list = 0;
  let cut = false;
  let skipped = "";
  let skipDepth = 0;

  const write = (text) => {
    if (length) text = separator + text;
    separator = "";
    out.push(text);
    length += text.length;
  };
  const addText = (raw, entities) => {
    if (!paragraph || skipDepth || !inBody) return;
    // An entity is at most about ten characters for one of output.
    const bounded = raw.slice(0, (maxChars - length + 1) * 12);
    if (bounded.length < raw.length) cut = true;
    let text = (entities ? decodeXml(bounded) : bounded).replace(
      /[\t\r\n ]+/g,
      " ",
    );
    if (separator || !length) text = text.trimStart();
    if (text) write(text);
  };
  const separate = (value) => {
    if (value.length >= separator.length) separator = value;
  };

  let i = 0;
  while (i < xml.length && length <= maxChars) {
    const open = xml.indexOf("<", i);
    addText(xml.slice(i, open < 0 ? xml.length : open), true);
    if (open < 0) break;
    if (xml.startsWith("<!--", open)) {
      const end = xml.indexOf("-->", open + 4);
      i = end < 0 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", open)) {
      const end = xml.indexOf("]]>", open + 9);
      addText(xml.slice(open + 9, end < 0 ? xml.length : end), false);
      i = end < 0 ? xml.length : end + 3;
      continue;
    }
    const end = tagEnd(xml, open);
    if (end < 0) break;
    i = end + 1;
    const closing = xml[open + 1] === "/";
    const selfClosing = xml[end - 1] === "/";
    const tag = xml.slice(
      open + (closing ? 2 : 1),
      selfClosing ? end - 1 : end,
    );
    const space = tag.search(/[\t\r\n ]/);
    const name = space < 0 ? tag : tag.slice(0, space);

    if (skipDepth) {
      if (name === skipped && !selfClosing) skipDepth += closing ? -1 : 1;
      continue;
    }
    if (SKIPPED.has(name)) {
      if (!closing && !selfClosing) {
        skipped = name;
        skipDepth = 1;
      }
    } else if (name === "office:text") {
      inBody = !closing && !selfClosing;
    } else if (!inBody) {
      continue;
    } else if (name === "draw:object") {
      const formula = formulas.get(objectName(tag));
      if (!formula) continue;
      write(formula);
      // A formula anchored to the page stands alone.
      if (!paragraph) separate("\n\n");
    } else if (name === "text:p" || name === "text:h") {
      if (selfClosing) continue;
      if (closing) {
        paragraph = Math.max(0, paragraph - 1);
        separate(cell || note ? " " : list ? "\n" : "\n\n");
        continue;
      }
      paragraph++;
      if (name === "text:h") {
        const level = Number(tag.match(/text:outline-level="(\d{1,2})"/)?.[1]);
        write(`${"#".repeat(Math.min(Math.max(level || 1, 1), 6))} `);
      } else if (bullet && !note) {
        write("- ");
        bullet = false;
      }
    } else if (name === "text:list-item") {
      if (!selfClosing) list = Math.max(0, list + (closing ? -1 : 1));
      bullet = !closing && !selfClosing;
      separate("\n");
    } else if (name === "table:table") {
      separate("\n\n");
    } else if (name === "table:table-row") {
      cells = 0;
      separate("\n");
    } else if (
      name === "table:table-cell" ||
      name === "table:covered-table-cell"
    ) {
      if (!closing && cells++) {
        separator = "";
        write(" | ");
      }
      if (!selfClosing) cell = Math.max(0, cell + (closing ? -1 : 1));
      if (closing) separator = "";
    } else if (name === "text:note") {
      if (selfClosing) continue;
      note = Math.max(0, note + (closing ? -1 : 1));
      if (closing) {
        separator = "";
        write("]");
      } else {
        write(" [note: ");
      }
    } else if (paragraph) {
      if (name === "text:s") write(" ");
      else if (name === "text:tab") write("\t");
      else if (name === "text:line-break") write("\n");
    }
  }
  return { text: out.join("").trim(), truncated: cut || length > maxChars };
}

export async function extractOdtText(arrayBuffer, { maxChars }) {
  let read;
  let content;
  try {
    const zip = createZipReader(arrayBuffer, { label: "ODT" });
    read = (name, budget) => zip.read(name, budget);
    const manifest = await readXml(read, "META-INF/manifest.xml");
    if (
      manifest?.includes("encryption-data") ||
      (await read("encrypted-package"))
    ) {
      throw new UserFacingError("This ODT file is password-protected.");
    }
    content = await readXml(read, "content.xml");
  } catch (error) {
    if (error.isUserFacing) throw error;
    // Offsets outside the file and damaged deflate data surface as raw errors.
    throw new UserFacingError("This ODT file is corrupt.", { cause: error });
  }
  if (!content?.includes("<office:text")) {
    throw new UserFacingError("This is not a valid ODT text document.");
  }
  let result;
  try {
    const formulas = await readFormulas(read, content);
    result = contentText(content, maxChars, formulas);
  } catch (error) {
    // A character reference outside Unicode, such as &#99999999;.
    throw new UserFacingError("This ODT file is corrupt.", { cause: error });
  }
  if (!result.text) {
    throw new UserFacingError("This ODT file contains no readable text.");
  }
  return result;
}
