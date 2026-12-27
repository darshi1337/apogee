import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DOM_SNAPSHOT_CHARS,
  planDomSnapshot,
  truncateDomSnapshot,
} from "../../lib/summarize/domSnapshot.js";

test("truncateDomSnapshot returns empty string for non-string or blank input", () => {
  assert.equal(truncateDomSnapshot(""), "");
  assert.equal(truncateDomSnapshot("   "), "");
  assert.equal(truncateDomSnapshot(null), "");
  assert.equal(truncateDomSnapshot({ headings: [] }), "");
  assert.equal(truncateDomSnapshot("hello", 0), "");
});

test("truncateDomSnapshot caps oversized snapshots with a truncation note", () => {
  const oversized = "a".repeat(MAX_DOM_SNAPSHOT_CHARS + 500);
  const result = truncateDomSnapshot(oversized);

  assert.ok(result.length <= MAX_DOM_SNAPSHOT_CHARS);
  assert.match(result, /\[\.\.\.snapshot truncated\.\.\.\]$/);

  const tiny = truncateDomSnapshot("abcdefghij", 5);
  assert.equal(tiny, "abcde");
});

test("planDomSnapshot reserves space for content and shrinks chunkChars", () => {
  const longSnapshot = "S".repeat(MAX_DOM_SNAPSHOT_CHARS);
  const empty = planDomSnapshot("", { maxChunkChars: 10000 });
  assert.deepEqual(empty, { snapshot: "", chunkChars: 10000 });

  const planned = planDomSnapshot(longSnapshot, { maxChunkChars: 10000 });
  assert.ok(planned.snapshot.length > 0);
  assert.ok(planned.snapshot.length <= 2000);
  assert.ok(planned.chunkChars < 10000);
  assert.ok(planned.chunkChars + planned.snapshot.length + 400 <= 10000);
});

test("planDomSnapshot drops snapshot when context window is too small", () => {
  const planned = planDomSnapshot("heading and paragraph", {
    maxChunkChars: 800,
  });
  assert.deepEqual(planned, { snapshot: "", chunkChars: 800 });
});
