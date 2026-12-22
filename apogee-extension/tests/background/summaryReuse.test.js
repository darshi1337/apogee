import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

const { chrome, getMessageListeners, getStorageData } =
  createExtensionApiMock();
chrome.alarms = { create() {}, clear: async () => {} };
globalThis.chrome = chrome;
await import("../../background/service-worker.js");
const { activeStreams } = await import("../../background/streams.js");

const router = getMessageListeners()[0];
const sender = {
  id: chrome.runtime.id,
  url: chrome.runtime.getURL("ui/app.html"),
};
let generations = 0;
globalThis.fetch = async (url) => {
  if (!String(url).endsWith("/api/chat")) return Response.json({});
  generations += 1;
  return new Response(
    `${JSON.stringify({ message: { content: `Answer ${generations}` }, done: true })}\n`,
  );
};

async function waitFor(check, label) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() >= deadline) assert.fail(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

const isSaved = (text) =>
  (getStorageData().cacheOrder || []).some(
    (e) => getStorageData()[e.s] === text,
  );

async function summarize(url) {
  const { streamId, error } = await new Promise((resolve) =>
    router(
      {
        target: "service-worker",
        action: "ollama-stream",
        payload: {
          action: "summarize",
          title: "Page",
          url,
          content: "The same article body on every address.",
          mode: "bullets",
          type: "article",
          model: "llama3",
          finalize: { jobId: crypto.randomUUID(), pageType: "article" },
        },
      },
      sender,
      resolve,
    ),
  );
  assert.ok(streamId, error);
  const stream = activeStreams.get(streamId);
  await waitFor(() => stream.done, "stream end");
  assert.equal(stream.error, null);
  return { streamId, text: stream.text };
}

test("a local job reuses identical content across URLs but not on sensitive pages (#862)", async () => {
  await chrome.storage.local.set({
    settings: { provider: "local", saveHistory: true },
  });
  const first = await summarize("https://example.com/a");
  assert.match(first.streamId, /^ollama-/);
  await waitFor(() => isSaved(first.text), "first save");

  const second = await summarize("https://example.org/b");
  assert.match(second.streamId, /^cached-/);
  assert.equal(second.text, first.text);
  await waitFor(() => getStorageData().cacheOrder.length === 2, "second save");

  const sensitive = await summarize("https://mail.google.com/mail/u/0/");
  assert.match(sensitive.streamId, /^ollama-/);
  assert.equal(getStorageData().cacheOrder.length, 2);

  await chrome.storage.local.set({
    settings: { provider: "local", saveHistory: false },
  });
  const unsaved = await summarize("https://example.net/c");
  assert.match(unsaved.streamId, /^ollama-/);
});
