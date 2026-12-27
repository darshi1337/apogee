import test from "node:test";
import assert from "node:assert/strict";

import { resolveTranscriptionWithFallback } from "../../lib/extract/transcriptionFallback.js";
import { MAX_CLOUD_AUDIO_BYTES } from "../../lib/extract/fileLimits.js";
import { UserFacingError } from "../../lib/util/userError.js";

const file = new File(["test audio"], "audio.wav", {
  type: "audio/wav",
});

test("local transcription is attempted first", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,

    localTranscribe: async () => {
      calls.push("local");

      return {
        source: "on-device-transcription",
        transcript: "Local transcript",
        segments: [],
      };
    },

    workerTranscribe: async () => {
      calls.push("cloud");
      throw new Error("Unexpected cloud request");
    },
  });

  assert.deepEqual(calls, ["local"]);
  assert.equal(result.source, "on-device-transcription");
});

test("successful local transcription never requests cloud consent", async () => {
  let consentRequests = 0;

  await resolveTranscriptionWithFallback({
    file,

    localTranscribe: async () => ({
      source: "on-device-transcription",
      transcript: "Local transcript",
      segments: [],
    }),

    requestConsent: async () => {
      consentRequests++;
      return true;
    },
  });

  assert.equal(consentRequests, 0);
});

test("denied consent prevents cloud fallback", async () => {
  const calls = [];

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,

        localTranscribe: async () => {
          calls.push("local");
          throw new Error("Local transcription failed");
        },

        requestConsent: async (provider) => {
          calls.push(`consent:${provider}`);
          return false;
        },

        workerTranscribe: async () => {
          calls.push("cloud");
        },
      }),
    /Cloud transcription cancelled. No audio was uploaded/,
  );

  assert.deepEqual(calls, ["local", "consent:openai"]);
});

test("local failure without consent handler cannot upload", async () => {
  let cloudCalls = 0;

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,

        localTranscribe: async () => {
          throw new Error("Local transcription failed");
        },

        workerTranscribe: async () => {
          cloudCalls++;
        },
      }),
    /Local transcription failed/,
  );

  assert.equal(cloudCalls, 0);
});
test("provider failure falls back in fixed order with separate consent", async (t) => {
  const calls = [];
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

  const result = await resolveTranscriptionWithFallback({
    file,

    localTranscribe: async () => {
      calls.push("local");
      throw new Error("Local transcription failed");
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return true;
    },

    workerTranscribe: async ({ provider }) => {
      calls.push(`cloud:${provider}`);

      if (provider === "openai") {
        throw new Error("OpenAI unavailable");
      }

      return {
        source: "cloud-transcription:groq",
        transcript: "Groq transcript",
        segments: [],
      };
    },
  });

  assert.deepEqual(calls, [
    "local",
    "consent:openai",
    "cloud:openai",
    "consent:groq",
    "cloud:groq",
  ]);

  assert.equal(result.source, "cloud-transcription:groq");

  assert.ok(result.fallbackNotes.length > 0);
});
test("aborted local transcription never attempts cloud fallback", async () => {
  let consentCalls = 0;

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,
        localTranscribe: async () => {
          throw new DOMException("Cancelled", "AbortError");
        },
        requestConsent: async () => {
          consentCalls++;
          return true;
        },
      }),
    { name: "AbortError" },
  );

  assert.equal(consentCalls, 0);
});

test("aborted cloud transcription never attempts another provider", async (t) => {
  const previousChrome = globalThis.chrome;
  const calls = [];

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

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,
        localTranscribe: async () => {
          throw new Error("Local transcription failed");
        },
        requestConsent: async (provider) => {
          calls.push(`consent:${provider}`);
          return true;
        },
        workerTranscribe: async ({ provider }) => {
          calls.push(`cloud:${provider}`);
          throw new DOMException("Cancelled", "AbortError");
        },
      }),
    { name: "AbortError" },
  );

  assert.deepEqual(calls, ["consent:openai", "cloud:openai"]);
});

test("explicit cloud selection bypasses local transcription", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,
    preferredProvider: "groq",

    localTranscribe: async () => {
      calls.push("local");
      throw new Error("Unexpected local transcription");
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return true;
    },

    workerTranscribe: async ({ provider }) => {
      calls.push(`cloud:${provider}`);

      return {
        source: `cloud-transcription:${provider}`,
        transcript: "Cloud transcript",
        segments: [],
      };
    },
  });

  assert.deepEqual(calls, ["consent:groq", "cloud:groq"]);

  assert.equal(result.source, "cloud-transcription:groq");
});

test("explicit cloud selection still requires consent", async () => {
  let uploads = 0;

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,
        preferredProvider: "openai",
        requestConsent: async () => false,

        workerTranscribe: async () => {
          uploads++;
        },
      }),
    /Cloud transcription cancelled. No audio was uploaded/,
  );

  assert.equal(uploads, 0);
});

test("unconfigured provider is skipped safely", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,

    localTranscribe: async () => {
      throw new Error("Local transcription failed");
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return provider === "openai" ? null : true;
    },

    workerTranscribe: async ({ provider }) => {
      calls.push(`cloud:${provider}`);

      return {
        source: `cloud-transcription:${provider}`,
        transcript: "Groq transcript",
        segments: [],
      };
    },
  });

  assert.deepEqual(calls, ["consent:openai", "consent:groq", "cloud:groq"]);

  assert.equal(result.source, "cloud-transcription:groq");
  assert.match(result.fallbackNotes.join(" "), /OpenAI is not configured/);
});

test("local transcription receives selected model and runtime preferences", async () => {
  const modelId = "onnx-community/whisper-tiny";
  const runtimePreference = "webgpu";

  const result = await resolveTranscriptionWithFallback({
    file,
    modelId,
    runtimePreference,

    localTranscribe: async (options) => {
      assert.equal(options.file, file);
      assert.equal(options.modelId, modelId);
      assert.equal(options.runtimePreference, runtimePreference);

      return {
        source: "on-device-transcription",
        transcript: "Local transcript",
        segments: [],
        runtime: "webgpu",
        modelId,
      };
    },

    requestConsent: async () => {
      assert.fail("Cloud consent should not be requested");
    },

    workerTranscribe: async () => {
      assert.fail("Cloud transcription should not be called");
    },
  });

  assert.equal(result.source, "on-device-transcription");
  assert.equal(result.runtime, "webgpu");
  assert.equal(result.modelId, modelId);
});

test("explicit cloud failure falls back to local transcription", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,
    preferredProvider: "groq",

    localTranscribe: async () => {
      calls.push("local");

      return {
        source: "on-device-transcription",
        transcript: "Local transcript",
        segments: [],
      };
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return true;
    },

    workerTranscribe: async ({ provider }) => {
      calls.push(`cloud:${provider}`);
      throw new UserFacingError("Groq is unavailable. Try again later.");
    },
  });

  assert.deepEqual(calls, ["consent:groq", "cloud:groq", "local"]);
  assert.equal(result.source, "on-device-transcription");
  assert.match(result.fallbackNotes.join(" "), /Groq is unavailable/);
});

test("unconfigured preferred cloud provider falls back to local", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,
    preferredProvider: "openai",

    localTranscribe: async () => {
      calls.push("local");

      return {
        source: "on-device-transcription",
        transcript: "Local transcript",
        segments: [],
      };
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return null;
    },

    workerTranscribe: async () => {
      assert.fail("Cloud transcription should not run");
    },
  });

  assert.deepEqual(calls, ["consent:openai", "local"]);
  assert.equal(result.source, "on-device-transcription");
  assert.match(result.fallbackNotes.join(" "), /OpenAI is not configured/);
});

test("failed preferred cloud, local, and next cloud use fixed order", async () => {
  const calls = [];

  const result = await resolveTranscriptionWithFallback({
    file,
    preferredProvider: "openai",

    localTranscribe: async () => {
      calls.push("local");
      throw new UserFacingError("No speech was detected in this media.");
    },

    requestConsent: async (provider) => {
      calls.push(`consent:${provider}`);
      return true;
    },

    workerTranscribe: async ({ provider }) => {
      calls.push(`cloud:${provider}`);

      if (provider === "openai") {
        throw new UserFacingError("OpenAI is unavailable. Try again later.");
      }

      return {
        source: "cloud-transcription:groq",
        transcript: "Groq transcript",
        segments: [],
      };
    },
  });

  assert.deepEqual(calls, [
    "consent:openai",
    "cloud:openai",
    "local",
    "consent:groq",
    "cloud:groq",
  ]);
  assert.equal(result.source, "cloud-transcription:groq");
  assert.match(result.fallbackNotes.join(" "), /No speech was detected/);
  assert.match(result.fallbackNotes.join(" "), /OpenAI is unavailable/);
});

test("local failure reason is preserved when cloud is not configured", async () => {
  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file,

        localTranscribe: async () => {
          throw new UserFacingError("No speech was detected in this media.");
        },

        requestConsent: async () => null,

        workerTranscribe: async () => {
          assert.fail("Cloud transcription should not run");
        },
      }),
    (error) => {
      assert.equal(error.isUserFacing, true);
      assert.match(error.message, /No speech was detected in this media/);
      assert.match(error.message, /OpenAI is not configured/);
      return true;
    },
  );
});

test("oversized files skip cloud consent and keep local failure reason", async () => {
  let consentCalls = 0;
  const oversizedFile = { size: MAX_CLOUD_AUDIO_BYTES + 1 };

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file: oversizedFile,

        localTranscribe: async () => {
          throw new UserFacingError(
            "This media file is 300 MB, which exceeds the 250 MB limit for local transcription.",
          );
        },

        requestConsent: async () => {
          consentCalls++;
          return true;
        },

        workerTranscribe: async () => {
          assert.fail("Cloud transcription should not run");
        },
      }),
    (error) => {
      assert.match(error.message, /300 MB/);
      assert.match(error.message, /too large for cloud transcription/);
      return true;
    },
  );

  assert.equal(consentCalls, 0);
});

test("empty files skip cloud consent and keep local failure reason", async () => {
  let consentCalls = 0;
  const emptyFile = { size: 0 };

  await assert.rejects(
    () =>
      resolveTranscriptionWithFallback({
        file: emptyFile,

        localTranscribe: async () => {
          throw new UserFacingError("Media file is empty or unreadable.");
        },

        requestConsent: async () => {
          consentCalls++;
          return true;
        },

        workerTranscribe: async () => {
          assert.fail("Cloud transcription should not run");
        },
      }),
    (error) => {
      assert.match(error.message, /empty or unreadable/);
      assert.match(error.message, /file is empty/);
      return true;
    },
  );

  assert.equal(consentCalls, 0);
});
