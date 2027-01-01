import test from "node:test";
import assert from "node:assert/strict";

import { tryParseUrl } from "../../lib/util/url.js";

test("tryParseUrl returns a URL for a valid absolute URL", () => {
  const result = tryParseUrl("https://example.com/path");

  assert.ok(result instanceof URL);
  assert.equal(result.href, "https://example.com/path");
});

test("tryParseUrl resolves a relative URL with a valid base", () => {
  const result = tryParseUrl("/about", "https://example.com");

  assert.ok(result instanceof URL);
  assert.equal(result.href, "https://example.com/about");
});

test("tryParseUrl returns null for invalid input", () => {
  const result = tryParseUrl("https://[invalid-url");

  assert.equal(result, null);
});

test("tryParseUrl returns null for an invalid base with a relative URL", () => {
  const result = tryParseUrl("/about", "invalid-base");

  assert.equal(result, null);
});
