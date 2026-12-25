import { getTranscriptionProvider } from "../engines/transcriptionProviders.js";

import { updateTranscriptionCredentials } from "./transcriptionConsent.js";

function credentialKey(provider) {
  getTranscriptionProvider(provider);
  return `transcriptionApiKey:${provider}`;
}

export async function getTranscriptionApiKey(provider) {
  const key = credentialKey(provider);
  const stored = await chrome.storage.local.get(key);

  return typeof stored[key] === "string" ? stored[key] : "";
}

export async function saveTranscriptionApiKey(provider, apiKey) {
  const key = credentialKey(provider);

  if (
    typeof apiKey !== "string" ||
    !apiKey.trim() ||
    apiKey.length > 4096 ||
    Array.from(apiKey).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    })
  ) {
    throw new Error("Invalid transcription API key.");
  }

  await updateTranscriptionCredentials(provider, async () => {
    await chrome.storage.local.set({
      [key]: apiKey.trim(),
    });
  });
}

export async function clearTranscriptionApiKey(provider) {
  const key = credentialKey(provider);

  await updateTranscriptionCredentials(provider, async () => {
    await chrome.storage.local.remove(key);
  });
}
