import { encodeTranscriptionFile } from "../lib/extract/transcriptionTransfer.js";

import { getTranscriptionProvider } from "../lib/engines/transcriptionProviders.js";
import { UserFacingError } from "../lib/util/userError.js";
import { t } from "../lib/util/i18n.js";

export async function requestCloudTranscription({ provider, file, signal }) {
  getTranscriptionProvider(provider);

  signal?.throwIfAborted();

  const audio = await encodeTranscriptionFile(file);

  signal?.throwIfAborted();

  return new Promise((resolve, reject) => {
    const port = chrome.runtime.connect({
      name: "cloud-transcription",
    });

    let settled = false;
    let timeout;

    function finish(error, result) {
      if (settled) return;

      settled = true;

      clearTimeout(timeout);

      signal?.removeEventListener("abort", cancel);

      try {
        port.disconnect();
      } catch {
        // Connection already closed.
      }

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    }

    function cancel() {
      try {
        port.postMessage({ type: "cancel" });
      } catch {
        // Connection already closed.
      }

      finish(new DOMException("Transcription cancelled.", "AbortError"));
    }

    port.onMessage.addListener((message) => {
      if (message?.type === "done") {
        const result = message.result;

        if (
          typeof result?.transcript !== "string" ||
          result.source !== `cloud-transcription:${provider}`
        ) {
          finish(new Error("Invalid transcription response."));
          return;
        }

        finish(null, result);
      } else if (message?.type === "cancelled") {
        finish(new DOMException("Transcription cancelled.", "AbortError"));
      } else if (message?.type === "error") {
        const text =
          typeof message.error === "string" &&
          message.error.trim() &&
          message.error.length <= 240
            ? message.error.trim()
            : t("transcriptionCloudFailedGeneric");

        finish(new UserFacingError(text));
      }
    });

    port.onDisconnect.addListener(() => {
      finish(new Error("Transcription connection was lost."));
    });

    timeout = setTimeout(() => {
      finish(new DOMException("Cloud transcription timed out.", "AbortError"));
    }, 120000);

    signal?.addEventListener("abort", cancel, {
      once: true,
    });

    if (signal?.aborted) {
      cancel();
      return;
    }

    try {
      port.postMessage({
        type: "start",
        payload: {
          provider,
          audio,
        },
      });
    } catch {
      finish(new Error("Unable to transfer audio."));
    }
  });
}
