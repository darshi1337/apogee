import test from "node:test";
import assert from "node:assert/strict";
import { isRouteChange } from "../../ui/routeChange.js";

const base = "https://example.com/a";

test("pushState/replaceState to a new path is a route change", () => {
  assert.equal(isRouteChange(base, "https://example.com/b"), true);
  assert.equal(isRouteChange(base, `${base}#/settings`), true);
});

test("same URL and plain anchors are no-ops", () => {
  assert.equal(isRouteChange(base, base), false);
  assert.equal(isRouteChange(base, `${base}#top`), false);
});
