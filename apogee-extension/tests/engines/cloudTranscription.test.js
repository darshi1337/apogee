import test from "node:test";
import assert from "node:assert/strict";

import {
  getTranscriptionProvider,
  TRANSCRIPTION_PROVIDER_ORDER,
  transcribeWithCloud,
} from "../../lib/engines/cloudTranscription.js";

test("cloud transcription uses a fixed provider order", () => {
  assert.deepEqual(TRANSCRIPTION_PROVIDER_ORDER, ["openai", "groq"]);
});

test("unsupported providers are rejected", () => {
  assert.throws(
    () => getTranscriptionProvider("unknown"),
    /Unsupported transcription provider/,
  );
});

test("OpenAI uses the fixed transcription endpoint", () => {
  const provider = getTranscriptionProvider("openai");

  assert.equal(
    provider.endpoint,
    "https://api.openai.com/v1/audio/transcriptions",
  );
});

test("Groq uses the fixed transcription endpoint", () => {
  const provider = getTranscriptionProvider("groq");

  assert.equal(
    provider.endpoint,
    "https://api.groq.com/openai/v1/audio/transcriptions",
  );
});

test("invalid media is rejected before upload", async () => {
  await assert.rejects(
    () =>
      transcribeWithCloud({
        provider: "openai",
        file: null,
        apiKey: "test-key",
      }),
    /A valid audio file is required/,
  );
});

test("empty media is rejected before upload", async () => {
  await assert.rejects(
    () =>
      transcribeWithCloud({
        provider: "openai",
        file: new File([], "empty.wav", { type: "audio/wav" }),
        apiKey: "test-key",
      }),
    /Media file is empty or unreadable/,
  );
});

test("invalid API keys are rejected before upload", async () => {
  const file = new File(["test audio"], "audio.wav", {
    type: "audio/wav",
  });

  await assert.rejects(
    () =>
      transcribeWithCloud({
        provider: "openai",
        file,
        apiKey: "",
      }),
    /A valid provider API key is required/,
  );
});
test("cloud upload is blocked without consent", async (t) => {
  let fetchCalls = 0;

  t.mock.method(globalThis, "fetch", async () => {
    fetchCalls++;
    throw new Error("Unexpected network request");
  });

  const previousChrome = globalThis.chrome;

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({}),
      },
    },
    permissions: {
      contains: async () => true,
    },
  };

  const file = new File(["test audio"], "audio.wav", {
    type: "audio/wav",
  });

  await assert.rejects(
    () =>
      transcribeWithCloud({
        provider: "openai",
        file,
        apiKey: "test-key",
      }),
    /Explicit cloud transcription consent is required/,
  );

  assert.equal(fetchCalls, 0);
});

test("cloud upload is blocked without browser permission", async (t) => {
  let fetchCalls = 0;

  t.mock.method(globalThis, "fetch", async () => {
    fetchCalls++;
    throw new Error("Unexpected network request");
  });

  const previousChrome = globalThis.chrome;

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: true,
        }),
      },
    },
    permissions: {
      contains: async () => false,
    },
  };

  const file = new File(["test audio"], "audio.wav", {
    type: "audio/wav",
  });

  await assert.rejects(
    () =>
      transcribeWithCloud({
        provider: "openai",
        file,
        apiKey: "test-key",
      }),
    /Cloud transcription browser permission is required/,
  );

  assert.equal(fetchCalls, 0);
});
function mockAuthorizedCloud(t, response) {
  const previousChrome = globalThis.chrome;

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: true,
        }),
      },
    },
    permissions: {
      contains: async () => true,
    },
  };

  return t.mock.method(
    globalThis,
    "fetch",
    typeof response === "function" ? response : async () => response,
  );
}

function cloudTestInput() {
  return {
    provider: "openai",
    file: new File(["test audio"], "audio.wav", {
      type: "audio/wav",
    }),
    apiKey: "test-key",
  };
}

test("authorized cloud transcription returns a transcript", async (t) => {
  const fetchMock = mockAuthorizedCloud(
    t,
    new Response(
      JSON.stringify({
        text: "Test transcript",
      }),
    ),
  );

  const result = await transcribeWithCloud(cloudTestInput());

  assert.equal(result.transcript, "Test transcript");
  assert.equal(result.source, "cloud-transcription:openai");
  assert.equal(fetchMock.mock.callCount(), 1);

  const [url, options] = fetchMock.mock.calls[0].arguments;

  assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
});

test("oversized cloud responses are rejected", async (t) => {
  mockAuthorizedCloud(
    t,
    new Response(
      JSON.stringify({
        text: "a".repeat(3 * 1024 * 1024),
      }),
    ),
  );

  await assert.rejects(
    () => transcribeWithCloud(cloudTestInput()),
    /OpenAI returned an oversized transcription response/,
  );
});

test("empty cloud transcripts are rejected", async (t) => {
  mockAuthorizedCloud(
    t,
    new Response(
      JSON.stringify({
        text: "",
      }),
    ),
  );

  await assert.rejects(
    () => transcribeWithCloud(cloudTestInput()),
    /OpenAI returned no transcript/,
  );
});

test("revoked consent prevents future cloud uploads", async (t) => {
  const { revokeTranscriptionConsent } =
    await import("../../lib/storage/transcriptionConsent.js");

  const previousChrome = globalThis.chrome;
  const data = {
    "transcriptionConsent:openai": true,
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: data[key],
        }),
        remove: async (key) => {
          delete data[key];
        },
      },
    },
    permissions: {
      contains: async () => true,
    },
  };

  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected upload");
  });

  await revokeTranscriptionConsent("openai");

  await assert.rejects(
    () => transcribeWithCloud(cloudTestInput()),
    /Explicit cloud transcription consent is required/,
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("cancelled transcription cannot upload audio", async (t) => {
  const fetchMock = mockAuthorizedCloud(
    t,
    new Response(
      JSON.stringify({
        text: "Unexpected transcript",
      }),
    ),
  );

  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      transcribeWithCloud({
        ...cloudTestInput(),
        signal: controller.signal,
      }),
    { name: "AbortError" },
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("revocation during authorization prevents audio upload", async (t) => {
  const { revokeTranscriptionConsent } =
    await import("../../lib/storage/transcriptionConsent.js");

  const previousChrome = globalThis.chrome;

  const data = {
    "transcriptionConsent:openai": true,
  };

  let enterPermissionCheck;
  let releasePermissionCheck;

  const permissionEntered = new Promise((resolve) => {
    enterPermissionCheck = resolve;
  });

  const permissionGate = new Promise((resolve) => {
    releasePermissionCheck = resolve;
  });

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: data[key],
        }),
        remove: async (key) => {
          delete data[key];
        },
      },
    },
    permissions: {
      contains: async () => {
        enterPermissionCheck();
        await permissionGate;
        return true;
      },
    },
  };

  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected audio upload");
  });

  const pending = transcribeWithCloud(cloudTestInput());

  const rejected = assert.rejects(pending, { name: "AbortError" });

  await permissionEntered;

  const revocation = revokeTranscriptionConsent("openai");

  releasePermissionCheck();

  await revocation;
  await rejected;

  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(data["transcriptionConsent:openai"], undefined);
});

test("revocation aborts an in-flight cloud request", async (t) => {
  const { revokeTranscriptionConsent } =
    await import("../../lib/storage/transcriptionConsent.js");

  const previousChrome = globalThis.chrome;

  const data = {
    "transcriptionConsent:openai": true,
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  globalThis.chrome = {
    storage: {
      local: {
        get: async (key) => ({
          [key]: data[key],
        }),
        remove: async (key) => {
          delete data[key];
        },
      },
    },
    permissions: {
      contains: async () => true,
    },
  };

  let notifyStarted;

  const started = new Promise((resolve) => {
    notifyStarted = resolve;
  });

  let requestSignal;

  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async (_url, options) => {
      requestSignal = options.signal;

      return new Promise((resolve, reject) => {
        if (requestSignal.aborted) {
          reject(requestSignal.reason);
          return;
        }

        requestSignal.addEventListener(
          "abort",
          () => reject(requestSignal.reason),
          { once: true },
        );

        notifyStarted();
      });
    },
  );

  const pending = transcribeWithCloud(cloudTestInput());

  const rejected = assert.rejects(pending, { name: "AbortError" });

  await started;

  await revokeTranscriptionConsent("openai");

  await rejected;

  assert.equal(requestSignal.aborted, true);
  assert.equal(fetchMock.mock.callCount(), 1);

  assert.equal(data["transcriptionConsent:openai"], undefined);
});

for (const [status, pattern] of [
  [401, /OpenAI rejected the API key/],
  [403, /OpenAI rejected the API key/],
  [413, /OpenAI rejected the upload as too large/],
  [429, /OpenAI rate limit reached/],
  [400, /OpenAI could not transcribe this audio/],
  [500, /OpenAI is unavailable/],
  [418, /OpenAI transcription failed \(HTTP 418\)/],
]) {
  test(`cloud HTTP ${status} returns a safe message`, async (t) => {
    mockAuthorizedCloud(
      t,
      new Response("provider secret error body", { status }),
    );

    await assert.rejects(
      () => transcribeWithCloud(cloudTestInput()),
      (error) => {
        assert.equal(error.isUserFacing, true);
        assert.match(error.message, pattern);
        assert.doesNotMatch(error.message, /provider secret/);
        return true;
      },
    );
  });
}

test("cloud network failure returns a safe message", async (t) => {
  mockAuthorizedCloud(t, async () => {
    throw new TypeError("Failed to fetch api.openai.com secret");
  });

  await assert.rejects(
    () => transcribeWithCloud(cloudTestInput()),
    (error) => {
      assert.equal(error.isUserFacing, true);
      assert.match(error.message, /Could not reach OpenAI/);
      assert.doesNotMatch(error.message, /secret/);
      return true;
    },
  );
});

test("invalid cloud response JSON returns a safe message", async (t) => {
  mockAuthorizedCloud(t, new Response("not json", { status: 200 }));

  await assert.rejects(
    () => transcribeWithCloud(cloudTestInput()),
    (error) => {
      assert.equal(error.isUserFacing, true);
      assert.match(error.message, /OpenAI returned an unreadable/);
      return true;
    },
  );
});
