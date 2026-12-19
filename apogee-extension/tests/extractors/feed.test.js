import test from "node:test";
import assert from "node:assert";
import { loadExtractors } from "./helpers/extractorHarness.js";

const FILES = ["extractors/video.js", "extractors/feed.js"];

test("extractFeed extracts direct RSS XML document", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/feed.xml",
    html: `<rss version="2.0"><channel><title>My Podcast</title><item><title>Episode 1</title><pubDate>Mon, 01 Nov 2026 00:00:00 GMT</pubDate><description>Intro episode.</description><enclosure url="https://cdn.example.test/1.mp3" type="audio/mpeg"/></item></channel></rss>`,
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isFeed, true);
  assert.match(result.content, /My Podcast/);
  assert.match(result.content, /Episode 1/);
  assert.match(result.content, /1\.mp3/);
});

test("extractFeed extracts podcast episode page with RSS alternate link and audio", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/episodes/ep-1",
    html: `<!doctype html><html><head><title>Ep 1</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><main><h1>Episode 1</h1><audio src="https://cdn.example.test/ep1.mp3"></audio><p>Episode notes here.</p></main></body></html>`,
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isPodcast, true);
  assert.strictEqual(result.feedUrl, "https://example.test/feed.xml");
  assert.match(result.content, /Episode notes here/);
});

test("extractFeed returns null on ordinary blog page without audio", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/blog/post",
    html: `<!doctype html><html><head><title>Blog</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><article><h1>Normal Article</h1><p>Just text.</p></article></body></html>`,
  });
  const result = await extractFeed();
  assert.strictEqual(result, null);
});
