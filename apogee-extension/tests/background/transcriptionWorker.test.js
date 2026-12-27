import test from "node:test";
import assert from "node:assert/strict";

import { runCloudTranscription } from "../../background/transcriptionWorker.js";

import { encodeTranscriptionFile } from "../../lib/extract/transcriptionTransfer.js";

async function setup(
  t,
  { consent = true, permission = true, key = "test-key", status = 200 } = {},
) {
  const previousChrome = globalThis.chrome;

  const data = {
    "transcriptionConsent:openai": consent,
    "transcriptionApiKey:openai": key,
  };

  globalThis.chrome = {
    storage: {
      local: {
        get: async (name) => ({
          [name]: data[name],
        }),
      },
    },
    permissions: {
      contains: async () => permission,
    },
  };

  t.after(() => {
    globalThis.chrome = previousChrome;
  });

  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(JSON.stringify({ text: "Test transcript" }), {
        status,
        headers: {
          "Content-Type": "application/json",
        },
      }),
  );

  const audio = await encodeTranscriptionFile(
    new File(["test audio"], "audio.wav", {
      type: "audio/wav",
    }),
  );

  return {
    payload: { provider: "openai", audio },
    fetchMock,
  };
}

test("worker rejects uploads without consent", async (t) => {
  const { payload, fetchMock } = await setup(t, {
    consent: false,
  });

  await assert.rejects(() => runCloudTranscription(payload));

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("worker rejects uploads without permission", async (t) => {
  const { payload, fetchMock } = await setup(t, {
    permission: false,
  });

  await assert.rejects(() => runCloudTranscription(payload));

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("worker rejects missing credentials", async (t) => {
  const { payload, fetchMock } = await setup(t, {
    key: "",
  });

  await assert.rejects(() => runCloudTranscription(payload));

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("worker rejects caller-supplied credentials", async (t) => {
  const { payload, fetchMock } = await setup(t);

  await assert.rejects(() =>
    runCloudTranscription({
      ...payload,
      apiKey: "untrusted-key",
    }),
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("worker rejects unsupported providers", async (t) => {
  const { payload, fetchMock } = await setup(t);

  await assert.rejects(() =>
    runCloudTranscription({
      ...payload,
      provider: "unknown",
    }),
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

test("worker uses stored credentials internally", async (t) => {
  const { payload, fetchMock } = await setup(t);

  const result = await runCloudTranscription(payload);

  assert.equal(result.transcript, "Test transcript");
  assert.equal(fetchMock.mock.callCount(), 1);

  const [url, options] = fetchMock.mock.calls[0].arguments;

  assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");

  assert.equal(options.headers.Authorization, "Bearer test-key");

  assert.equal(Object.hasOwn(result, "apiKey"), false);
});

test("worker rejects cancelled requests", async (t) => {
  const { payload, fetchMock } = await setup(t);

  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      runCloudTranscription(payload, {
        signal: controller.signal,
      }),
    { name: "AbortError" },
  );

  assert.equal(fetchMock.mock.callCount(), 0);
});

const { attachTranscriptionPort } =
  await import("../../background/transcriptionWorker.js");

function createTestPort() {
  let onMessage;
  let onDisconnect;

  const messages = [];

  const port = {
    postMessage(message) {
      messages.push(message);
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

  attachTranscriptionPort(port);

  return {
    messages,
    send: (message) => onMessage(message),
    disconnect: () => onDisconnect(),
  };
}

test("port returns a successful transcription", async (t) => {
  const { payload, fetchMock } = await setup(t);
  const port = createTestPort();

  await port.send({
    type: "start",
    payload,
  });

  assert.equal(port.messages[0].type, "done");
  assert.equal(port.messages[0].result.transcript, "Test transcript");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("port rejects invalid messages", async (t) => {
  const { fetchMock } = await setup(t);
  const port = createTestPort();

  await port.send({ type: "unknown" });

  assert.equal(port.messages[0].type, "error");
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("port cannot start transcription twice", async (t) => {
  const { payload, fetchMock } = await setup(t);
  const port = createTestPort();

  await port.send({ type: "start", payload });
  await port.send({ type: "start", payload });

  assert.equal(fetchMock.mock.callCount(), 1);
});

test("cancelled port cannot upload audio", async (t) => {
  const { payload, fetchMock } = await setup(t);
  const port = createTestPort();

  await port.send({ type: "cancel" });
  await port.send({ type: "start", payload });

  assert.equal(port.messages[0].type, "cancelled");
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("disconnected port cannot upload audio", async (t) => {
  const { payload, fetchMock } = await setup(t);
  const port = createTestPort();

  port.disconnect();

  await port.send({ type: "start", payload });

  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(port.messages.length, 0);
});

test("port denies transcription without consent", async (t) => {
  const { payload, fetchMock } = await setup(t, {
    consent: false,
  });

  const port = createTestPort();

  await port.send({ type: "start", payload });

  assert.equal(port.messages[0].type, "error");
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("port returns a safe provider error message", async (t) => {
  const { payload, fetchMock } = await setup(t, {
    status: 401,
  });
  const port = createTestPort();

  await port.send({ type: "start", payload });

  assert.equal(port.messages[0].type, "error");
  assert.match(port.messages[0].error, /OpenAI rejected the API key/);
  assert.doesNotMatch(port.messages[0].error, /Test transcript/);
  assert.equal(fetchMock.mock.callCount(), 1);
});
