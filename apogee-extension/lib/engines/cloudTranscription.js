import {
  requireTranscriptionAuthorization,
  registerTranscriptionRequest,
  startAuthorizedTranscription,
} from "../storage/transcriptionConsent.js";

import {
  assertMediaUploadOk,
  MAX_EXTRACTED_TEXT_CHARS,
  truncateWithNote,
} from "../extract/fileLimits.js";

import { getTranscriptionProvider } from "./transcriptionProviders.js";

export {
  TRANSCRIPTION_PROVIDERS,
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "./transcriptionProviders.js";

const MAX_CLOUD_AUDIO_BYTES = 25 * 1024 * 1024;

const MAX_CLOUD_RESPONSE_BYTES = 2 * 1024 * 1024;

async function readCloudResponse(response, signal) {
  const reader = response.body?.getReader();

  if (!reader) {
    throw new Error("Cloud transcription response is unreadable.");
  }

  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";

  try {
    while (true) {
      signal?.throwIfAborted();

      const { done, value } = await reader.read();

      if (done) break;

      bytes += value.byteLength;

      if (bytes > MAX_CLOUD_RESPONSE_BYTES) {
        throw new Error("Cloud transcription response exceeds size limit.");
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
    signal?.throwIfAborted();

    return JSON.parse(text);
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Preserve the original error.
    }
    reader.releaseLock();
  }
}

export async function transcribeWithCloud({ provider, file, apiKey, signal }) {
  const config = getTranscriptionProvider(provider);

  if (!(file instanceof Blob)) {
    throw new Error("A valid audio file is required.");
  }

  assertMediaUploadOk(file);

  if (file.size === 0 || file.size > MAX_CLOUD_AUDIO_BYTES) {
    throw new Error("Invalid cloud transcription file size.");
  }

  if (
    typeof apiKey !== "string" ||
    !apiKey.trim() ||
    apiKey.length > 4096 ||
    Array.from(apiKey).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    throw new Error("A valid provider API key is required.");
  }

  const request = registerTranscriptionRequest(provider);

  try {
    const combinedSignal = signal
      ? AbortSignal.any([signal, request.signal])
      : request.signal;

    combinedSignal.throwIfAborted();

    const formData = new FormData();

    formData.append("file", file, file.name);
    formData.append("model", config.model);

    const response = await startAuthorizedTranscription(
      provider,
      () =>
        fetch(config.endpoint, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: formData,
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          signal: combinedSignal,
        }),
      combinedSignal,
    );

    if (!response.ok) {
      throw new Error(
        `${config.label} transcription failed (HTTP ${response.status}).`,
      );
    }

    const result = await readCloudResponse(response, combinedSignal);

    combinedSignal.throwIfAborted();

    await requireTranscriptionAuthorization(provider);

    combinedSignal.throwIfAborted();

    const transcript =
      typeof result?.text === "string" ? result.text.trim() : "";

    if (!transcript) {
      throw new Error("No transcript was returned.");
    }

    return {
      source: `cloud-transcription:${provider}`,
      transcript: truncateWithNote(
        transcript,
        MAX_EXTRACTED_TEXT_CHARS,
        "transcript",
      ).text,
      segments: [],
    };
  } finally {
    request.release();
  }
}
