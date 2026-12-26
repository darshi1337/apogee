import {
  getTranscriptionProvider,
  transcribeWithCloud,
} from "../lib/engines/cloudTranscription.js";

import {
  requireTranscriptionAuthorization,
  registerTranscriptionRequest,
} from "../lib/storage/transcriptionConsent.js";

import { getTranscriptionApiKey } from "../lib/storage/transcriptionCredentials.js";

import { decodeTranscriptionFile } from "../lib/extract/transcriptionTransfer.js";

export async function runCloudTranscription(payload, { signal } = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Invalid transcription request.");
  }

  const allowed = new Set(["provider", "audio"]);

  if (Object.keys(payload).some((key) => !allowed.has(key))) {
    throw new Error("Unsupported transcription request.");
  }

  const { provider, audio } = payload;

  getTranscriptionProvider(provider);

  const request = registerTranscriptionRequest(provider);

  const combinedSignal = signal
    ? AbortSignal.any([signal, request.signal])
    : request.signal;

  try {
    combinedSignal.throwIfAborted();

    await requireTranscriptionAuthorization(provider);

    combinedSignal.throwIfAborted();

    const apiKey = await getTranscriptionApiKey(provider);

    combinedSignal.throwIfAborted();

    if (!apiKey) {
      throw new Error("Provider API key is unavailable.");
    }

    const file = decodeTranscriptionFile(audio);

    combinedSignal.throwIfAborted();

    return await transcribeWithCloud({
      provider,
      file,
      apiKey,
      signal: combinedSignal,
    });
  } finally {
    request.release();
  }
}

export function attachTranscriptionPort(port) {
  const controller = new AbortController();

  let started = false;
  let disconnected = false;

  function post(message) {
    if (disconnected) return;

    try {
      port.postMessage(message);
    } catch {
      disconnected = true;
      controller.abort();
    }
  }

  port.onDisconnect.addListener(() => {
    disconnected = true;
    controller.abort();
  });

  port.onMessage.addListener(async (message) => {
    if (message?.type === "cancel") {
      controller.abort();
      return;
    }

    if (started || disconnected) return;

    started = true;

    if (message?.type !== "start") {
      post({
        type: "error",
        error: "Invalid transcription message.",
      });
      return;
    }

    try {
      const result = await runCloudTranscription(message.payload, {
        signal: controller.signal,
      });

      controller.signal.throwIfAborted();

      post({
        type: "done",
        result,
      });
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") {
        post({ type: "cancelled" });
      } else {
        post({
          type: "error",
          error: "Cloud transcription failed.",
        });
      }
    }
  });
}
