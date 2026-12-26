import { UserFacingError } from "../util/userError.js";
import {
  cancelReader,
  MAX_DOCX_ENTRIES,
  MAX_DOCX_EXPANSION_RATIO,
  MAX_DOCX_XML_BYTES,
} from "./fileLimits.js";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function readString(bytes) {
  return new TextDecoder().decode(bytes);
}

export function decodeXml(text) {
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

function extractDocumentXml(xml) {
  const paragraphs = [];
  const paragraphPattern = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let paragraph;
  while ((paragraph = paragraphPattern.exec(xml))) {
    const body = paragraph[1];
    const style = body.match(/<w:pStyle[^>]+w:val="([^"]+)"/i)?.[1] || "";
    let text = "";
    const tokenPattern =
      /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:(?:tab|br)(?:\s[^>]*)?\/>/gi;
    let token;
    while ((token = tokenPattern.exec(body))) {
      text += decodeXml(
        token[1] ?? (token[0].toLowerCase().includes("<w:tab") ? "\t" : "\n"),
      );
    }
    if (!text.trim()) continue;
    const heading = /^Heading\d+$/i.test(style);
    paragraphs.push(`${heading ? "# " : ""}${text.trim()}`);
  }
  return paragraphs.join("\n\n").trim();
}

const tooLarge = (label) =>
  new UserFacingError(
    `This ${label} file expands to an unreasonable size and cannot be processed safely.`,
  );

async function inflate(bytes, label, budget) {
  if (typeof DecompressionStream !== "function") {
    throw new UserFacingError(
      `This browser cannot decompress ${label} files. Try exporting the document as PDF or plain text.`,
    );
  }
  // A single deflate entry can expand orders of magnitude beyond its stored
  // size (the classic zip bomb), so accumulate with the stream reader and
  // abort past the ceiling instead of awaiting one unbounded buffer.
  const maxBytes = Math.min(
    bytes.length * MAX_DOCX_EXPANSION_RATIO,
    MAX_DOCX_XML_BYTES,
  );
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    budget.left -= value.byteLength;
    if (total > maxBytes || budget.left < 0) {
      await cancelReader(reader);
      throw tooLarge(label);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function centralDirectoryEntries(bytes, view, label) {
  // Per the ZIP spec the end-of-central-directory record sits within the
  // last 64 KiB (the archive comment is a uint16 length), so only that tail
  // is scanned. Scanning the whole file would turn a large hostile input
  // into tens of millions of wasted reads.
  const EOCD_SEARCH_WINDOW = 22 + 65535;
  const scanStart = Math.max(0, bytes.length - EOCD_SEARCH_WINDOW);
  for (let i = bytes.length - 22; i >= scanStart; i--) {
    if (view.getUint32(i, true) !== EOCD_SIGNATURE) continue;
    const count = view.getUint16(i + 10, true);
    if (count > MAX_DOCX_ENTRIES) {
      throw new UserFacingError(`This ${label} file is corrupt.`);
    }
    const offset = view.getUint32(i + 16, true);
    const entries = [];
    let cursor = offset;
    for (let index = 0; index < count; index++) {
      if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
        throw new UserFacingError(`This ${label} file is corrupt.`);
      }
      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const name = readString(
        bytes.subarray(cursor + 46, cursor + 46 + nameLength),
      );
      entries.push({
        name,
        flags,
        method,
        compressedSize,
        localOffset,
      });
      cursor += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }
  throw new UserFacingError(`This file is not a valid ${label} archive.`);
}

async function readEntry(bytes, view, entry, label, budget) {
  if (entry.flags & 1) {
    throw new UserFacingError(`This ${label} file is password-protected.`);
  }
  const offset = entry.localOffset;
  if (view.getUint32(offset, true) !== LOCAL_SIGNATURE) {
    throw new UserFacingError(`This ${label} file is corrupt.`);
  }
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const start = offset + 30 + nameLength + extraLength;
  const end = start + entry.compressedSize;
  if (end > bytes.length)
    throw new UserFacingError(`This ${label} file is corrupt.`);
  const compressed = bytes.subarray(start, end);
  if (entry.method === 0) {
    budget.left -= compressed.length;
    if (budget.left < 0) throw tooLarge(label);
    return compressed;
  }
  if (entry.method === 8) return inflate(compressed, label, budget);
  throw new UserFacingError(
    `This ${label} uses an unsupported compression method.`,
  );
}

// Opens a ZIP-based document. The returned reader inflates one entry under the
// same ceilings for every format, or gives null when there is none. `label`
// names the format in errors. Reads that share a `budget` share its bytes.
export function openZip(arrayBuffer, label) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = centralDirectoryEntries(bytes, view, label);
  return async (name, budget = { left: Infinity }) => {
    const entry = entries.find((candidate) => candidate.name === name);
    return entry ? readEntry(bytes, view, entry, label, budget) : null;
  };
}

export async function extractDocxText(arrayBuffer) {
  const read = openZip(arrayBuffer, "DOCX");
  const xmlBytes = await read("word/document.xml");
  if (!xmlBytes) {
    throw new UserFacingError("This is not a valid Word DOCX file.");
  }
  const text = extractDocumentXml(readString(xmlBytes));
  if (!text)
    throw new UserFacingError("This DOCX file contains no readable text.");
  return text;
}
