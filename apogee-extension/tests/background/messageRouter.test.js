import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

// Drives the worker's message router the way the panel and content scripts do
// (#1039), with an offscreen document that answers from `offscreenReplies`.

const { chrome, getMessageListeners } = createExtensionApiMock();
chrome.alarms = { create() {}, clear: async () => {} };
chrome.offscreen = { createDocument: async () => {} };
chrome.runtime.getContexts = async () => [
  { contextType: "OFFSCREEN_DOCUMENT" },
];

const offscreenCalls = [];
let offscreenReplies = {};
const broadcasts = [];
chrome.runtime.sendMessage = async (message) => {
  if (message.target !== "offscreen") {
    broadcasts.push(message);
    return undefined;
  }
  offscreenCalls.push(message);
  const reply = offscreenReplies[message.action];
  return typeof reply === "function" ? reply(message) : reply;
};
globalThis.chrome = chrome;

await import("../../background/service-worker.js");
const { activeStreams, expireStreamForCleanup } =
  await import("../../background/streams.js");
const { saveViewState } = await import("../../lib/storage/viewState.js");

const router = getMessageListeners()[0];
const panel = {
  id: chrome.runtime.id,
  url: chrome.runtime.getURL("ui/app.html"),
};
const page = {
  id: chrome.runtime.id,
  url: "https://example.com/article",
  tab: { id: 7, url: "https://example.com/article" },
};

const send = (message, sender = panel) =>
  new Promise((resolve) => {
    const keptOpen = router(
      { target: "service-worker", ...message },
      sender,
      resolve,
    );
    assert.equal(keptOpen, true, "the router must keep the reply channel open");
  });
const dispatch = (action, payload, sender) => send({ action, payload }, sender);

const saveSettings = (settings) => chrome.storage.local.set({ settings });

async function waitFor(check, label) {
  const deadline = Date.now() + 3000;
  while (!check()) {
    if (Date.now() >= deadline) assert.fail(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

// Replace fetch for one test and record the requested URLs.
function mockFetch(t, respond) {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    urls.push(String(url));
    return respond(String(url), options);
  });
  return urls;
}

test.beforeEach(async () => {
  for (const id of activeStreams.keys()) expireStreamForCleanup(id);
  offscreenCalls.length = 0;
  offscreenReplies = {};
  broadcasts.length = 0;
  await chrome.storage.local.clear();
});

test("the router ignores other targets and reports unknown actions", async () => {
  assert.equal(
    router({ target: "offscreen", action: "status" }, panel, assert.fail),
    false,
  );
  assert.deepEqual(await dispatch("no-such-action"), {
    error: "Unknown action: no-such-action",
  });
});

test("panel and permission checks answer by message type", async (t) => {
  assert.deepEqual(await send({ type: "check-side-panel-open", tabId: 999 }), {
    isOpen: false,
  });

  const asked = [];
  t.mock.method(chrome.permissions, "contains", async ({ origins }) => {
    asked.push(origins);
    return false;
  });
  assert.deepEqual(
    await send({
      type: "check-host-permissions",
      origins: ["https://example.com/*"],
    }),
    { hasPermissions: false },
  );
  assert.deepEqual(asked, [["https://example.com/*"]]);
});

test("model progress is rebroadcast without the routing target", () => {
  const progress = { progress: 0.5 };
  assert.equal(
    router(
      {
        target: "service-worker",
        type: "model-progress",
        progress,
        modelId: "m",
      },
      panel,
      assert.fail,
    ),
    false,
  );
  assert.deepEqual(broadcasts, [
    { type: "model-progress", progress, modelId: "m" },
  ]);
});

test("offscreen logs are redacted, capped at 50 lines, and clearable", async () => {
  await dispatch("clear-offscreen-logs");
  const log = (message, level) =>
    router(
      { target: "service-worker", type: "offscreen-log", message, level },
      panel,
      assert.fail,
    );

  log("request failed: Bearer abc.def", "warn");
  const [line] = (await dispatch("get-offscreen-logs")).logs;
  assert.match(line, /\[WARN\] request failed: Bearer \[redacted-token\]$/);
  assert.equal(broadcasts.at(-1).log, line);

  for (let i = 0; i < 50; i++) log(`line ${i}`);
  const { logs } = await dispatch("get-offscreen-logs");
  assert.equal(logs.length, 50);
  assert.match(logs[0], /\[LOG\] line 0$/);
  assert.match(logs.at(-1), /line 49$/);

  assert.deepEqual(await dispatch("clear-offscreen-logs"), { success: true });
  assert.deepEqual(await dispatch("get-offscreen-logs"), { logs: [] });
});

test("ollama-status probes loopback hosts and refuses any other host", async (t) => {
  const urls = mockFetch(t, () =>
    Response.json({ models: [{ model: "llama3" }, { name: "qwen" }, {}] }),
  );
  assert.deepEqual(
    await dispatch("ollama-status", { host: "http://127.0.0.1:11434" }),
    { connected: true, models: ["llama3", "qwen"] },
  );
  assert.deepEqual(urls, ["http://127.0.0.1:11434/api/tags"]);

  assert.deepEqual(
    await dispatch("ollama-status", { host: "http://evil.example:11434" }),
    { connected: false, models: [] },
  );
  assert.equal(urls.length, 1, "a rejected host must not be contacted");
});

test("llamacpp-status uses the saved host and key, never the caller's", async (t) => {
  await saveSettings({
    provider: "llamacpp",
    llamaHost: "http://localhost:8080",
    llamaApiKey: "local-key",
  });
  const auth = [];
  const urls = mockFetch(t, (url, options) => {
    auth.push(new Headers(options.headers).get("authorization"));
    if (url.endsWith("/props"))
      return Response.json({ default_generation_settings: { n_ctx: 4096 } });
    if (url.endsWith("/v1/models"))
      return Response.json({ data: [{ id: "gemma" }] });
    return Response.json({ status: "ok" });
  });

  const status = await dispatch("llamacpp-status", {
    host: "http://evil.example",
  });
  assert.equal(status.connected, true);
  assert.deepEqual(status.models, ["gemma"]);
  assert.equal(status.contextTokens, 4096);
  assert.ok(urls.every((url) => url.startsWith("http://localhost:8080/")));
  assert.ok(auth.every((value) => value === "Bearer local-key"));

  // An unsafe saved host falls back to the default loopback address.
  urls.length = 0;
  await saveSettings({
    provider: "llamacpp",
    llamaHost: "http://evil.example:8080",
  });
  await dispatch("llamacpp-status");
  assert.ok(urls.length > 0);
  assert.ok(urls.every((url) => url.startsWith("http://127.0.0.1:8080/")));
});

test("a llama.cpp stream can be cancelled, which aborts its request", async (t) => {
  await saveSettings({
    provider: "llamacpp",
    llamaHost: "http://127.0.0.1:8080",
  });
  let signal;
  mockFetch(t, (url, options) => {
    if (!url.endsWith("/v1/chat/completions")) return Response.json({});
    signal = options.signal;
    return new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    );
  });

  const { streamId, error } = await dispatch("llamacpp-stream", {
    action: "ask",
    title: "Page",
    url: page.url,
    content: "Short article.",
    question: "What is it?",
    model: "gemma",
  });
  assert.match(String(streamId), /^llamacpp-/, error);
  const stream = activeStreams.get(streamId);
  await waitFor(() => signal, "the generation request");

  assert.deepEqual(await dispatch("cancel-stream", { streamId }), { ok: true });
  assert.equal(stream.cancelled, true);
  assert.equal(stream.done, true);
  assert.equal(signal.aborted, true);
  assert.deepEqual(await dispatch("cancel-stream", { streamId: "gone-1" }), {
    ok: true,
  });
});

test("cancelling an offscreen stream is forwarded to the document", async () => {
  await dispatch("cancel-stream", { streamId: "webllm-1" });
  assert.deepEqual(offscreenCalls, [
    {
      target: "offscreen",
      action: "cancel-stream",
      payload: { streamId: "webllm-1" },
    },
  ]);
});

for (const { action, kind, provider } of [
  { action: "ask", kind: "webllm" },
  {
    action: "transformers-stream",
    kind: "transformers",
    provider: "transformers",
  },
]) {
  test(`${action} hands the job to the offscreen document`, async () => {
    await saveSettings({ customInstructions: "Be brief" });
    const payload = {
      action: "ask",
      title: "Page",
      url: page.url,
      content: "Short article.",
      question: "What is it?",
    };
    offscreenReplies.ask = { ok: true };
    const { streamId, error } = await dispatch(action, payload);
    assert.match(String(streamId), new RegExp(`^${kind}-`), error);
    const job = offscreenCalls.find((call) => call.action === "ask");
    assert.equal(job.streamId, streamId);
    assert.equal(job.payload.question, payload.question);
    assert.equal(job.payload.customInstructions, "Be brief");
    assert.equal(job.payload.provider, provider);

    offscreenReplies.ask = { error: "Engine failed to load" };
    assert.deepEqual(await dispatch(action, payload), {
      error: "Engine failed to load",
    });
  });
}

test("engine status, passage, and context requests relay the offscreen reply", async () => {
  offscreenReplies = {
    status: { ready: true },
    "transformers-status": { ready: true, currentModel: "m" },
    "find-passage": { passage: { chunk: "hit", score: 1 } },
    "retrieve-context": { content: "relevant" },
  };
  for (const [action, reply] of Object.entries(offscreenReplies)) {
    const payload = { content: "text", query: "q", question: "q" };
    assert.deepEqual(await dispatch(action, payload), reply, action);
  }
  const passage = offscreenCalls.find((call) => call.action === "find-passage");
  assert.equal(passage.payload.query, "q");
});

test("check-webgpu retries a silent document, then reports it unsupported", async (t) => {
  offscreenReplies["check-webgpu"] = { supported: true };
  assert.deepEqual(await dispatch("check-webgpu"), { supported: true });

  offscreenCalls.length = 0;
  offscreenReplies["check-webgpu"] = () => {
    throw new Error("Receiving end does not exist.");
  };
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let reply;
  const pending = dispatch("check-webgpu").then((value) => (reply = value));
  for (let i = 0; i < 100 && !reply; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    t.mock.timers.tick(200);
  }
  await pending;
  assert.deepEqual(reply, {
    supported: false,
    reason: "offscreen document did not respond",
  });
  assert.equal(offscreenCalls.length, 5);
});

test("extract-pdf validates its input and surfaces extraction errors", async () => {
  for (const payload of [undefined, { pdfBase64: 42 }]) {
    assert.deepEqual(await dispatch("extract-pdf", payload), {
      error: "PDF input missing or exceeds maximum allowed size.",
      userFacing: true,
    });
  }
  assert.equal(offscreenCalls.length, 0);

  offscreenReplies["extract-pdf-ocr"] = { text: "Page one" };
  assert.deepEqual(await dispatch("extract-pdf", { pdfBase64: "JVBERi0=" }), {
    text: "Page one",
  });

  offscreenReplies["extract-pdf-ocr"] = { error: "Encrypted PDF" };
  assert.deepEqual(await dispatch("extract-pdf", { pdfBase64: "JVBERi0=" }), {
    error: "Encrypted PDF",
    userFacing: true,
  });
});

test("a content script can look up SponsorBlock segments for a valid video", async (t) => {
  const videoId = "dQw4w9WgXcQ";
  const segments = [{ segment: [1, 5], category: "sponsor" }];
  const urls = mockFetch(t, () =>
    Response.json([
      { videoID: "other", segments: [] },
      { videoID: videoId, segments },
    ]),
  );
  const lookup = (payload) => dispatch("sponsorblock-segments", payload, page);

  for (const payload of [undefined, { videoId: "../etc" }]) {
    assert.deepEqual(await lookup(payload), {
      segments: [],
      status: "invalid",
    });
  }
  await saveSettings({ useSponsorBlock: false });
  assert.equal((await lookup({ videoId })).status, "off");
  assert.equal(urls.length, 0, "no lookup may leave the browser");

  await saveSettings({ useSponsorBlock: true });
  const found = await lookup({ videoId });
  assert.equal(found.status, "ok");
  assert.equal(found.segments.length, 1);
  assert.match(urls[0], /\/api\/skipSegments\/[0-9a-f]{4}\?/);
  assert.ok(!urls[0].includes(videoId), "only a hash prefix may be sent");
});

test("bilibili-subtitles rejects a request with no video", async (t) => {
  const urls = mockFetch(t, () => Response.json({}));
  const reply = await dispatch("bilibili-subtitles", undefined, page);
  assert.deepEqual(reply.segments, []);
  assert.equal(reply.status, "invalid");
  assert.equal(urls.length, 0);
});

test("feed-resolve needs a feed URL and access to its site", async (t) => {
  const urls = mockFetch(t, () => new Response("", { status: 404 }));
  const resolveFeed = (payload) => dispatch("feed-resolve", payload, page);

  assert.deepEqual(await resolveFeed({ feedUrl: 5 }), { status: "invalid" });
  assert.deepEqual(await resolveFeed({ feedUrl: "file:///etc/passwd" }), {
    status: "unavailable",
  });
  const contains = t.mock.method(
    chrome.permissions,
    "contains",
    async () => false,
  );
  const feedUrl = "https://feeds.example.com/show.xml";
  assert.deepEqual(await resolveFeed({ feedUrl }), { status: "unavailable" });
  assert.equal(urls.length, 0, "no fetch without site access");

  contains.mock.restore();
  assert.deepEqual(await resolveFeed({ feedUrl }), { status: "unavailable" });
  assert.deepEqual(urls, [feedUrl]);
});

test("local suggestions refuse every sign of a remote provider", async () => {
  const refused = { started: false, unsupported: true };
  await saveSettings({ provider: "local" });
  for (const payload of [
    { providerType: "openrouter" },
    { promptsCacheKey: "prompts:abc:popencode:x" },
  ]) {
    assert.deepEqual(await dispatch("suggest-questions-bg", payload), refused);
  }
  await saveSettings({ provider: "openrouter" });
  assert.deepEqual(await dispatch("suggest-questions-bg", {}), refused);
});

test("remote settings cannot enable generation without Firefox data consent", async (t) => {
  const target = process.env.TARGET_BROWSER;
  process.env.TARGET_BROWSER = "firefox";
  t.after(() => {
    if (target === undefined) delete process.env.TARGET_BROWSER;
    else process.env.TARGET_BROWSER = target;
  });
  t.mock.method(chrome.permissions, "contains", async () => false);
  const reply = await dispatch("remote-settings-save", {
    provider: "openrouter",
    generationConsent: true,
  });
  assert.equal(reply.userFacing, true);
  assert.match(reply.error, /content transmission permissions/);
});

test("arm-remote-selection grants nothing to a local provider", async () => {
  await saveSettings({ provider: "local" });
  assert.deepEqual(await dispatch("arm-remote-selection", { tabId: 7 }), {
    grant: null,
  });
});

// --- remote-suggest-questions ---

const REMOTE_MODEL = "test/free";
const SUMMARY = "A summary of two tabs.";

async function useRemoteProvider(overrides = {}) {
  await saveSettings({
    provider: "openrouter",
    autoEngine: false,
    openrouterConsent: true,
    openrouterGenerationConsent: true,
    openrouterSuggestionsConsent: true,
    openrouterGenerationRevision: 0,
    openrouterApiKey: "router-secret",
    openrouterModel: REMOTE_MODEL,
    summaryLanguage: "en",
    translationEngine: "off",
    ...overrides,
  });
  await chrome.storage.local.set({
    "remoteCatalog:openrouter": {
      models: [{ id: REMOTE_MODEL, label: "Test", contextTokens: 8192 }],
      refreshedAt: Date.now(),
      failed: false,
    },
  });
}

test("remote suggestions reject unknown fields and missing consent", async (t) => {
  const urls = mockFetch(t, () => Response.json({}));
  await useRemoteProvider();
  for (const payload of [undefined, { summary: SUMMARY, host: "evil" }]) {
    assert.deepEqual(await dispatch("remote-suggest-questions", payload), {
      error: "Invalid suggestion request.",
      userFacing: true,
    });
  }

  await useRemoteProvider({ openrouterSuggestionsConsent: false });
  const reply = await dispatch("remote-suggest-questions", {
    summary: SUMMARY,
    title: "Page",
    url: page.url,
    pageType: "article",
  });
  assert.equal(reply.userFacing, true);
  assert.equal(reply.started, undefined);
  assert.equal(urls.length, 0);
});

test("remote suggestions for a page use a key built by the worker", async (t) => {
  await useRemoteProvider();
  const urls = mockFetch(t, () => new Response("", { status: 500 }));
  const reply = await dispatch("remote-suggest-questions", {
    summary: SUMMARY,
    title: "Page",
    url: page.url,
    pageType: "article",
  });
  assert.equal(reply.started, true, reply.error);
  assert.match(reply.promptsCacheKey, /:popenrouter(?=:|$)/);
  await waitFor(() => urls.length > 0, "the suggestion request");
  assert.ok(urls.every((url) => url.startsWith("https://openrouter.ai/")));
});

test("remote multi-tab suggestions must match the restored summary", async (t) => {
  await useRemoteProvider();
  const urls = mockFetch(t, () => new Response("", { status: 500 }));
  const tabId = 7;
  const state = {
    view: "summaryView",
    pageType: "multi-tab",
    summaryText: SUMMARY,
    providerType: "openrouter",
    model: REMOTE_MODEL,
    promptsCacheKey: "prompts:multi:popenrouter",
    sourceUrls: ["https://example.com/a", "https://example.com/b"],
  };
  const suggest = (summary) =>
    dispatch("remote-suggest-questions", {
      summary,
      title: "Two tabs",
      pageType: "multi-tab",
      tabId,
    });
  const stale = {
    error:
      "Restore this selected-tab summary before generating follow-up questions.",
    userFacing: true,
  };

  assert.deepEqual(await suggest(SUMMARY), stale, "no saved state");
  await saveViewState(tabId, state);
  assert.deepEqual(await suggest("A different summary."), stale);
  await saveViewState(tabId, { ...state, model: "other/model" });
  assert.deepEqual(await suggest(SUMMARY), stale, "another model");
  await saveViewState(tabId, { ...state, sourceUrls: [] });
  assert.deepEqual(await suggest(SUMMARY), stale, "no sources");
  assert.equal(urls.length, 0, "a stale request must not reach the provider");

  await saveViewState(tabId, state);
  assert.deepEqual(await suggest(SUMMARY), {
    started: true,
    promptsCacheKey: state.promptsCacheKey,
  });
  await waitFor(() => urls.length > 0, "the suggestion request");
});
