import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

// The same router without chrome.offscreen, as in Firefox (#1039): the worker
// answers by itself or says what is unsupported. It never waits on a document.

const { chrome, getMessageListeners } = createExtensionApiMock();
chrome.alarms = { create() {}, clear: async () => {} };
chrome.runtime.sendMessage = async (message) => {
  assert.notEqual(message.target, "offscreen", "there is no document to call");
};
globalThis.chrome = chrome;
await import("../../background/service-worker.js");

const router = getMessageListeners()[0];
const sender = {
  id: chrome.runtime.id,
  url: chrome.runtime.getURL("ui/app.html"),
};
const dispatch = (action, payload) =>
  new Promise((resolve) => {
    assert.equal(
      router({ target: "service-worker", action, payload }, sender, resolve),
      true,
    );
  });

test("WebLLM actions explain that the browser lacks the offscreen API", async () => {
  for (const action of ["status", "ask"]) {
    const reply = await dispatch(action, { content: "text", question: "q" });
    assert.match(reply.error, /needs Chrome's offscreen API/, action);
  }
  assert.deepEqual(await dispatch("check-webgpu"), {
    supported: false,
    reason: "offscreen API unavailable (Firefox)",
  });
});

test("transformers-status reads the worker's own engine", async () => {
  const status = await dispatch("transformers-status");
  assert.equal(status.ready, true);
  assert.ok(!status.currentModel && !status.loading);
});

test("passage and context lookups run in the worker", async () => {
  assert.deepEqual(await dispatch("find-passage", { content: "", query: "" }), {
    passage: null,
  });
  assert.deepEqual(await dispatch("find-passage"), { passage: null });
  assert.deepEqual(
    await dispatch("retrieve-context", {
      content: "  A short article.  ",
      question: "What is it?",
    }),
    { content: "A short article." },
  );
});

test("lookup failures in the worker come back as an error reply", async () => {
  const bad = { content: 42, query: "q", question: "q" };
  for (const action of ["find-passage", "retrieve-context"]) {
    const reply = await dispatch(action, bad);
    assert.equal(typeof reply.error, "string", action);
  }
});
