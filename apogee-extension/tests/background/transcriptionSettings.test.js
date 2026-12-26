import test from "node:test";
import assert from "node:assert/strict";

import {
  getTranscriptionSettings,
  saveTranscriptionSettings,
} from "../../background/transcriptionSettings.js";

function mockStorage(t, permission = true) {
  const previousChrome = globalThis.chrome;
  const data = {};

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: data[key],
        }),
        set: async (values) => {
          Object.assign(data, values);
        },
        remove: async (key) => {
          delete data[key];
        },
      },
    },
    permissions: {
      contains: async () => permission,
    },
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  return data;
}

test("cloud transcription is disabled by default", async (t) => {
  mockStorage(t);

  const result = await getTranscriptionSettings();

  assert.equal(result.providers.openai.consent, false);
  assert.equal(result.providers.groq.consent, false);
  assert.equal(result.providers.openai.hasApiKey, false);
});

test("settings never expose stored credentials", async (t) => {
  mockStorage(t);

  const result = await saveTranscriptionSettings({
    provider: "openai",
    apiKey: "secret-test-key",
  });

  assert.equal(result.providers.openai.hasApiKey, true);
  assert.equal(JSON.stringify(result).includes("secret-test-key"), false);
});

test("unknown providers are rejected", async (t) => {
  mockStorage(t);

  await assert.rejects(
    () =>
      saveTranscriptionSettings({
        provider: "unknown",
        consent: true,
      }),
    /Unsupported transcription provider/,
  );
});

test("unknown settings are rejected", async (t) => {
  mockStorage(t);

  await assert.rejects(
    () =>
      saveTranscriptionSettings({
        provider: "openai",
        endpoint: "https://example.com",
      }),
    /Unsupported transcription setting/,
  );
});

test("consent requires browser permission", async (t) => {
  mockStorage(t, false);

  await saveTranscriptionSettings({
    provider: "openai",
    apiKey: "test-key",
  });

  await assert.rejects(
    () =>
      saveTranscriptionSettings({
        provider: "openai",
        consent: true,
      }),
    /Browser permission is required/,
  );

  const result = await getTranscriptionSettings();

  assert.equal(result.providers.openai.consent, false);
});

test("consent requires saved credentials", async (t) => {
  mockStorage(t);

  await assert.rejects(
    () =>
      saveTranscriptionSettings({
        provider: "openai",
        consent: true,
      }),
    /Save a provider API key first/,
  );
});

test("explicit consent can be granted and revoked", async (t) => {
  mockStorage(t);

  await saveTranscriptionSettings({
    provider: "openai",
    apiKey: "test-key",
  });

  const granted = await saveTranscriptionSettings({
    provider: "openai",
    consent: true,
  });

  assert.equal(granted.providers.openai.consent, true);
  assert.equal(granted.providers.groq.consent, false);

  const revoked = await saveTranscriptionSettings({
    provider: "openai",
    consent: false,
  });

  assert.equal(revoked.providers.openai.consent, false);
});

test("saving credentials and granting consent together is rejected", async (t) => {
  mockStorage(t);

  await assert.rejects(
    () =>
      saveTranscriptionSettings({
        provider: "openai",
        apiKey: "test-key",
        consent: true,
      }),
    /Save credentials before granting consent/,
  );
});
