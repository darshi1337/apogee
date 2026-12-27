import test from "node:test";
import assert from "node:assert/strict";
import { loadExtractors } from "./helpers/extractorHarness.js";

function loadSnapshot(html) {
  return loadExtractors({
    files: ["extractors/domSnapshot.js"],
    url: "https://example.com/article",
    html,
  });
}

test("extractDomSnapshot captures useful page structure", () => {
  const context = loadSnapshot(`
    <html>
      <body>
        <nav>Navigation should be ignored</nav>
        <main>
          <h1>Article heading</h1>
          <p>Important article paragraph.</p>
          <a href="/related">Related article</a>
          <ul>
            <li>First point</li>
            <li>Second point</li>
          </ul>
          <img alt="Architecture diagram">
        </main>
        <script>secretScript()</script>
      </body>
    </html>
  `);

  const result = context.extractDomSnapshot();

  assert.match(result, /Article heading/);
  assert.match(result, /Important article paragraph/);
  assert.match(result, /Related article/);
  assert.match(result, /First point/);
  assert.match(result, /Architecture diagram/);
  assert.doesNotMatch(result, /Navigation should be ignored/);
  assert.doesNotMatch(result, /secretScript/);
});

test("extractDomSnapshot respects the character limit", () => {
  const context = loadSnapshot(`
    <html>
      <body>
        <main>
          <p>${"Important content ".repeat(2000)}</p>
        </main>
      </body>
    </html>
  `);

  const result = context.extractDomSnapshot();

  assert.ok(result.length <= 12000);
});

test("extractDomSnapshot returns empty text when body is missing", () => {
  const context = loadSnapshot(
    "<html><head><title>Empty</title></head></html>",
  );

  assert.equal(context.extractDomSnapshot(), "");
});
