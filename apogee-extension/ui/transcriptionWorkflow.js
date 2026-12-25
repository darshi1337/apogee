import { resolveTranscriptionWithFallback } from "../lib/extract/transcriptionFallback.js";

import { requestCloudTranscription } from "./transcriptionClient.js";

import { requestCloudUploadConsent } from "./transcriptionConsentDialog.js";

export async function transcribeWithUserConsent({
  file = null,
  url = "",
  preferredProvider = "local",
  onStatus = () => {},
  signal,
} = {}) {
  return resolveTranscriptionWithFallback({
    file,
    url,
    preferredProvider,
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
        onStatus("Cloud transcription is not enabled for this provider.");

        return null;
      }

      return requestCloudUploadConsent(provider, {
        signal,
      });
    },

    workerTranscribe: requestCloudTranscription,
  });
}
