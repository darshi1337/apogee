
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

function corruptArchive() {
  throw new UserFacingError("This archive is corrupt or unsupported.");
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

function findEndRecord(bytes, view) {
  const windowSize = 22 + 65535;
  const start = Math.max(0, bytes.length - windowSize);

  for (let offset = bytes.length - 22; offset >= start; offset--) {
    if (!hasRange(bytes, offset, 22)) continue;
    if (view.getUint32(offset, true) !== EOCD_SIGNATURE) continue;

    const commentLength = view.getUint16(offset + 20, true);
    if (!hasRange(bytes, offset, 22 + commentLength)) continue;

    return offset;
  }

  corruptArchive();
}

function centralDirectoryEntries(bytes, view) {
  const endOffset = findEndRecord(bytes, view);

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
    corruptArchive();
  }

  const entries = [];
  let cursor = centralOffset;
  const directoryEnd = centralOffset + centralSize;

  for (let index = 0; index < totalEntries; index++) {
    if (!hasRange(bytes, cursor, 46)) corruptArchive();
    if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
      corruptArchive();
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

    const recordLength =
      46 + nameLength + extraLength + commentLength;

    if (
      !hasRange(bytes, cursor, recordLength) ||
      cursor + recordLength > directoryEnd ||
      diskStart !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      localOffset === 0xffffffff
    ) {
      corruptArchive();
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

  if (cursor !== directoryEnd) corruptArchive();

  return entries;
}

async function inflate(bytes, entry) {
  if (typeof DecompressionStream !== "function") {
    throw new UserFacingError(
      "This browser cannot decompress this document. Try exporting it as PDF or plain text.",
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
      if (total > maxBytes) {
        await cancelReader(reader);
        throw new UserFacingError(
          "This document expands to an unreasonable size and cannot be processed safely.",
        );
      }

      chunks.push(value);
    }
  } catch (error) {
    await cancelReader(reader);
    if (error instanceof UserFacingError) throw error;
    throw new UserFacingError(
      "This archive contains invalid compressed data.",
    );
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already have released its reader.
    }
  }

  if (total !== entry.uncompressedSize) {
    corruptArchive();
  }

  const output = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return output;
}

async function readEntry(bytes, view, entry) {
  if (entry.flags & 1) {
    throw new UserFacingError(
      "This document is password-protected.",
    );
  }

  // Reject patched data and unsupported encryption flags.
  if (entry.flags & 0x2041) {
    corruptArchive();
  }

  const offset = entry.localOffset;

  if (!hasRange(bytes, offset, 30)) corruptArchive();
  if (view.getUint32(offset, true) !== LOCAL_SIGNATURE) {
    corruptArchive();
  }

  const localFlags = view.getUint16(offset + 6, true);
  const localMethod = view.getUint16(offset + 8, true);
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);

  if (
    localFlags !== entry.flags ||
    localMethod !== entry.method
  ) {
    corruptArchive();
  }

  const start = offset + 30 + nameLength + extraLength;
  if (!hasRange(bytes, offset + 30, nameLength + extraLength)) {
    corruptArchive();
  }

  const end = start + entry.compressedSize;
  if (!hasRange(bytes, start, entry.compressedSize)) {
    corruptArchive();
  }

  const compressed = bytes.subarray(start, end);

  if (entry.method === 0) {
    if (
      entry.compressedSize !== entry.uncompressedSize ||
      entry.uncompressedSize > MAX_DOCX_XML_BYTES
    ) {
      corruptArchive();
    }

    return compressed;
  }

  if (entry.method === 8) {
    return inflate(compressed, entry);
  }

  throw new UserFacingError(
    "This document uses an unsupported compression method.",
  );
}


export function createZipReader(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  );

  const entries = centralDirectoryEntries(bytes, view);

  return {
    listEntries() {
      return entries.map(({ name }) => name);
    },

    async read(name) {
      const entry = entries.find((item) => item.name === name);
      if (!entry) return null;
      return readEntry(bytes, view, entry);
    },
  };
}
