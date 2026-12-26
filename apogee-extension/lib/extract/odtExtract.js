import { UserFacingError } from "../util/userError.js";
import { decodeXml, readZipEntry } from "./docxExtract.js";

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

async function readXml(arrayBuffer, name) {
  const bytes = await readZipEntry(arrayBuffer, name, "ODT");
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

// One pass over content.xml. Separators are held back until more text arrives,
// so empty elements leave nothing behind.
function contentText(xml, maxChars) {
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
  let content;
  try {
    const manifest = await readXml(arrayBuffer, "META-INF/manifest.xml");
    if (
      manifest?.includes("encryption-data") ||
      (await readZipEntry(arrayBuffer, "encrypted-package", "ODT"))
    ) {
      throw new UserFacingError("This ODT file is password-protected.");
    }
    content = await readXml(arrayBuffer, "content.xml");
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
    result = contentText(content, maxChars);
  } catch (error) {
    // A character reference outside Unicode, such as &#99999999;.
    throw new UserFacingError("This ODT file is corrupt.", { cause: error });
  }
  if (!result.text) {
    throw new UserFacingError("This ODT file contains no readable text.");
  }
  return result;
}
