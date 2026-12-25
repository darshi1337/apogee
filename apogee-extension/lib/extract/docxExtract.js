import { UserFacingError } from "../util/userError.js";
import { createZipReader } from "./zipExtract.js";
import { parseXmlDocument } from "./xml.js";

function paragraphText(paragraph) {
  let text = "";

  function visit(node) {
    if (node.nodeType === 3) {
      text += node.nodeValue || "";
      return;
    }

    if (node.nodeType !== 1) return;

    if (node.tagName === "w:tab") {
      text += "\t";
      return;
    }

    if (node.tagName === "w:br") {
      text += "\n";
      return;
    }

    for (const child of node.childNodes) {
      visit(child);
    }
  }

  visit(paragraph);
  return text.trim();
}

function extractDocumentXml(xml, Parser) {
  const document = parseXmlDocument(xml, "DOCX", Parser);
  const paragraphs = document.getElementsByTagName("w:p");
  const output = [];

  for (const paragraph of paragraphs) {
    const style =
      paragraph.getElementsByTagName("w:pStyle")[0]?.getAttribute("w:val") ||
      "";
    const text = paragraphText(paragraph);

    if (!text) continue;

    output.push(`${/^Heading\d+$/i.test(style) ? "# " : ""}${text}`);
  }

  return output.join("\n\n").trim();
}

export async function extractDocxText(
  arrayBuffer,
  Parser = globalThis.DOMParser,
) {
  const zip = createZipReader(arrayBuffer);
  const documentXml = await zip.read("word/document.xml");

  if (!documentXml) {
    throw new UserFacingError("This is not a valid Word DOCX file.");
  }

  const xml = new TextDecoder().decode(documentXml);
  const text = extractDocumentXml(xml, Parser);

  if (!text) {
    throw new UserFacingError("This DOCX file contains no readable text.");
  }

  return text;
}
