import { getTranscriptionProvider } from "../lib/engines/transcriptionProviders.js";

import { handleTrapTabKey } from "../lib/util/a11y.js";

export function requestCloudUploadConsent(
  provider,
  { root = globalThis.document, signal } = {},
) {
  const config = getTranscriptionProvider(provider);

  const dialog = root.getElementById("transcriptionConsentDialog");

  const description = root.getElementById("transcriptionConsentDescription");

  const cancel = root.getElementById("transcriptionConsentCancel");

  const allow = root.getElementById("transcriptionConsentAllow");

  if (
    !dialog ||
    !description ||
    !cancel ||
    !allow ||
    signal?.aborted ||
    !dialog.classList.contains("hidden")
  ) {
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    const opener = root.activeElement;
    let settled = false;

    function finish(granted) {
      if (settled) return;

      settled = true;

      dialog.classList.add("hidden");

      cancel.removeEventListener("click", deny);
      allow.removeEventListener("click", accept);
      dialog.removeEventListener("keydown", onKey);
      dialog.removeEventListener("click", onBackdrop);
      signal?.removeEventListener("abort", deny);

      if (opener?.isConnected) {
        opener.focus();
      }

      resolve(granted);
    }

    function deny() {
      finish(false);
    }

    function accept() {
      finish(true);
    }

    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        deny();
      } else if (event.key === "Tab") {
        handleTrapTabKey(event, dialog, root.activeElement);
      }
    }

    function onBackdrop(event) {
      if (event.target === dialog) deny();
    }

    description.textContent =
      `Your media file will be sent to ${config.label} ` +
      `(${config.origin}) for transcription. ` +
      "The provider may process or retain your audio " +
      "according to its privacy policy. " +
      "Do you allow this upload?";

    cancel.addEventListener("click", deny);
    allow.addEventListener("click", accept);
    dialog.addEventListener("keydown", onKey);
    dialog.addEventListener("click", onBackdrop);

    signal?.addEventListener("abort", deny, {
      once: true,
    });

    dialog.classList.remove("hidden");

    cancel.focus();

    if (signal?.aborted) deny();
  });
}
