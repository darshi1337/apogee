import {
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "../lib/engines/transcriptionProviders.js";

import {
  hasTranscriptionConsent,
  hasTranscriptionPermission,
  grantTranscriptionConsent,
  revokeTranscriptionConsent,
} from "../lib/storage/transcriptionConsent.js";

import {
  getTranscriptionApiKey,
  saveTranscriptionApiKey,
  clearTranscriptionApiKey,
} from "../lib/storage/transcriptionCredentials.js";

export async function getTranscriptionSettings() {
  const providers = {};

  for (const provider of TRANSCRIPTION_PROVIDER_ORDER) {
    providers[provider] = {
      hasApiKey: Boolean(await getTranscriptionApiKey(provider)),
      consent: await hasTranscriptionConsent(provider),
      permission: await hasTranscriptionPermission(provider),
    };
  }

  return { providers };
}

export async function saveTranscriptionSettings(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Invalid transcription settings.");
  }

  const allowed = new Set(["provider", "apiKey", "consent"]);

  if (Object.keys(payload).some((key) => !allowed.has(key))) {
    throw new Error("Unsupported transcription setting.");
  }

  const { provider } = payload;

  getTranscriptionProvider(provider);

  if (
    Object.hasOwn(payload, "consent") &&
    typeof payload.consent !== "boolean"
  ) {
    throw new Error("Invalid transcription consent.");
  }

  if (Object.hasOwn(payload, "apiKey") && typeof payload.apiKey !== "string") {
    throw new Error("Invalid transcription API key.");
  }

  if (payload.consent === true && Object.hasOwn(payload, "apiKey")) {
    throw new Error("Save credentials before granting consent.");
  }

  if (payload.consent === false) {
    await revokeTranscriptionConsent(provider);
  }

  if (Object.hasOwn(payload, "apiKey")) {
    if (payload.apiKey === "") {
      await clearTranscriptionApiKey(provider);
    } else {
      await saveTranscriptionApiKey(provider, payload.apiKey);
    }
  }

  if (payload.consent === true) {
    await grantTranscriptionConsent(provider, async () => {
      if (!(await hasTranscriptionPermission(provider))) {
        throw new Error("Browser permission is required.");
      }

      if (!(await getTranscriptionApiKey(provider))) {
        throw new Error("Save a provider API key first.");
      }
    });
  }

  return getTranscriptionSettings();
}
