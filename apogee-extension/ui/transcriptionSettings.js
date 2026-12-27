import { t } from "../lib/util/i18n.js";

import { TRANSCRIPTION_PROVIDER_ORDER } from "../lib/engines/transcriptionProviders.js";

import { requestTranscriptionPermission } from "../lib/storage/transcriptionConsent.js";

export async function initTranscriptionSettings({
  root = globalThis.document,
  sendMessage = (message) => globalThis.chrome.runtime.sendMessage(message),
  requestPermission = requestTranscriptionPermission,
  translate = t,
} = {}) {
  const panels = TRANSCRIPTION_PROVIDER_ORDER.map((provider) => ({
    provider,
    element: root.querySelector(`[data-transcription-provider="${provider}"]`),
    state: null,
    busy: false,
  })).filter((panel) => panel.element);

  if (!panels.length) return;

  const preferredProvider = root.querySelector(
    "#transcriptionPreferredProvider",
  );

  if (preferredProvider) {
    const storageKey = "transcriptionPreferredProvider";
    const validProviders = ["local", ...TRANSCRIPTION_PROVIDER_ORDER];

    preferredProvider.disabled = true;

    try {
      const stored = await chrome.storage.local.get(storageKey);
      const saved = stored[storageKey];

      preferredProvider.value = validProviders.includes(saved)
        ? saved
        : "local";
    } catch {
      preferredProvider.value = "local";
    } finally {
      preferredProvider.disabled = false;
    }

    preferredProvider.addEventListener("change", async () => {
      const value = preferredProvider.value;

      if (!validProviders.includes(value)) {
        preferredProvider.value = "local";
        return;
      }

      try {
        await chrome.storage.local.set({
          [storageKey]: value,
        });
      } catch {
        preferredProvider.value = "local";
      }
    });
  }

  function controls(panel) {
    const query = (name) =>
      panel.element.querySelector(`[data-transcription="${name}"]`);

    return {
      key: query("key"),
      keyStatus: query("key-status"),
      save: query("save-key"),
      clear: query("clear-key"),
      grant: query("grant"),
      revoke: query("revoke"),
      status: query("status"),
    };
  }

  function render(panel, status) {
    const c = controls(panel);
    const state = panel.state;
    const disabled = panel.busy || !state;

    panel.element.setAttribute("aria-busy", String(panel.busy));

    c.key.disabled = disabled;
    c.save.disabled = disabled;
    c.clear.disabled = disabled || !state?.hasApiKey;
    c.grant.disabled =
      disabled || !state?.hasApiKey || (state?.consent && state?.permission);

    c.revoke.disabled = disabled || !state?.consent;

    c.keyStatus.textContent = translate(
      state?.hasApiKey ? "transcriptionKeySaved" : "transcriptionKeyMissing",
    );

    c.status.textContent = translate(
      status ||
        (state?.consent && state?.permission
          ? "transcriptionConsentGranted"
          : "transcriptionConsentMissing"),
    );
  }

  function apply(response) {
    for (const panel of panels) {
      const state = response?.providers?.[panel.provider];

      if (
        !state ||
        typeof state.hasApiKey !== "boolean" ||
        typeof state.consent !== "boolean" ||
        typeof state.permission !== "boolean"
      ) {
        throw new Error("Invalid transcription settings.");
      }
    }

    for (const panel of panels) {
      panel.state = response.providers[panel.provider];
      render(panel);
    }
  }

  async function save(panel, payload) {
    const response = await sendMessage({
      target: "service-worker",
      action: "transcription-settings-save",
      payload: {
        provider: panel.provider,
        ...payload,
      },
    });

    if (response?.error) {
      throw new Error("Transcription settings unavailable.");
    }

    apply(response);
  }

  async function run(panel, operation) {
    if (panel.busy || !panel.state) return;

    panel.busy = true;
    render(panel, "transcriptionSettingsLoading");

    let status;

    try {
      status = await operation();
    } catch {
      status = "transcriptionSettingsError";
    } finally {
      panel.busy = false;
      render(panel, status);
    }
  }

  for (const panel of panels) {
    const c = controls(panel);

    render(panel, "transcriptionSettingsLoading");

    c.save.addEventListener("click", () => {
      const apiKey = c.key.value.trim();

      if (!apiKey) return;

      void run(panel, async () => {
        await save(panel, { apiKey });
        c.key.value = "";
      });
    });

    c.clear.addEventListener("click", () => {
      c.key.value = "";

      void run(panel, () => save(panel, { apiKey: "" }));
    });

    c.grant.addEventListener("click", () => {
      void run(panel, async () => {
        const granted = await requestPermission(panel.provider);

        if (!granted) {
          return "transcriptionPermissionDenied";
        }

        await save(panel, { consent: true });
      });
    });

    c.revoke.addEventListener("click", () => {
      void run(panel, () => save(panel, { consent: false }));
    });
  }

  try {
    const response = await sendMessage({
      target: "service-worker",
      action: "transcription-settings-get",
    });

    if (response?.error) {
      throw new Error("Settings unavailable.");
    }

    apply(response);
  } catch {
    for (const panel of panels) {
      panel.state = null;
      render(panel, "transcriptionSettingsError");
    }
  }
}
