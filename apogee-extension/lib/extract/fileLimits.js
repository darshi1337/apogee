import { UserFacingError } from "../util/userError.js";

// Single source of truth for user-supplied file ceilings, matching the
// tab-PDF ceiling enforced in pageExtraction.js. Extension messaging and the
// base64 + binary copies in the popup path balloon past this point, so every
// file entry point (select, drop, tab PDF) checks against the same number.
export const MAX_UPLOAD_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_UPLOAD_FILE_MB = 50;

export const UPLOAD_MIME_TYPES = {
  ".pdf": ["application/pdf"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ".pptx": [
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  ".xlsx": [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  ".epub": ["application/epub+zip"],
  ".txt": ["text/plain"],
  ".md": ["text/markdown", "text/x-markdown", "text/plain"],
  ".json": ["application/json", "text/json", "text/plain"],
  ".html": ["text/html", "text/plain"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
  ".rtf": [
    "text/rtf",
    "application/rtf",
    "text/richtext",
    "application/msword",
  ],
  ".odt": ["application/vnd.oasis.opendocument.text"],
  ".mdx": [
    "text/mdx",
    "text/markdown",
    "text/x-markdown",
    "text/plain",
    // shared-mime-info maps .mdx to a Sega 32X ROM, so Linux browsers say this.
    "application/x-genesis-32x-rom",
  ],
  ".tex": ["text/x-tex", "application/x-tex", "text/plain"],
  ".csv": [
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
  ],
  ".tsv": ["text/tab-separated-values", "text/plain"],
};

// Single source for the extension the kind gate and the reader branch on.
export function uploadExtension(name = "") {
  return name.toLowerCase().match(/\.[^.]+$/)?.[0];
}

function uploadLabel(extension) {
  if (extension === ".pdf") return "PDF";
  if (extension === ".docx") return "DOCX file";
  if (extension === ".rtf") return "RTF file";
  if (extension === ".odt") return "ODT file";
  return "file";
}

// One gate for the whole upload: kind first, then size, both before any read.
// Returns the extension so the caller picks a reader without repeating the
// name matching.
export function assertUploadOk(file) {
  const extension = uploadExtension(file.name);
  assertUploadTypeOk(file);
  assertUploadSizeOk(file.size, uploadLabel(extension));
  return extension;
}

export function assertUploadTypeOk({ name = "", type = "" }) {
  const allowedTypes = UPLOAD_MIME_TYPES[uploadExtension(name)];
  const mimeType = type.split(";")[0].trim().toLowerCase();
  // Browsers may leave MIME empty or report a generic binary type even for
  // supported files, so these values rely on the extension instead.
  if (
    allowedTypes &&
    (!mimeType ||
      mimeType === "application/octet-stream" ||
      allowedTypes.includes(mimeType))
  ) {
    return;
  }
  throw new UserFacingError(
    "Unsupported file type. Please choose a PDF, DOCX, TXT, Markdown (.md), JSON, HTML, PNG, JPEG, WebP, RTF, ODT, MDX, LaTeX (.tex), CSV, or TSV file, or a supported audio or video file.",
  );
}

export function assertUploadSizeOk(byteLength, label = "file") {
  if (typeof byteLength === "number" && byteLength > MAX_UPLOAD_FILE_BYTES) {
    throw new UserFacingError(
      `This ${label} is ${Math.round(byteLength / 1024 / 1024)} MB, ` +
        `which exceeds the ${MAX_UPLOAD_FILE_MB} MB limit for in-extension processing.`,
    );
  }
}

// DOCX hardening. Only word/document.xml is ever inflated, so a swarm of
// entries is not the vector - a single deflate bomb is. Cap its expansion
// two ways: relative to its own compressed size (a legitimate document.xml
// compresses roughly 5-15x; 100x is generous headroom) and absolutely.
export const MAX_DOCX_EXPANSION_RATIO = 100;
export const MAX_DOCX_XML_BYTES = 100 * 1024 * 1024;

// Central-directory entry count bound. Legitimate documents carry tens of
// parts; anything past this is malformed or hostile, and it keeps the parse
// loop proportional to the (already size-checked) input.
export const MAX_DOCX_ENTRIES = 10000;

// PDF text accumulation backstop. Input bytes are already capped above; this
// bounds pathological content-stream inflation inside the parser before the
// result string itself becomes the OOM vector.
export const MAX_PDF_TEXT_CHARS = 25 * 1024 * 1024;

// Finished-summary backstop (#211 follow-up). stream-finished text arrives
// via extension messaging and is written to cache/history, so bound it
// before it fans out: real summaries are kilobytes, 1 MB is generous.
export const MAX_FINALIZE_TEXT_CHARS = 1024 * 1024;

// Bilibili subtitle hardening. Track JSON comes from the hdslb CDN and each
// entry is mapped into a segment, so a malformed track with millions of
// entries (or megabyte bodies) would turn the service worker into an OOM
// vector. Real tracks are hundreds of segments and tens of KB; both ceilings
// are generous headroom, mirroring the PDF/DOCX accumulation backstops above.
export const MAX_BILIBILI_SUBTITLE_SEGMENTS = 5000;
export const MAX_BILIBILI_SUBTITLE_CHARS = 500 * 1024;

// Pasted-text and plain-text file ceiling (#211), also the selected-text
// ceiling (#471). file.size bounds the upload (~50 MB string), but two
// post-read text paths were unbounded: file.text() for txt/md/json/html and
// the pasted-text dialog. A multi-MB string here becomes thousands of prompt
// chunks (slow prompt / local OOM), so truncate early with a note, mirroring
// truncateForPrompt's convention.
export const MAX_PASTED_CHARS = 100 * 1024;

// Expanded-text working ceiling (#267). PDF/DOCX extraction inflates a 50 MB
// upload into megabytes of text; the popup cannot hold the full expansion
// plus prompt chunks, and summarizeCustomContent truncates to MAX_PASTED_CHARS
// downstream anyway. Capping at the same size at the extraction site bounds
// peak memory and keeps one user-visible truncation note instead of two.
// The truncated output is sized to fit back through truncateWithNote
// untouched (room is reserved for the note), so the choke point stays quiet.
export const MAX_EXTRACTED_TEXT_CHARS = MAX_PASTED_CHARS;

// How much of a text-based document (CSV, TSV, LaTeX, MDX) is read. Markup and
// comments are dropped, so this is well above the output cap.
export const MAX_DOCUMENT_SOURCE_BYTES = 2 * 1024 * 1024;

// Cut a string without leaving a dangling lead surrogate at the boundary,
// so truncating emoji-heavy text never emits a broken character.
function sliceOnCharBoundary(text, maxLength) {
  let head = text.slice(0, Math.max(0, maxLength));
  if (/[\uD800-\uDBFF]$/.test(head)) head = head.slice(0, -1);
  return head;
}

// One helper for every user-visible text cap: trim, cap, and append a labeled
// note. The label names the input kind ("pasted", "selected", "PDF file").
// The head reserves room for the note so output never exceeds maxChars, and
// the cut respects surrogate pairs. `cut` says the caller already left content
// out, so the note is due even when what remains fits.
export function truncateWithNote(text, maxChars, label, { cut = false } = {}) {
  const clean = (text || "").trim();
  if (!clean || (clean.length <= maxChars && !cut)) {
    return { text: clean, truncated: false };
  }
  const note = `[...${label} content truncated to the first ${maxChars} characters...]`;
  const head = sliceOnCharBoundary(clean, maxChars - note.length - 2).trimEnd();
  return { text: `${head}\n\n${note}`, truncated: true };
}

// Absolute map-stage ceiling (#269). getMaxChunks bounds the reduce budget
// per model, but the no-selector fallback keeps every chunk, so a very long
// page is still dozens of sequential model calls. Capping mapped chunks
// bounds total calls regardless of ingress size.
export const MAX_ABSOLUTE_MAP_CHUNKS = 64;

// Live stream-text ceiling (#269). finalizeSummaryJob caps at write time,
// but stream.text grows with every token before that. Stop accumulating
// past the same 1 MB so a runaway model cannot bloat SW/offscreen memory.
export const MAX_STREAM_TEXT_CHARS = MAX_FINALIZE_TEXT_CHARS;

export function appendStreamTextCapped(current, addition) {
  const text = `${current || ""}${addition || ""}`;
  if (text.length <= MAX_STREAM_TEXT_CHARS) return { text, truncated: false };
  return { text: text.slice(0, MAX_STREAM_TEXT_CHARS), truncated: true };
}

// Test-only role (#500): the live copy of this encoder lives inside the
// function passed to chrome.scripting.executeScript in
// lib/extract/pageExtraction.js, and injected code cannot import modules.
// This module-level copy is therefore the executable spec of the algorithm
// the PDF path relies on: the tests below pin its invariants, and a
// wiring-guard test keeps the injected copy's slice size in sync with it.
//
// Slice size for incremental base64 encoding below. Must stay a multiple of 3
// so each slice encodes to a whole number of base64 quanta and slices can be
// encoded independently without corrupting boundary bytes.
export const BASE64_SLICE_BYTES = 0x9000;

// Encode bytes to base64 one slice at a time (#267). The naive
// binary-string-then-btoa pattern holds the input bytes, a full-size binary
// string, and the full base64 output concurrently (~3x a 50 MB upload in
// UTF-16 strings). Here only the input, the growing output, and one 36 KiB
// slice are live at once; each slice's binary string is released per
// iteration.
export function bytesToBase64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += BASE64_SLICE_BYTES) {
    const slice = bytes.subarray(i, i + BASE64_SLICE_BYTES);
    let binary = "";
    const STEP = 0x8000;
    for (let j = 0; j < slice.length; j += STEP) {
      binary += String.fromCharCode.apply(null, slice.subarray(j, j + STEP));
    }
    out += btoa(binary);
  }
  return out;
}

// Best-effort stream-reader teardown shared by readTextHead below and the
// DOCX inflator: cancel/release throw when the reader already closed, and
// both call sites want to ignore exactly that.
export async function cancelReader(reader) {
  try {
    await reader.cancel();
  } catch {
    // intent: best-effort reader cleanup
  }
}

function releaseReaderLock(reader) {
  try {
    reader.releaseLock();
  } catch {
    // intent: best-effort reader cleanup
  }
}

const utf16Encoding = (bytes) =>
  (bytes[0] === 0xff && bytes[1] === 0xfe && "utf-16le") ||
  (bytes[0] === 0xfe && bytes[1] === 0xff && "utf-16be");

// UTF-16 by BOM, else UTF-8, else windows-1252, which is what spreadsheet and
// editor exports on Windows tend to be. A cut source may end in half a
// character.
export function decodeText(bytes, cut) {
  const wide = utf16Encoding(bytes);
  if (wide) return new TextDecoder(wide).decode(bytes, { stream: cut });
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes, {
      stream: cut,
    });
  } catch {
    const text = new TextDecoder().decode(bytes, { stream: cut });
    // A BOM or other characters that did decode mean UTF-8 with damage in it.
    const utf8 =
      (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) ||
      /[^\p{ASCII}\ufffd]/u.test(text);
    return utf8 ? text : new TextDecoder("windows-1252").decode(bytes);
  }
}

// Read at most maxChars+1 characters of a user-supplied file (#267).
// file.text() on a 50 MB upload materializes the whole string before the
// caller can truncate it; streaming slices through a TextDecoder and
// cancelling past the cap keeps peak memory proportional to the cap, not the
// file. Returns { text, truncated } with the same note convention as
// truncateWithNote. UTF-8 note: every character costs >= 1 byte, so a file
// whose byte size fits the cap cannot exceed it and is read whole.
export async function readTextHead(file, maxChars = MAX_PASTED_CHARS) {
  if (
    typeof file.size === "number" &&
    file.size <= maxChars &&
    typeof file.arrayBuffer === "function"
  ) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return truncateWithNote(decodeText(bytes, false), maxChars, "file");
  }
  const reader = file.stream().getReader();
  // Only counts characters, to know when to stop. The encoding is chosen once
  // the whole head is here.
  const counter = new TextDecoder();
  const chunks = [];
  let size = 0;
  let length = 0;
  let truncated = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      length += counter.decode(value, { stream: true }).length;
      // UTF-16 takes two bytes a character, which the count above does not see.
      if (
        utf16Encoding(chunks[0]) ? size > 2 * maxChars + 2 : length > maxChars
      ) {
        truncated = true;
        await cancelReader(reader);
        break;
      }
    }
  } finally {
    releaseReaderLock(reader);
  }
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
  return truncateWithNote(decodeText(bytes, truncated), maxChars, "file");
}

// Chunked decoding immediately downsamples each decoded segment to 16 kHz mono
// (~3.84 MB/min) instead of retaining a full-file multi-channel AudioBuffer,
// allowing higher file-size and duration caps within bounded memory.
export const MAX_MEDIA_FILE_MB = 250;
export const MAX_MEDIA_FILE_BYTES = MAX_MEDIA_FILE_MB * 1024 * 1024;
export const MAX_CLOUD_AUDIO_MB = 25;
export const MAX_CLOUD_AUDIO_BYTES = MAX_CLOUD_AUDIO_MB * 1024 * 1024;
export const MAX_MEDIA_DURATION_SECONDS = 30 * 60;
export const MEDIA_DECODE_CHUNK_BYTES = 4 * 1024 * 1024;
export const TARGET_ASR_SAMPLE_RATE = 16000;
export const MAX_MEDIA_AUDIO_SAMPLES =
  TARGET_ASR_SAMPLE_RATE * MAX_MEDIA_DURATION_SECONDS;

export const MEDIA_MIME_TYPES = {
  ".mp3": ["audio/mpeg", "audio/mp3"],
  ".wav": ["audio/wav", "audio/wave", "audio/x-wav"],
  ".m4a": ["audio/mp4", "audio/x-m4a", "audio/m4a"],
  ".ogg": ["audio/ogg", "application/ogg"],
  ".flac": ["audio/flac", "audio/x-flac"],
  ".webm": ["audio/webm", "video/webm"],
  ".mp4": ["video/mp4", "audio/mp4"],
  ".mov": ["video/quicktime"],
  ".mkv": ["video/x-matroska", "video/matroska"],
  ".opus": ["audio/ogg", "audio/opus", "application/ogg"],
};

export function isDirectMediaUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (!/^https?:$/i.test(parsed.protocol)) return false;
    const ext = uploadExtension(parsed.pathname);
    return Boolean(ext && MEDIA_MIME_TYPES[ext]);
  } catch {
    return false;
  }
}

export function assertMediaTypeOk({ name = "", type = "" } = {}) {
  const ext = uploadExtension(name);
  const allowedTypes = MEDIA_MIME_TYPES[ext];
  const mimeType = String(type || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (
    allowedTypes &&
    (!mimeType ||
      mimeType === "application/octet-stream" ||
      allowedTypes.includes(mimeType))
  ) {
    return ext;
  }
  throw new UserFacingError(
    "Unsupported media file type. Please choose an MP3, WAV, M4A, OGG, Opus, FLAC, WebM, MP4, MOV, or MKV file.",
  );
}

export function assertMediaSizeOk(byteLength) {
  if (
    typeof byteLength !== "number" ||
    !Number.isFinite(byteLength) ||
    byteLength <= 0
  ) {
    throw new UserFacingError("Media file is empty or unreadable.");
  }
  if (byteLength > MAX_MEDIA_FILE_BYTES) {
    throw new UserFacingError(
      `This media file is ${Math.round(byteLength / 1024 / 1024)} MB, ` +
        `which exceeds the ${MAX_MEDIA_FILE_MB} MB limit for local transcription.`,
    );
  }
}

export function assertMediaUploadOk(file) {
  if (!file || typeof file !== "object") {
    throw new UserFacingError("No media file provided.");
  }
  const ext = assertMediaTypeOk(file);
  assertMediaSizeOk(file.size);
  return ext;
}
