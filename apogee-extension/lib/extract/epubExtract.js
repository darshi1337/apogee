import { UserFacingError } from "../util/userError.js";
import { MAX_EXTRACTED_TEXT_CHARS, truncateWithNote } from "./fileLimits.js";
import { createZipReader } from "./zipExtract.js";
import { parseXmlDocument } from "./xml.js";

function resolveEpubPath(basePath, target) {
  const parts = basePath.split("/").filter(Boolean);
  parts.pop();

  for (const part of target.replace(/^\/+/, "").split("/")) {
    if (part === "..") {
      if (parts.length === 0) {
        return null;
      }
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  }

  return parts.join("/");
}

function extractXhtmlText(xml, Parser) {
  const document = parseXmlDocument(xml, "EPUB", Parser);
  const elements = document.querySelectorAll(
    "h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption",
  );
  const output = [];

  for (const node of elements) {
    const text = node.textContent?.replace(/\s+/g, " ").trim();
    if (text) output.push(text);
  }

  return output.join("\n\n");
}

export async function extractEpubText(
  arrayBuffer,
  Parser = globalThis.DOMParser,
) {
  const zip = createZipReader(arrayBuffer);
  const containerBytes = await zip.read("META-INF/container.xml");

  if (!containerBytes) {
    throw new UserFacingError("This is not a valid EPUB file.");
  }

  const decoder = new TextDecoder();
  const container = parseXmlDocument(
    decoder.decode(containerBytes),
    "EPUB",
    Parser,
  );

  const rootfile = container.getElementsByTagName("rootfile")[0];
  const packagePath = rootfile?.getAttribute("full-path");
  const resolvedPackagePath = packagePath
    ? resolveEpubPath("", packagePath)
    : null;

  if (!resolvedPackagePath) {
    throw new UserFacingError("This EPUB file has no readable book package.");
  }

  const packageBytes = await zip.read(resolvedPackagePath);

  if (!packageBytes) {
    throw new UserFacingError("This EPUB file is missing its book package.");
  }

  const book = parseXmlDocument(decoder.decode(packageBytes), "EPUB", Parser);

  const manifest = new Map();

  for (const item of book.getElementsByTagName("item")) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    const mediaType = item.getAttribute("media-type") || "";

    if (id && href && mediaType.includes("xhtml")) {
      manifest.set(id, resolveEpubPath(resolvedPackagePath, href));
    }
  }

  const chapters = [];
  let totalChars = 0;
  let cut = false;

  for (const itemref of book.getElementsByTagName("itemref")) {
    const id = itemref.getAttribute("idref");
    const path = manifest.get(id);

    if (!path) continue;
    if (totalChars >= MAX_EXTRACTED_TEXT_CHARS) {
      cut = true;
      break;
    }

    const chapterBytes = await zip.read(path);
    if (!chapterBytes) continue;

    const text = extractXhtmlText(decoder.decode(chapterBytes), Parser);

    if (text) {
      chapters.push(text);
      totalChars += text.length + (chapters.length > 1 ? 2 : 0);
    }
  }

  if (!chapters.length) {
    throw new UserFacingError("This EPUB file contains no readable book text.");
  }

  return truncateWithNote(
    chapters.join("\n\n"),
    MAX_EXTRACTED_TEXT_CHARS,
    "EPUB file",
    { cut },
  ).text;
}
