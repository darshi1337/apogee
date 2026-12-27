import {
  requireTranscriptionAuthorization,
  registerTranscriptionRequest,
  startAuthorizedTranscription,
} from "../storage/transcriptionConsent.js";

import {
  assertMediaUploadOk,
  MAX_CLOUD_AUDIO_BYTES,
  MAX_CLOUD_AUDIO_MB,
  MAX_EXTRACTED_TEXT_CHARS,
  truncateWithNote,
} from "../extract/fileLimits.js";

import { getTranscriptionProvider } from "./transcriptionProviders.js";
import { UserFacingError } from "../util/userError.js";
import { t } from "../util/i18n.js";

export {
  TRANSCRIPTION_PROVIDERS,
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "./transcriptionProviders.js";

const MAX_CLOUD_RESPONSE_BYTES = 2 * 1024 * 1024;

function cloudError(key, substitutions) {
  return new UserFacingError(t(key, substitutions));
}

function httpCloudError(status, label) {
  if (status === 401 || status === 403) {
    return cloudError("transcriptionCloudInvalidKey", [label]);
  }

  if (status === 413) {
    return cloudError("transcriptionCloudProviderTooLarge", [label]);
  }

  if (status === 429) {
    return cloudError("transcriptionCloudRateLimited", [label]);
  }

  if (status === 400 || status === 415 || status === 422) {
    return cloudError("transcriptionCloudRejected", [label]);
  }

  if (status >= 500) {
    return cloudError("transcriptionCloudUnavailable", [label]);
  }

  return cloudError("transcriptionCloudFailedWithStatus", [
    label,
    String(status),
  ]);
}

async function readCloudResponse(response, signal, label) {
  const reader = response.body?.getReader();

  if (!reader) {
    throw cloudError("transcriptionCloudInvalidResponse", [label]);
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
        throw cloudError("transcriptionCloudResponseTooLarge", [label]);
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();
    signal?.throwIfAborted();

    try {
      return JSON.parse(text);
    } catch {
      throw cloudError("transcriptionCloudInvalidResponse", [label]);
    }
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

  if (file.size > MAX_CLOUD_AUDIO_BYTES) {
    throw cloudError("transcriptionCloudFileTooLarge", [
      String(MAX_CLOUD_AUDIO_MB),
    ]);
  }

  assertMediaUploadOk(file);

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

    let response;

    try {
      response = await startAuthorizedTranscription(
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
    } catch (error) {
      combinedSignal.throwIfAborted();

      if (error?.name === "AbortError" || error?.isUserFacing) {
        throw error;
      }

      throw cloudError("transcriptionCloudNetworkError", [config.label]);
    }

    if (!response.ok) {
      throw httpCloudError(response.status, config.label);
    }

    let result;

    try {
      result = await readCloudResponse(response, combinedSignal, config.label);
    } catch (error) {
      combinedSignal.throwIfAborted();

      if (error?.name === "AbortError" || error?.isUserFacing) {
        throw error;
      }

      throw cloudError("transcriptionCloudInvalidResponse", [config.label]);
    }

    combinedSignal.throwIfAborted();

    await requireTranscriptionAuthorization(provider);

    combinedSignal.throwIfAborted();

    const transcript =
      typeof result?.text === "string" ? result.text.trim() : "";

    if (!transcript) {
      throw cloudError("transcriptionCloudNoTranscript", [config.label]);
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
