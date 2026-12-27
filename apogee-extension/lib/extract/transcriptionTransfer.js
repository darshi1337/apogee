import { assertMediaUploadOk, MAX_CLOUD_AUDIO_BYTES } from "./fileLimits.js";

export const MAX_TRANSFER_BYTES = MAX_CLOUD_AUDIO_BYTES;

const MAX_ENCODED_LENGTH = Math.ceil(MAX_TRANSFER_BYTES / 3) * 4;

export async function encodeTranscriptionFile(file) {
  if (!(file instanceof File)) {
    throw new Error("Invalid transcription file.");
  }

  assertMediaUploadOk(file);

  if (file.size === 0 || file.size > MAX_TRANSFER_BYTES) {
    throw new Error("Invalid transcription file size.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const chunks = [];

  for (let i = 0; i < bytes.length; i += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }

  return {
    name: file.name,
    type: file.type,
    size: file.size,
    data: btoa(chunks.join("")),
  };
}

export function decodeTranscriptionFile(payload) {
  if (
    !payload ||
    typeof payload.name !== "string" ||
    payload.name.length === 0 ||
    payload.name.length > 255 ||
    typeof payload.type !== "string" ||
    payload.type.length > 128 ||
    !Number.isSafeInteger(payload.size) ||
    payload.size <= 0 ||
    payload.size > MAX_TRANSFER_BYTES ||
    typeof payload.data !== "string" ||
    payload.data.length > MAX_ENCODED_LENGTH ||
    payload.data.length !== Math.ceil(payload.size / 3) * 4
  ) {
    throw new Error("Invalid transcription transfer.");
  }

  let decoded;

  try {
    decoded = atob(payload.data);
  } catch {
    throw new Error("Invalid encoded audio.");
  }

  if (decoded.length !== payload.size) {
    throw new Error("Transcription size mismatch.");
  }

  const bytes = Uint8Array.from(decoded, (character) =>
    character.charCodeAt(0),
  );

  const file = new File([bytes], payload.name, {
    type: payload.type,
  });

  assertMediaUploadOk(file);

  return file;
}
