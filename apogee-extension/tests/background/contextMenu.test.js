import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

const createdMenus = [];
const { chrome } = createExtensionApiMock({ settings: { saveHistory: true } });
chrome.contextMenus = {
  removeAll: (cb) => {
    createdMenus.length = 0;
    cb?.();
  },
  create: (item) => createdMenus.push(item),
  onClicked: { addListener: () => {} },
};
globalThis.chrome = chrome;

const {
  setupContextMenus,
  handleContextMenuClick,
  SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
} = await import("../../background/service-worker.js");

test("setupContextMenus registers link, image, audio, and video summarize contexts (#907)", () => {
  setupContextMenus();
  const linkItem = createdMenus.find(
    (m) => m.id === SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
  );
  assert.ok(linkItem, "link/media context menu item registered");
  assert.deepEqual(linkItem.contexts, ["link", "image", "audio", "video"]);
});

test("handleContextMenuClick summarizes right-clicked link and rejects non-HTTP(S) URLs (#907)", async () => {
  const calls = [];
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    },
    { id: 1 },
    {
      requestPermFn: async () => true,
      openTabFn: async ({ url }) => ({ id: 42, url }),
      runSummarizeFn: async (tab, opts) => {
        calls.push({ tab, opts });
      },
    },
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].tab.url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(calls[0].opts.notifyOnFinish, true);

  const failures = [];
  await handleContextMenuClick(
    {
      menuItemId: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      linkUrl: "javascript:alert(1)",
    },
    { id: 1 },
    {
      notifyFailedFn: (err) => failures.push(err),
    },
  );
  assert.equal(failures.length, 1);
  assert.match(failures[0].message, /HTTP\(S\)/);
});
