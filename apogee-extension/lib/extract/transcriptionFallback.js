import { resolveMediaTranscript } from "./mediaTranscribe.js";
import { UserFacingError } from "../util/userError.js";
import { t } from "../util/i18n.js";

import { MAX_CLOUD_AUDIO_BYTES, MAX_CLOUD_AUDIO_MB } from "./fileLimits.js";

import {
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "../engines/transcriptionProviders.js";

function userFacingReason(error) {
  if (!error?.isUserFacing) return "";

  return typeof error.message === "string" ? error.message.trim() : "";
}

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
  let cloudFileNoteAdded = false;

  if (preferredProvider !== "local") {
    getTranscriptionProvider(preferredProvider);
  }

  const hasCloudSupport = Boolean(file && requestConsent && workerTranscribe);
  const cloudFileNote = !file
    ? ""
    : file.size === 0
      ? t("transcriptionCloudFileEmpty")
      : file.size > MAX_CLOUD_AUDIO_BYTES
        ? t("transcriptionCloudFileTooLarge", [String(MAX_CLOUD_AUDIO_MB)])
        : "";

  const steps =
    preferredProvider === "local"
      ? ["local", ...TRANSCRIPTION_PROVIDER_ORDER]
      : [
          preferredProvider,
          "local",
          ...TRANSCRIPTION_PROVIDER_ORDER.filter(
            (provider) => provider !== preferredProvider,
          ),
        ];

  for (const step of steps) {
    signal?.throwIfAborted();

    if (step === "local") {
      onStatus(t("transcriptionAttemptingLocal"));

      try {
        const result = await localTranscribe({
          file,
          url,
          modelId,
          runtimePreference,
        });

        signal?.throwIfAborted();

        return errors.length > 0
          ? {
              ...result,
              fallbackNotes: errors,
            }
          : result;
      } catch (error) {
        signal?.throwIfAborted();

        if (error?.name === "AbortError") {
          throw error;
        }

        if (!hasCloudSupport) {
          throw error;
        }

        const reason = userFacingReason(error);

        errors.push(
          reason
            ? t("transcriptionLocalFailedWithReason", [reason])
            : t("transcriptionLocalFailed"),
        );
        onStatus(t("transcriptionLocalFailed"));
      }

      continue;
    }

    if (!hasCloudSupport) continue;

    const config = getTranscriptionProvider(step);

    if (cloudFileNote) {
      if (!cloudFileNoteAdded) {
        errors.push(cloudFileNote);
        onStatus(cloudFileNote);
        cloudFileNoteAdded = true;
      }

      continue;
    }

    onStatus(t("transcriptionRequestingConsent", [config.label]));

    const granted = await requestConsent(step);

    signal?.throwIfAborted();

    if (granted === null) {
      const note = t("transcriptionProviderNotConfigured", [config.label]);

      errors.push(note);
      onStatus(note);
      continue;
    }

    if (granted !== true) {
      throw new UserFacingError(
        cloudAttempted
          ? t("transcriptionCloudCancelledAfterUpload")
          : t("transcriptionCloudCancelled"),
      );
    }

    try {
      onStatus(t("transcriptionTranscribingWith", [config.label]));

      cloudAttempted = true;
      const result = await workerTranscribe({
        provider: step,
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

      const note =
        userFacingReason(error) ||
        t("transcriptionCloudFailed", [config.label]);

      errors.push(note);
      onStatus(note);
    }
  }

  throw new UserFacingError(
    t("transcriptionFailedWithDetails", [errors.join(" ")]),
  );
}
