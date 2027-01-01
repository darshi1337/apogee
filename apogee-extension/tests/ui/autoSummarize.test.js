import test from "node:test";
import assert from "node:assert/strict";
import { canAutoSummarize } from "../../ui/autoSummarize.js";

const on = { autoSummarize: true, provider: "webllm", privateHosts: "" };

function grant(allowed) {
  globalThis.chrome = {
    permissions: { contains: (_, done) => done(allowed) },
  };
}

test("runs only when enabled and the site is readable", async () => {
  grant(true);
  assert.equal(await canAutoSummarize("https://example.com/a", on), true);
  assert.equal(
    await canAutoSummarize("https://example.com/a", {
      ...on,
      autoSummarize: false,
    }),
    false,
  );
  grant(false);
  assert.equal(await canAutoSummarize("https://example.com/a", on), false);
});

test("never runs for remote providers, private hosts or browser pages", async () => {
  grant(true);
  assert.equal(
    await canAutoSummarize("https://example.com/a", {
      ...on,
      provider: "openrouter",
    }),
    false,
  );
  assert.equal(
    await canAutoSummarize("https://example.com/a", {
      ...on,
      privateHosts: "example.com",
    }),
    false,
  );
  assert.equal(await canAutoSummarize("chrome://extensions", on), false);
});
