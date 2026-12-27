import test from "node:test";
import assert from "node:assert/strict";

import {
  hasTranscriptionConsent,
  grantTranscriptionConsent,
  revokeTranscriptionConsent,
  requireTranscriptionConsent,
  registerTranscriptionRequest,
} from "../../lib/storage/transcriptionConsent.js";

function mockStorage() {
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
}

test("cloud consent is disabled by default", async () => {
  mockStorage();

  assert.equal(await hasTranscriptionConsent("openai"), false);
});

test("explicit consent can be granted", async () => {
  mockStorage();

  await grantTranscriptionConsent("openai");

  assert.equal(await hasTranscriptionConsent("openai"), true);
});

test("consent is isolated by provider", async () => {
  mockStorage();

  await grantTranscriptionConsent("openai");

  assert.equal(await hasTranscriptionConsent("groq"), false);
});

test("missing consent rejects authorization", async () => {
  mockStorage();

  await assert.rejects(
    () => requireTranscriptionConsent("openai"),
    /Explicit cloud transcription consent is required/,
  );
});

test("consent can be revoked", async () => {
  mockStorage();

  await grantTranscriptionConsent("openai");
  await revokeTranscriptionConsent("openai");

  assert.equal(await hasTranscriptionConsent("openai"), false);
});

test("revocation aborts active provider requests", async () => {
  mockStorage();

  await grantTranscriptionConsent("openai");

  const request = registerTranscriptionRequest("openai");

  try {
    await revokeTranscriptionConsent("openai");

    assert.equal(request.signal.aborted, true);
  } finally {
    request.release();
  }
});

test("permission removal aborts active transcription", () => {
  mockStorage();

  const listeners = new Set();

  chrome.permissions = {
    onRemoved: {
      addListener(listener) {
        listeners.add(listener);
      },
      removeListener(listener) {
        listeners.delete(listener);
      },
    },
  };

  const request = registerTranscriptionRequest("openai");

  try {
    assert.equal(listeners.size, 1);
    assert.equal(request.signal.aborted, false);

    for (const listener of listeners) {
      listener();
    }

    assert.equal(request.signal.aborted, true);
  } finally {
    request.release();
  }

  assert.equal(listeners.size, 0);
});

test("unrelated permission removal keeps active transcription", () => {
  mockStorage();

  const listeners = new Set();

  chrome.permissions = {
    onRemoved: {
      addListener(listener) {
        listeners.add(listener);
      },
      removeListener(listener) {
        listeners.delete(listener);
      },
    },
  };

  const request = registerTranscriptionRequest("openai");

  try {
    for (const listener of listeners) {
      listener({
        origins: ["https://example.com/*"],
      });
    }

    assert.equal(request.signal.aborted, false);

    for (const listener of listeners) {
      listener({
        origins: ["https://api.openai.com/*"],
      });
    }

    assert.equal(request.signal.aborted, true);
  } finally {
    request.release();
  }
});

test("completed transcription removes permission listener", () => {
  mockStorage();

  const listeners = new Set();

  chrome.permissions = {
    onRemoved: {
      addListener(listener) {
        listeners.add(listener);
      },
      removeListener(listener) {
        listeners.delete(listener);
      },
    },
  };

  const request = registerTranscriptionRequest("groq");

  try {
    assert.equal(listeners.size, 1);
  } finally {
    request.release();
  }

  assert.equal(listeners.size, 0);
});
