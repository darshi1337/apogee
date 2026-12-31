import { UserFacingError } from "../util/userError.js";
import { MAX_EXTRACTED_TEXT_CHARS, truncateWithNote } from "./fileLimits.js";
import { createZipReader } from "./zipExtract.js";
import { parseXmlDocument } from "./xml.js";

function getRelationshipPath(target) {
  const cleanTarget = target.replace(/^\/+/, "");
  const basePath = cleanTarget.startsWith("ppt/")
    ? cleanTarget
    : `ppt/${cleanTarget}`;

  const parts = [];

  for (const part of basePath.split("/")) {
    if (part === "..") {
      if (parts.length <= 1) {
        return null;
      }
      parts.pop();
    } else if (part !== "." && part) {
      parts.push(part);
    }
  }

  if (parts[0] !== "ppt") {
    return null;
  }

  return parts.join("/");
}
function extractSlideText(xml, Parser) {
  const document = parseXmlDocument(xml, "PPTX", Parser);
  const paragraphs = document.getElementsByTagName("a:p");
  const output = [];

  for (const paragraph of paragraphs) {
    const runs = paragraph.getElementsByTagName("a:t");
    const text = Array.from(runs, (run) => run.textContent || "").join("");

    if (text.trim()) output.push(text.trim());
  }

  return output.join("\n");
}

export async function extractPptxText(
  arrayBuffer,
  Parser = globalThis.DOMParser,
) {
  const zip = createZipReader(arrayBuffer);
  const presentationBytes = await zip.read("ppt/presentation.xml");
  const relationshipsBytes = await zip.read("ppt/_rels/presentation.xml.rels");

  if (!presentationBytes || !relationshipsBytes) {
    throw new UserFacingError("This is not a valid PowerPoint PPTX file.");
  }

  const decoder = new TextDecoder();
  const presentation = parseXmlDocument(
    decoder.decode(presentationBytes),
    "PPTX",
    Parser,
  );
  const relationships = parseXmlDocument(
    decoder.decode(relationshipsBytes),
    "PPTX",
    Parser,
  );

  const relationshipMap = new Map();

  for (const relationship of relationships.getElementsByTagName(
    "Relationship",
  )) {
    const id = relationship.getAttribute("Id");
    const target = relationship.getAttribute("Target");
    const type = relationship.getAttribute("Type") || "";

    if (id && target && type.endsWith("/slide")) {
      relationshipMap.set(id, getRelationshipPath(target));
    }
  }

  const slideIds = presentation.getElementsByTagName("p:sldId");
  const slides = [];
  let totalChars = 0;
  let cut = false;

  for (const slideId of slideIds) {
    const relationshipId = slideId.getAttribute("r:id");

    const path = relationshipMap.get(relationshipId);
    if (!path) continue;
    if (totalChars >= MAX_EXTRACTED_TEXT_CHARS) {
      cut = true;
      break;
    }

    const slideBytes = await zip.read(path);
    if (!slideBytes) continue;

    const text = extractSlideText(decoder.decode(slideBytes), Parser);
    if (text) {
      slides.push(text);
      totalChars += text.length + (slides.length > 1 ? 2 : 0);
    }
  }

  if (!slides.length) {
    throw new UserFacingError(
      "This PPTX file contains no readable slide text.",
    );
  }

  return truncateWithNote(
    slides.join("\n\n"),
    MAX_EXTRACTED_TEXT_CHARS,
    "PPTX file",
    { cut },
  ).text;
}
