import test from "node:test";
import assert from "node:assert";
import { loadExtractors } from "./helpers/extractorHarness.js";

const FILES = ["extractors/video.js", "extractors/feed.js"];

const FEED_XML = `<rss version="2.0"><channel><title>My Podcast</title><item><title>Episode 1</title><pubDate>Mon, 01 Nov 2026 00:00:00 GMT</pubDate><description>Intro episode.</description><enclosure url="https://cdn.example.test/1.mp3" type="audio/mpeg"/></item></channel></rss>`;

const EPISODE_PAGE_HTML = `<!doctype html><html><head><title>Ep 1</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><main><h1>Episode 1</h1><audio src="https://cdn.example.test/ep1.mp3"></audio><p>Episode notes here.</p></main></body></html>`;

function resolvingChrome(result, calls) {
  return {
    runtime: {
      sendMessage: async (msg) => {
        calls?.push(msg);
        return { status: "ok", result };
      },
    },
  };
}

function failingChrome() {
  return {
    runtime: {
      sendMessage: async () => {
        throw new Error("background unavailable");
      },
    },
  };
}

test("extractFeed resolves a direct RSS document through the background", async () => {
  const calls = [];
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/feed.xml",
    html: FEED_XML,
    chrome: resolvingChrome(
      {
        title: "My Podcast",
        content: "# Episode 1\n\n## Published transcript\n[0:00] Hello.",
      },
      calls,
    ),
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isFeed, true);
  assert.strictEqual(result.title, "My Podcast");
  assert.match(result.content, /Published transcript/);
  assert.match(result.content, /\[0:00\] Hello\./);

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].target, "service-worker");
  assert.strictEqual(calls[0].action, "feed-resolve");
  assert.strictEqual(calls[0].payload.feedUrl, "https://example.test/feed.xml");
});

test("extractFeed falls back to the DOM list when the background fails", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/feed.xml",
    html: FEED_XML,
    chrome: failingChrome(),
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isFeed, true);
  assert.match(result.content, /My Podcast/);
  assert.match(result.content, /Episode 1/);
  assert.match(result.content, /1\.mp3/);
});

test("extractFeed falls back to the DOM list on a non-ok background status", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/feed.xml",
    html: FEED_XML,
    chrome: {
      runtime: { sendMessage: async () => ({ status: "unavailable" }) },
    },
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isFeed, true);
  assert.match(result.content, /My Podcast/);
  assert.match(result.content, /Episode 1/);
});

test("extractFeed resolves a podcast episode page through the background", async () => {
  const calls = [];
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/episodes/ep-1",
    html: EPISODE_PAGE_HTML,
    chrome: resolvingChrome(
      {
        title: "Episode 1",
        content: "# Episode 1\n\n## Show notes\nEpisode notes here.",
        source: "feed-transcript",
        transcriptSpeakers: ["Alice"],
      },
      calls,
    ),
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isPodcast, true);
  // Export reads these to rebuild the transcript.
  assert.strictEqual(result.source, "feed-transcript");
  assert.deepEqual(result.transcriptSpeakers, ["Alice"]);
  assert.strictEqual(result.feedUrl, "https://example.test/feed.xml");
  assert.match(result.content, /Show notes/);

  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].action, "feed-resolve");
  assert.strictEqual(calls[0].payload.feedUrl, "https://example.test/feed.xml");
  assert.strictEqual(calls[0].payload.episodeTitle, "Episode 1");
  assert.strictEqual(
    calls[0].payload.episodeUrl,
    "https://example.test/episodes/ep-1",
  );
});

test("extractFeed falls back to page text when the background fails", async () => {
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/episodes/ep-1",
    html: EPISODE_PAGE_HTML,
    chrome: failingChrome(),
  });
  const result = await extractFeed();
  assert.ok(result);
  assert.strictEqual(result.isPodcast, true);
  assert.strictEqual(result.feedUrl, "https://example.test/feed.xml");
  assert.match(result.content, /Episode notes here/);
});

test("extractFeed returns null on ordinary blog page without audio", async () => {
  const calls = [];
  const { extractFeed } = loadExtractors({
    files: FILES,
    url: "https://example.test/blog/post",
    html: `<!doctype html><html><head><title>Blog</title><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head><body><article><h1>Normal Article</h1><p>Just text.</p></article></body></html>`,
    chrome: resolvingChrome({}, calls),
  });
  const result = await extractFeed();
  assert.strictEqual(result, null);
  assert.strictEqual(calls.length, 0);
});
