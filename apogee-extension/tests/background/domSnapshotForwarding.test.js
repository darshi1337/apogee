import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

function readSource(relativePath) {
  return fs.readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

test("offscreen WebLLM and Transformers summarizeText calls forward pending.domSnapshot", () => {
  const source = readSource("../../offscreen/offscreen.js");
  const matches = source.match(/domSnapshot:\s*pending\.domSnapshot/g) || [];
  assert.strictEqual(
    matches.length,
    2,
    "expected both runSummarize (WebLLM) and runTransformersJob to pass pending.domSnapshot",
  );
});

test("ui/app.js passes non-selection string domSnapshot into summarizeArgs", () => {
  const source = readSource("../../ui/app.js");
  assert.match(
    source,
    /const domSnapshot =\s*pageType !== "selection" && typeof pageData\.domSnapshot === "string"\s*\?\s*pageData\.domSnapshot\s*:\s*"";/,
  );
  assert.match(
    source,
    /const summarizeArgs = \{[\s\S]*?\bdomSnapshot,[\s\S]*?\};/,
  );
});

test("service-worker forwards domSnapshot through background summarize and stream handlers", () => {
  const source = readSource("../../background/service-worker.js");
  assert.match(
    source,
    /async function startLocalHttpStream\([\s\S]*?\bdomSnapshot,[\s\S]*?summarizeText\([\s\S]*?\bdomSnapshot,/,
  );
  assert.match(
    source,
    /async function startTransformersStream\([\s\S]*?\bdomSnapshot,[\s\S]*?summarizeText\([\s\S]*?\bdomSnapshot,/,
  );
  const guarded =
    source.match(
      /!isSelection &&\s*typeof pageData\.domSnapshot === "string" &&\s*pageData\.domSnapshot\s*\?\s*\{ domSnapshot: pageData\.domSnapshot \}\s*:\s*\{\}/g,
    ) || [];
  assert.strictEqual(
    guarded.length,
    2,
    "expected both remote and local runBackgroundSummarize paths to forward domSnapshot for non-selection pages",
  );
});
