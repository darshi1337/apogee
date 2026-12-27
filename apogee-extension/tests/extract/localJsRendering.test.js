import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../../lib/constants.js";
import { prepareOptInLocalRendering } from "../../lib/extract/pageExtraction.js";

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
