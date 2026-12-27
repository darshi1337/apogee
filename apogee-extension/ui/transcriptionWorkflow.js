import { resolveTranscriptionWithFallback } from "../lib/extract/transcriptionFallback.js";

import { requestCloudTranscription } from "./transcriptionClient.js";

import { requestCloudUploadConsent } from "./transcriptionConsentDialog.js";
import { t } from "../lib/util/i18n.js";

export async function transcribeWithUserConsent({
  file = null,
  url = "",
  preferredProvider = "local",
  modelId,
  runtimePreference,
  onStatus = () => {},
  signal,
} = {}) {
  return resolveTranscriptionWithFallback({
    file,
    url,
    preferredProvider,
    modelId,
    runtimePreference,
    signal,
    onStatus,

    requestConsent: async (provider) => {
      signal?.throwIfAborted();

      const settings = await chrome.runtime.sendMessage({
        target: "service-worker",
        action: "transcription-settings-get",
      });

      const state = settings?.providers?.[provider];

      if (!state?.hasApiKey || !state?.consent || !state?.permission) {
        onStatus(t("transcriptionCloudNotEnabled"));

        return null;
      }

      return requestCloudUploadConsent(provider, {
        signal,
      });
    },

    workerTranscribe: requestCloudTranscription,
  });
}
