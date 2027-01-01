import test from "node:test";
import assert from "node:assert";
import { loadExtractors } from "./helpers/extractorHarness.js";

const FILES = [
  "Readability.js",
  "extractors/thread.js",
  "extractors/generic.js",
  "extractors/domSnapshot.js",
  "extractors/video.js",
  "extractors/youtube.js",
  "extractors/bilibili.js",
  "extractors/gmail.js",
  "extractors/hackernews.js",
  "extractors/reddit.js",
  "extractors/lobsters.js",
  "extractors/github.js",
  "extractors/gitlab.js",
  "extractors/wikipedia.js",
  "extractors/arxiv.js",
  "extractors/mastodon.js",
  "extractors/stackoverflow.js",
  "extractors/lemmy.js",
  "extractors/discourse.js",
  "extractors/devto.js",
  "extractors/bluesky.js",
  "extractors/feed.js",
  "extractors/embeddedMedia.js",
  "extractors/custom.js",
  "content.js",
];

const SAMPLE_HTML = `<!doctype html>
<html>
  <head><title>Page Title</title></head>
  <body>
    <header>Site Header</header>
    <main>
      <h1 class="post-title">Custom Extracted Title</h1>
      <span class="post-author">Alice</span>
      <time datetime="2027-01-01">Jan 1, 2027</time>
      <article class="post-body">
        <nav class="toc">Table of Contents</nav>
        <p>First paragraph of the custom article.</p>
        <p>Second paragraph of the custom article.</p>
        <div class="ads">Buy stuff</div>
      </article>
    </main>
  </body>
</html>`;

test("extractCustom extracts matched fields and strips excluded nodes without mutating DOM", async () => {
  const { extractPageContent, document } = loadExtractors({
    files: FILES,
    url: "https://docs.example.com/guide/intro",
    html: SAMPLE_HTML,
  });

  const result = await extractPageContent([
    {
      name: "Example Docs",
      enabled: true,
      hosts: ["docs.example.com"],
      pathPrefix: "/guide/",
      type: "article",
      titleSelector: ".post-title",
      authorSelector: ".post-author",
      dateSelector: "time",
      contentSelector: ".post-body",
      excludeSelectors: [".toc", ".ads"],
    },
  ]);

  assert.strictEqual(result.type, "article");
  assert.strictEqual(result.title, "Custom Extracted Title");
  assert.strictEqual(result.customExtractor, "Example Docs");
  assert.match(result.content, /First paragraph of the custom article\./);
  assert.match(result.content, /By Alice/);
  assert.match(result.content, /Date: 2027-01-01/);
  assert.doesNotMatch(result.content, /Table of Contents/);
  assert.doesNotMatch(result.content, /Buy stuff/);
  // Live DOM must remain untouched.
  assert.ok(document.querySelector(".toc"));
  assert.ok(document.querySelector(".ads"));
});

test("wildcard host matches subdomains but rejects lookalike domains", async () => {
  const rules = [
    {
      name: "Wildcard Docs",
      enabled: true,
      hosts: ["*.example.com"],
      contentSelector: ".post-body",
    },
  ];

  const sub = loadExtractors({
    files: FILES,
    url: "https://api.example.com/ref",
    html: SAMPLE_HTML,
  });
  const subResult = await sub.extractPageContent(rules);
  assert.strictEqual(subResult.customExtractor, "Wildcard Docs");

  const lookalike = loadExtractors({
    files: FILES,
    url: "https://example.com.attacker.tld/ref",
    html: SAMPLE_HTML,
  });
  const lookalikeResult = await lookalike.extractPageContent(rules);
  assert.strictEqual(lookalikeResult.customExtractor, undefined);
});

test("disabled rules, non-matching pathPrefix, and invalid selectors fall through cleanly", async () => {
  const { extractPageContent } = loadExtractors({
    files: FILES,
    url: "https://docs.example.com/blog/post",
    html: SAMPLE_HTML,
  });

  const result = await extractPageContent([
    {
      name: "Disabled",
      enabled: false,
      hosts: ["docs.example.com"],
      contentSelector: ".post-body",
    },
    {
      name: "Wrong Path",
      enabled: true,
      hosts: ["docs.example.com"],
      pathPrefix: "/guide/",
      contentSelector: ".post-body",
    },
    {
      name: "Bad Selector",
      enabled: true,
      hosts: ["docs.example.com"],
      contentSelector: "div[unclosed",
    },
  ]);

  assert.strictEqual(result.customExtractor, undefined);
  assert.match(result.content, /First paragraph of the custom article/);
});
