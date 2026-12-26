import { resolveMediaTranscript } from "./mediaTranscribe.js";
import { UserFacingError } from "../util/userError.js";

import {
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "../engines/transcriptionProviders.js";

export async function resolveTranscriptionWithFallback({
  file = null,
  url = "",
  preferredProvider = "local",
  modelId,
  runtimePreference,
  requestConsent,
  workerTranscribe,
  onStatus = () => {},
  signal,
  localTranscribe = resolveMediaTranscript,
} = {}) {
  const errors = [];
  let cloudAttempted = false;

  if (preferredProvider !== "local") {
    getTranscriptionProvider(preferredProvider);
  }

  if (preferredProvider === "local") {
    signal?.throwIfAborted();

    onStatus("Attempting local transcription...");

    try {
      const result = await localTranscribe({
        file,
        url,
        modelId,
        runtimePreference,
      });

      signal?.throwIfAborted();

      return result;
    } catch (error) {
      signal?.throwIfAborted();

      if (error?.name === "AbortError") {
        throw error;
      }

      if (!file || !requestConsent || !workerTranscribe) {
        throw error;
      }

      errors.push("Local transcription failed.");
      onStatus("Local transcription failed.");
    }
  }

  if (!file || !requestConsent || !workerTranscribe) {
    throw new Error("Cloud transcription is unavailable for this request.");
  }

  const providers =
    preferredProvider === "local"
      ? TRANSCRIPTION_PROVIDER_ORDER
      : [preferredProvider];

  for (const provider of providers) {
    signal?.throwIfAborted();

    const config = getTranscriptionProvider(provider);

    onStatus(`Requesting consent for ${config.label}...`);

    const granted = await requestConsent(provider);

    signal?.throwIfAborted();

    if (granted === null) {
      errors.push(`${config.label} is not configured.`);
      onStatus(`${config.label} is not configured.`);
      continue;
    }

    if (granted !== true) {
      throw new UserFacingError(
        cloudAttempted
          ? "Cloud transcription cancelled. No further audio was uploaded."
          : "Cloud transcription cancelled. No audio was uploaded.",
      );
    }

    try {
      onStatus(`Transcribing with ${config.label}...`);

      cloudAttempted = true;
      const result = await workerTranscribe({
        provider,
        file,
        signal,
      });

      signal?.throwIfAborted();

      return {
        ...result,
        fallbackNotes: errors,
      };
    } catch (error) {
      signal?.throwIfAborted();

      if (error?.name === "AbortError") {
        throw error;
      }

      errors.push(`${config.label} transcription failed.`);
      onStatus(`${config.label} transcription failed.`);
    }
  }

  throw new UserFacingError(
    `Transcription failed. ${errors.join(" ")} Check your transcription settings or try local transcription.`,
  );
}
