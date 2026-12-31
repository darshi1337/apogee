import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../../lib/constants.js";
import {
  prepareOptInLocalRendering,
  waitForRenderedDom,
} from "../../lib/extract/pageExtraction.js";

test("opt-in local JS rendering defaults to false (#909)", () => {
  assert.equal(DEFAULT_SETTINGS.allowLocalJsRendering, false);
});

test("prepareOptInLocalRendering skips waiting when disabled and falls back cleanly on error (#909)", async () => {
  let waitCalls = 0;
  const skipped = await prepareOptInLocalRendering(
    { id: 12 },
    {
      allowLocalJsRendering: false,
      waitFn: async () => {
        waitCalls++;
        return true;
      },
    },
  );
  assert.equal(skipped, false);
  assert.equal(waitCalls, 0);

  const ran = await prepareOptInLocalRendering(
    { id: 12 },
    {
      allowLocalJsRendering: true,
      waitFn: async (tabId) => {
        waitCalls++;
        assert.equal(tabId, 12);
        return true;
      },
    },
  );
  assert.equal(ran, true);
  assert.equal(waitCalls, 1);

  const fallback = await prepareOptInLocalRendering(
    { id: 12 },
    {
      allowLocalJsRendering: true,
      waitFn: async () => {
        throw new Error("tab navigated");
      },
    },
  );
  assert.equal(fallback, false);
});

test("waitForRenderedDom returns false without scripting or a tab id (#909)", async () => {
  const originalChrome = globalThis.chrome;
  try {
    globalThis.chrome = {};
    assert.equal(await waitForRenderedDom(1), false);
    globalThis.chrome = { scripting: { executeScript: async () => {} } };
    assert.equal(await waitForRenderedDom(null), false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("waitForRenderedDom disconnects the observer on settle and on timeout (#909)", async () => {
  const originalChrome = globalThis.chrome;
  const originalDocument = globalThis.document;
  const originalObserver = globalThis.MutationObserver;
  const events = [];
  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
    }
    observe() {
      events.push("observe");
    }
    disconnect() {
      events.push("disconnect");
    }
  }
  globalThis.MutationObserver = FakeMutationObserver;
  globalThis.document = { body: {} };
  globalThis.chrome = {
    scripting: {
      executeScript: async ({ func, args }) => func(...args),
    },
  };
  try {
    // Settles quickly: the settle timer fires finish().
    assert.equal(await waitForRenderedDom(7, 10, 1000), true);
    // Times out first: the deadline must also go through finish(), which
    // disconnects the observer and clears the settle timer.
    assert.equal(await waitForRenderedDom(7, 1000, 20), true);
    assert.deepEqual(events, [
      "observe",
      "disconnect",
      "observe",
      "disconnect",
    ]);
  } finally {
    globalThis.chrome = originalChrome;
    globalThis.document = originalDocument;
    globalThis.MutationObserver = originalObserver;
  }
});
