import { UserFacingError } from "../util/userError.js";
import { createZipReader } from "./zipExtract.js";
import { parseXmlDocument } from "./xml.js";

function extractParagraph(paragraph) {
  let text = "";
  let isHeading = false;
  let headingChecked = false;
  const stack = [];
  const rootChildren = paragraph.childNodes;
  for (let i = rootChildren.length - 1; i >= 0; i--) {
    stack.push(rootChildren[i]);
  }

  while (stack.length > 0) {
    const node = stack.pop();

    if (node.nodeType === 3) {
      text += node.nodeValue || "";
      continue;
    }

    if (node.nodeType !== 1 || node.tagName === "w:p") continue;

    if (!headingChecked && node.tagName === "w:pStyle") {
      headingChecked = true;
      isHeading = /^Heading\d+$/i.test(node.getAttribute("w:val") || "");
    }

    if (node.tagName === "w:tab") {
      text += "\t";
      continue;
    }

    if (node.tagName === "w:br") {
      text += "\n";
      continue;
    }

    const children = node.childNodes;
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push(children[i]);
    }
  }

  return { text: text.trim(), isHeading };
}

function extractDocumentXml(xml, Parser) {
  const document = parseXmlDocument(xml, "DOCX", Parser);
  const paragraphs = document.getElementsByTagName("w:p");
  const output = [];

  for (const paragraph of paragraphs) {
    const { text, isHeading } = extractParagraph(paragraph);
    if (!text) continue;
    output.push(`${isHeading ? "# " : ""}${text}`);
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
