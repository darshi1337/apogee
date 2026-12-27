import test from "node:test";
import assert from "node:assert/strict";

import {
  getTranscriptionApiKey,
  saveTranscriptionApiKey,
  clearTranscriptionApiKey,
} from "../../lib/storage/transcriptionCredentials.js";

import {
  grantTranscriptionConsent,
  hasTranscriptionConsent,
} from "../../lib/storage/transcriptionConsent.js";

function mockCredentialStorage(t) {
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
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });
}

test("transcription credentials are empty by default", async (t) => {
  mockCredentialStorage(t);
  assert.equal(await getTranscriptionApiKey("openai"), "");
});

test("transcription credentials can be saved", async (t) => {
  mockCredentialStorage(t);

  await saveTranscriptionApiKey("openai", "test-key");

  assert.equal(await getTranscriptionApiKey("openai"), "test-key");
});

test("transcription credentials are isolated by provider", async (t) => {
  mockCredentialStorage(t);

  await saveTranscriptionApiKey("openai", "openai-test-key");
  await saveTranscriptionApiKey("groq", "groq-test-key");

  assert.equal(await getTranscriptionApiKey("openai"), "openai-test-key");

  assert.equal(await getTranscriptionApiKey("groq"), "groq-test-key");
});

test("invalid transcription credentials are rejected", async (t) => {
  mockCredentialStorage(t);

  for (const key of ["", "   ", null, "a\nb", "a".repeat(4097)]) {
    await assert.rejects(
      () => saveTranscriptionApiKey("openai", key),
      /Invalid transcription API key/,
    );
  }
});

test("changing credentials revokes existing consent", async (t) => {
  mockCredentialStorage(t);

  await grantTranscriptionConsent("openai");
  await saveTranscriptionApiKey("openai", "new-test-key");

  assert.equal(await hasTranscriptionConsent("openai"), false);
});

test("clearing credentials removes the key and revokes consent", async (t) => {
  mockCredentialStorage(t);

  await saveTranscriptionApiKey("openai", "test-key");
  await grantTranscriptionConsent("openai");

  await clearTranscriptionApiKey("openai");

  assert.equal(await getTranscriptionApiKey("openai"), "");
  assert.equal(await hasTranscriptionConsent("openai"), false);
});
