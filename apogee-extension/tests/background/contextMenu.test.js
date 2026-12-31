import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

const createdMenus = [];
const contextMenuListeners = [];
const { chrome } = createExtensionApiMock({ settings: { saveHistory: true } });
chrome.contextMenus = {
  removeAll: (cb) => {
    createdMenus.length = 0;
    cb?.();
  },
  create: (item) => createdMenus.push(item),
  onClicked: {
    addListener: (listener) => contextMenuListeners.push(listener),
  },
};
globalThis.chrome = chrome;

const {
  setupContextMenus,
  handleContextMenuClick,
  SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
} = await import("../../background/service-worker.js");

test("setupContextMenus registers the link/media summarize item (#907)", () => {
  setupContextMenus();
  const item = createdMenus.find(
    (m) => m.id === SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
  );
  assert.ok(item, "link/media context menu item registered");
  assert.deepEqual(item.contexts, ["link", "image", "audio", "video"]);
});

test("the context menu listener returns the click handler promise (#907)", async () => {
  const listener = contextMenuListeners.at(-1);
  assert.ok(listener, "context menu click listener registered");
  const result = listener({ menuItemId: "unrelated-item" }, { id: 1 });
  assert.equal(
    typeof result?.then,
    "function",
    "listener must return the handler Promise so tests can await it",
  );
  await result;
});

test("link click requests merged origins, waits for load, summarizes, and closes the tab (#907)", async () => {
  const events = [];
  const requestedOrigins = [];
  const createdTab = { id: 42, url: "", status: "loading" };
  const targetUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  const readyTab = { id: 42, url: targetUrl, status: "complete" };

  await handleContextMenuClick(
    { menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID, linkUrl: targetUrl },
    { id: 1 },
    {
      requestPermFn: async (origins) => {
        requestedOrigins.push(origins);
        events.push("perm");
        return true;
      },
      openTabFn: async () => {
        events.push("open");
        return createdTab;
      },
      waitForTabFn: async (tab) => {
        events.push("wait");
        assert.equal(tab, createdTab);
        return readyTab;
      },
      runSummarizeFn: async (tab, opts) => {
        events.push("summarize");
        assert.equal(tab.url, targetUrl);
        assert.equal(opts.notifyOnFinish, true);
      },
      closeTabFn: async (tabId) => {
        events.push(`close:${tabId}`);
      },
      notifyFailedFn: (err) => {
        throw err;
      },
    },
  );

  assert.deepEqual(events, ["perm", "open", "wait", "summarize", "close:42"]);
  assert.deepEqual(requestedOrigins, [
    [
      "*://www.youtube.com/*",
      "*://*.youtube.com/*",
      "*://*.googlevideo.com/*",
      "https://sponsor.ajay.app/*",
    ],
  ]);
});

test("non-HTTP(S) link URLs are rejected without opening a tab (#907)", async () => {
  const failures = [];
  let opened = false;
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "javascript:alert(1)",
    },
    { id: 1 },
    {
      openTabFn: async () => {
        opened = true;
      },
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.equal(opened, false);
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /HTTP\(S\)/);
});

test("permission denial stops before opening a tab (#907)", async () => {
  const failures = [];
  let opened = false;
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "https://example.com/article",
    },
    { id: 1 },
    {
      requestPermFn: async () => false,
      openTabFn: async () => {
        opened = true;
      },
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.equal(opened, false);
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /permission/i);
});

test("image/audio/video clicks give panel guidance without opening a tab (#907)", async () => {
  const failures = [];
  let opened = false;
  let summarized = false;
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      srcUrl: "https://example.com/clip.mp4",
    },
    { id: 1 },
    {
      openTabFn: async () => {
        opened = true;
      },
      runSummarizeFn: async () => {
        summarized = true;
      },
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.equal(opened, false);
  assert.equal(summarized, false);
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /panel/i);
});

test("a falsy openTabFn result fails loudly instead of reusing the source tab (#907)", async () => {
  const failures = [];
  let summarized = false;
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "https://example.com/article",
    },
    { id: 1 },
    {
      requestPermFn: async () => true,
      openTabFn: async () => null,
      runSummarizeFn: async () => {
        summarized = true;
      },
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.equal(summarized, false);
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /Could not open a tab/);
});

test("the created tab is closed even when summarizing fails (#907)", async () => {
  const closed = [];
  const failures = [];
  const failure = new Error("boom");
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "https://example.com/article",
    },
    { id: 1 },
    {
      requestPermFn: async () => true,
      openTabFn: async () => ({
        id: 42,
        url: "https://example.com/article",
        status: "complete",
      }),
      waitForTabFn: async (tab) => tab,
      runSummarizeFn: async () => {
        throw failure;
      },
      closeTabFn: async (tabId) => {
        closed.push(tabId);
      },
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.deepEqual(closed, [42]);
  assert.deepEqual(failures, [failure]);
});
