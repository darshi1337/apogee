import test from "node:test";
import assert from "node:assert/strict";

import { requestCloudTranscription } from "../../ui/transcriptionClient.js";

function setup(t, response) {
  const previousChrome = globalThis.chrome;

  let onMessage;
  let onDisconnect;

  const sent = [];
  let disconnected = false;

  globalThis.chrome = {
    runtime: {
      connect(options) {
        assert.equal(options.name, "cloud-transcription");

        return {
          postMessage(message) {
            sent.push(message);

            if (message.type === "start" && response) {
              queueMicrotask(() => onMessage(response));
            }
          },

          disconnect() {
            disconnected = true;
            onDisconnect?.();
          },

          onMessage: {
            addListener(fn) {
              onMessage = fn;
            },
          },

          onDisconnect: {
            addListener(fn) {
              onDisconnect = fn;
            },
          },
        };
      },
    },
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  const file = new File(["test audio"], "audio.wav", {
    type: "audio/wav",
  });

  return {
    file,
    sent,
    isDisconnected: () => disconnected,
    disconnect: () => onDisconnect(),
  };
}

test("client transfers audio without credentials", async (t) => {
  const mock = setup(t, {
    type: "done",
    result: {
      source: "cloud-transcription:openai",
      transcript: "Test transcript",
      segments: [],
    },
  });

  const result = await requestCloudTranscription({
    provider: "openai",
    file: mock.file,
  });

  assert.equal(result.transcript, "Test transcript");
  assert.equal(mock.sent.length, 1);

  assert.deepEqual(Object.keys(mock.sent[0].payload).sort(), [
    "audio",
    "provider",
  ]);

  assert.equal(mock.isDisconnected(), true);
});

test("client rejects invalid provider responses", async (t) => {
  const mock = setup(t, {
    type: "done",
    result: {
      source: "cloud-transcription:groq",
      transcript: "Unexpected transcript",
    },
  });

  await assert.rejects(() =>
    requestCloudTranscription({
      provider: "openai",
      file: mock.file,
    }),
  );

  assert.equal(mock.isDisconnected(), true);
});

test("client handles worker errors", async (t) => {
  const mock = setup(t, {
    type: "error",
  });

  await assert.rejects(
    () =>
      requestCloudTranscription({
        provider: "openai",
        file: mock.file,
      }),
    /Cloud transcription failed/,
  );
});

test("client forwards safe worker error details", async (t) => {
  const mock = setup(t, {
    type: "error",
    error: "OpenAI rejected the API key. Check the key in Settings.",
  });

  await assert.rejects(
    () =>
      requestCloudTranscription({
        provider: "openai",
        file: mock.file,
      }),
    (error) => {
      assert.equal(error.isUserFacing, true);
      assert.match(error.message, /rejected the API key/);
      return true;
    },
  );
});

test("client handles worker cancellation", async (t) => {
  const mock = setup(t, {
    type: "cancelled",
  });

  await assert.rejects(
    () =>
      requestCloudTranscription({
        provider: "openai",
        file: mock.file,
      }),
    { name: "AbortError" },
  );
});

test("already cancelled requests never transfer audio", async (t) => {
  const mock = setup(t);

  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      requestCloudTranscription({
        provider: "openai",
        file: mock.file,
        signal: controller.signal,
      }),
    { name: "AbortError" },
  );

  assert.equal(mock.sent.length, 0);
});

test("unsupported providers never transfer audio", async (t) => {
  const mock = setup(t);

  await assert.rejects(() =>
    requestCloudTranscription({
      provider: "unknown",
      file: mock.file,
    }),
  );

  assert.equal(mock.sent.length, 0);
});
