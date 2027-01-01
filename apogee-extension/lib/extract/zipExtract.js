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

function corruptArchive(label) {
  if (label === "document") {
    throw new UserFacingError("This archive is corrupt or unsupported.");
  }
  throw new UserFacingError(`This ${label} file is corrupt.`);
}

function invalidArchive(label) {
  if (label === "document") corruptArchive(label);
  throw new UserFacingError(`This file is not a valid ${label} archive.`);
}

function tooLargeArchive(label) {
  const subject = label === "document" ? "document" : `${label} file`;
  throw new UserFacingError(
    `This ${subject} expands to an unreasonable size and cannot be processed safely.`,
  );
}

function hasRange(bytes, offset, length) {
  return (
    Number.isSafeInteger(offset) &&
    Number.isSafeInteger(length) &&
    offset >= 0 &&
    length >= 0 &&
    offset <= bytes.length &&
    length <= bytes.length - offset
  );
}

function readString(bytes) {
  return new TextDecoder().decode(bytes);
}

function findEndRecord(bytes, view, label) {
  const windowSize = 22 + 65535;
  const start = Math.max(0, bytes.length - windowSize);

  for (let offset = bytes.length - 22; offset >= start; offset--) {
    if (!hasRange(bytes, offset, 22)) continue;
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;

    const commentLength = view.getUint16(offset + 20, true);
    if (!hasRange(bytes, offset, 22 + commentLength)) continue;

    return offset;
  }

  invalidArchive(label);
}

function centralDirectoryEntries(bytes, view, label) {
  const endOffset = findEndRecord(bytes, view, label);

  const diskNumber = view.getUint16(endOffset + 4, true);
  const centralDisk = view.getUint16(endOffset + 6, true);
  const diskEntries = view.getUint16(endOffset + 8, true);
  const totalEntries = view.getUint16(endOffset + 10, true);
  const centralSize = view.getUint32(endOffset + 12, true);
  const centralOffset = view.getUint32(endOffset + 16, true);

  // Multi-disk and ZIP64 archives are deliberately unsupported.
  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    diskEntries !== totalEntries ||
    totalEntries === 0xffff ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    totalEntries > MAX_DOCX_ENTRIES ||
    !hasRange(bytes, centralOffset, centralSize) ||
    centralOffset + centralSize > endOffset
  ) {
    corruptArchive(label);
  }

  const entries = [];
  let cursor = centralOffset;
  const directoryEnd = centralOffset + centralSize;

  for (let index = 0; index < totalEntries; index++) {
    if (!hasRange(bytes, cursor, 46)) corruptArchive(label);
    if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
      corruptArchive(label);
    }

    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const diskStart = view.getUint16(cursor + 34, true);
    const localOffset = view.getUint32(cursor + 42, true);

    const recordLength = 46 + nameLength + extraLength + commentLength;

    if (
      !hasRange(bytes, cursor, recordLength) ||
      cursor + recordLength > directoryEnd ||
      diskStart !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      corruptArchive(label);
    }

    const name = readString(
      bytes.subarray(cursor + 46, cursor + 46 + nameLength),
    );

    entries.push({
      name,
      flags,
      method,
      compressedSize,
      uncompressedSize,
      localOffset,
    });

    cursor += recordLength;
  }

  if (cursor !== directoryEnd) corruptArchive(label);

  return entries;
}

async function inflate(bytes, entry, label, budget) {
  if (typeof DecompressionStream !== "function") {
    throw new UserFacingError(
      `This browser cannot decompress ${label === "document" ? "this document" : `${label} files`}. Try exporting it as PDF or plain text.`,
    );
  }

  const maxBytes = Math.min(
    Math.max(entry.compressedSize, 1) * MAX_DOCX_EXPANSION_RATIO,
    MAX_DOCX_XML_BYTES,
  );

  let stream;
  try {
    stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
  } catch {
    throw new UserFacingError("This archive contains invalid compressed data.");
  }

  const reader = stream.getReader();
  const chunks = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      total += value.byteLength;
      budget.left -= value.byteLength;
      if (total > maxBytes || budget.left < 0) {
        await cancelReader(reader);
        tooLargeArchive(label);
      }

      chunks.push(value);
    }
  } catch (error) {
    await cancelReader(reader);
    if (error instanceof UserFacingError) throw error;
    throw new UserFacingError("This archive contains invalid compressed data.");
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already have released its reader.
    }
  }

  if (total !== entry.uncompressedSize) {
    corruptArchive(label);
  }

  const output = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return output;
}

async function readEntry(bytes, view, entry, label, budget) {
  const subject = label === "document" ? "document" : `${label} file`;
  if (entry.flags & 1) {
    throw new UserFacingError(`This ${subject} is password-protected.`);
  }

  // Reject patched data and unsupported encryption flags.
  if (entry.flags & 0x2041) {
    corruptArchive(label);
  }

  const offset = entry.localOffset;

  if (!hasRange(bytes, offset, 30)) corruptArchive(label);
  if (view.getUint32(offset, true) !== LOCAL_SIGNATURE) {
    corruptArchive(label);
  }

  const localFlags = view.getUint16(offset + 6, true);
  const localMethod = view.getUint16(offset + 8, true);
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);

  if (localFlags !== entry.flags || localMethod !== entry.method) {
    corruptArchive(label);
  }

  const start = offset + 30 + nameLength + extraLength;
  if (!hasRange(bytes, offset + 30, nameLength + extraLength)) {
    corruptArchive(label);
  }

  const end = start + entry.compressedSize;
  if (!hasRange(bytes, start, entry.compressedSize)) {
    corruptArchive(label);
  }

  const compressed = bytes.subarray(start, end);

  if (entry.method === 0) {
    if (
      entry.compressedSize !== entry.uncompressedSize ||
      entry.uncompressedSize > MAX_DOCX_XML_BYTES
    ) {
      corruptArchive(label);
    }
    budget.left -= compressed.length;
    if (budget.left < 0) tooLargeArchive(label);

    return compressed;
  }

  if (entry.method === 8) {
    return inflate(compressed, entry, label, budget);
  }

  throw new UserFacingError(
    `This ${subject} uses an unsupported compression method.`,
  );
}

export function createZipReader(
  arrayBuffer,
  { label = "document", maxTotalBytes = MAX_DOCX_XML_BYTES } = {},
) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const entries = centralDirectoryEntries(bytes, view, label);
  const defaultBudget = { left: maxTotalBytes };
  const cache = new Map();

  return {
    listEntries() {
      return entries.map(({ name }) => name);
    },

    async read(name, budget = defaultBudget) {
      if (cache.has(name)) {
        return cache.get(name);
      }
      const entry = entries.find((item) => item.name === name);
      if (!entry) return null;
      const result = await readEntry(bytes, view, entry, label, budget);
      cache.set(name, result);
      return result;
    },
  };
}
