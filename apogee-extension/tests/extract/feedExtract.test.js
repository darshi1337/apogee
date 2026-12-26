import test from "node:test";
import assert from "node:assert";
import {
  isFeedXml,
  parseFeedXml,
  normalizeEpisodeTitle,
  matchFeedEpisode,
  parseTranscriptContent,
  resolveFeedEpisodeContent,
  resolveFeedRequest,
} from "../../lib/extract/feedExtract.js";
import { transcriptRows } from "../../lib/util/transcript.js";

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>Tech &amp; Culture Pod</title>
    <link>https://example.test/pod</link>
    <description>Weekly conversations.</description>
    <item>
      <title>Ep. 42: Café, Résumé &amp; AI — Part 1!</title>
      <link>https://example.test/pod/ep42</link>
      <guid>ep-42</guid>
      <pubDate>Tue, 10 Nov 2026 10:00:00 GMT</pubDate>
      <itunes:duration>45:10</itunes:duration>
      <itunes:author>Alice</itunes:author>
      <description><![CDATA[<p>Show notes for episode 42.</p>]]></description>
      <enclosure url="https://cdn.example.test/ep42.mp3" type="audio/mpeg" length="12345" />
      <podcast:transcript url="https://cdn.example.test/ep42.vtt" type="text/vtt" />
      <podcast:transcript url="https://cdn.example.test/ep42.json" type="application/json" />
    </item>
    <item>
      <title>नेपाली र हिंदी पॉडकास्ट: Episode 41</title>
      <link>https://example.test/pod/ep41</link>
      <description>Non-Latin title episode.</description>
      <enclosure url="https://cdn.example.test/ep41.mp3" type="audio/mpeg" />
    </item>
  </channel>
</rss>`;

const SAMPLE_ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Audio Feed</title>
  <link rel="alternate" href="https://example.test/atom" />
  <entry>
    <title>日本語テスト — 東京</title>
    <link rel="alternate" href="https://example.test/atom/1" />
    <link rel="enclosure" href="https://cdn.example.test/atom1.mp3" type="audio/mpeg" />
    <id>atom-1</id>
    <published>2026-11-12T08:00:00Z</published>
    <summary>Atom episode summary.</summary>
  </entry>
</feed>`;

test("isFeedXml detects RSS and Atom feeds and rejects HTML", () => {
  assert.strictEqual(isFeedXml(SAMPLE_RSS), true);
  assert.strictEqual(isFeedXml(SAMPLE_ATOM), true);
  assert.strictEqual(isFeedXml("<!doctype html><html></html>"), false);
  assert.strictEqual(isFeedXml(""), false);
});

test("parseFeedXml parses RSS 2.0 episodes, enclosures, and podcast:transcript tags", () => {
  const feed = parseFeedXml(SAMPLE_RSS, "https://example.test/rss.xml");
  assert.strictEqual(feed.format, "rss");
  assert.strictEqual(feed.title, "Tech & Culture Pod");
  assert.strictEqual(feed.episodes.length, 2);

  const ep42 = feed.episodes[0];
  assert.strictEqual(ep42.title, "Ep. 42: Café, Résumé & AI — Part 1!");
  assert.strictEqual(ep42.enclosure.url, "https://cdn.example.test/ep42.mp3");
  assert.strictEqual(ep42.transcripts.length, 2);
  assert.strictEqual(
    ep42.transcripts[0].url,
    "https://cdn.example.test/ep42.vtt",
  );
  assert.strictEqual(ep42.transcripts[1].type, "application/json");
});

test("parseFeedXml parses Atom entries and enclosure links", () => {
  const feed = parseFeedXml(SAMPLE_ATOM, "https://example.test/atom.xml");
  assert.strictEqual(feed.format, "atom");
  assert.strictEqual(feed.episodes.length, 1);
  assert.strictEqual(feed.episodes[0].title, "日本語テスト — 東京");
  assert.strictEqual(
    feed.episodes[0].enclosure.url,
    "https://cdn.example.test/atom1.mp3",
  );
});

test("matchFeedEpisode tolerates case, punctuation, and non-Latin letters", () => {
  const rss = parseFeedXml(SAMPLE_RSS);
  const atom = parseFeedXml(SAMPLE_ATOM);

  const matchedPunct = matchFeedEpisode(rss.episodes, {
    episodeTitle: "ep 42 café résumé ai part 1",
  });
  assert.strictEqual(matchedPunct?.guid, "ep-42");

  const matchedDevanagari = matchFeedEpisode(rss.episodes, {
    episodeTitle: "नेपाली र हिंदी पॉडकास्ट episode 41",
  });
  assert.strictEqual(matchedDevanagari?.link, "https://example.test/pod/ep41");

  const matchedJapanese = matchFeedEpisode(atom.episodes, {
    episodeTitle: "日本語テスト 東京",
  });
  assert.strictEqual(matchedJapanese?.guid, "atom-1");

  assert.strictEqual(normalizeEpisodeTitle("Hello, World!!"), "hello world");
});

test("parseTranscriptContent parses WebVTT, SRT, and Podcasting 2.0 JSON", () => {
  const vtt = `WEBVTT

00:00:02.000 --> 00:00:05.000
<v Alice>Welcome to the show.</v>

00:00:35.000 --> 00:00:40.000
Let's talk about feeds.`;
  const parsedVtt = parseTranscriptContent(vtt, "text/vtt");
  assert.match(parsedVtt, /\[0:02\] Alice: Welcome to the show\./);
  assert.match(parsedVtt, /\[0:35\] Let's talk about feeds\./);

  const json = JSON.stringify({
    segments: [
      { startTime: 5, speaker: "Bob", body: "First point." },
      { startTime: 40, speaker: "Alice", body: "Second point." },
    ],
  });
  const parsedJson = parseTranscriptContent(json, "application/json");
  assert.match(parsedJson, /\[0:05\] Bob: First point\./);
  assert.match(parsedJson, /\[0:40\] Alice: Second point\./);
});

test("resolveFeedEpisodeContent prefers published transcript over media transcription", async () => {
  let transcribedCalled = false;
  const result = await resolveFeedEpisodeContent(SAMPLE_RSS, {
    episodeTitle: "Ep 42 Cafe Resume AI Part 1",
    fetchTextFn: async (url) => {
      if (url.endsWith(".json")) {
        return JSON.stringify({
          segments: [{ startTime: 0, body: "Published JSON transcript text." }],
        });
      }
      return "";
    },
    transcribeMediaFn: async () => {
      transcribedCalled = true;
      return "Fallback media transcript";
    },
  });

  assert.strictEqual(result.source, "feed-transcript");
  assert.strictEqual(transcribedCalled, false);
  assert.match(result.content, /Published JSON transcript text/);
});

test("resolveFeedEpisodeContent falls back to media transcription then show notes", async () => {
  const withMedia = await resolveFeedEpisodeContent(SAMPLE_RSS, {
    episodeTitle: "नेपाली र हिंदी पॉडकास्ट Episode 41",
    transcribeMediaFn: async (mediaUrl) => `Transcribed from ${mediaUrl}`,
  });
  assert.strictEqual(withMedia.source, "media-transcription");
  assert.match(
    withMedia.content,
    /Transcribed from https:\/\/cdn\.example\.test\/ep41\.mp3/,
  );

  const showNotesOnly = await resolveFeedEpisodeContent(SAMPLE_RSS, {
    episodeTitle: "नेपाली र हिंदी पॉडकास्ट Episode 41",
  });
  assert.strictEqual(showNotesOnly.source, "show-notes");
  assert.match(showNotesOnly.content, /Non-Latin title episode/);
});

test("parseTranscriptContent strips script blocks with whitespace closing tags", () => {
  const parsed = parseTranscriptContent(
    "<p>Hello</p><script>alert(1)</script >",
    "text/html",
  );
  assert.strictEqual(parsed, "Hello");

  const junkEndTag = parseTranscriptContent(
    "<p>Hello</p><script>alert(1)</script\t\n bar>",
    "text/html",
  );
  assert.strictEqual(junkEndTag, "Hello");
});

test("parseTranscriptContent sanitizes nested tag bypass attempts", () => {
  const parsed = parseTranscriptContent(
    "<p>Safe</p><<script>script>alert(1)<</script>/script>",
    "text/html",
  );
  assert.ok(!parsed.includes("<"));
  assert.ok(!parsed.includes("script"));
  assert.ok(!parsed.includes("alert"));
  assert.match(parsed, /Safe/);
});

test("parseTranscriptContent sanitizes plain text and JSON transcripts", () => {
  const plain = parseTranscriptContent(
    "Hello <script>alert(1)</script> world",
    "text/plain",
  );
  assert.strictEqual(plain, "Hello world");

  const json = JSON.stringify({
    segments: [{ startTime: 0, body: "Hi <img src=x onerror=alert(1)> there" }],
  });
  const parsedJson = parseTranscriptContent(json, "application/json");
  assert.ok(!parsedJson.includes("<"));
  assert.ok(!parsedJson.includes("onerror"));
  assert.match(parsedJson, /Hi there/);
});

test("resolveFeedRequest fetches the feed and prefers published transcripts", async () => {
  const fetched = [];
  const result = await resolveFeedRequest(
    {
      feedUrl: "https://example.test/rss.xml",
      episodeTitle: "Ep 42 Cafe Resume AI Part 1",
    },
    {
      loadText: async (url) => {
        fetched.push(url);
        if (url === "https://example.test/rss.xml") return SAMPLE_RSS;
        if (url.endsWith(".json")) return "";
        return "WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nPublished line.";
      },
    },
  );
  assert.strictEqual(result.source, "feed-transcript");
  assert.match(result.content, /Published line\./);
  // The feed loads first; JSON is the preferred transcript type and is
  // tried before the VTT fallback.
  assert.deepStrictEqual(fetched, [
    "https://example.test/rss.xml",
    "https://cdn.example.test/ep42.json",
    "https://cdn.example.test/ep42.vtt",
  ]);
});

test("resolveFeedRequest falls back to show notes without transcript fetches", async () => {
  const result = await resolveFeedRequest(
    {
      feedUrl: "https://example.test/rss.xml",
      episodeTitle: "नेपाली र हिंदी पॉडकास्ट Episode 41",
    },
    {
      loadText: async (url) =>
        url === "https://example.test/rss.xml" ? SAMPLE_RSS : "",
    },
  );
  assert.strictEqual(result.source, "show-notes");
  assert.match(result.content, /Non-Latin title episode/);
});

test("resolveFeedRequest returns null without a loader or for non-feed XML", async () => {
  const noLoader = await resolveFeedRequest({
    feedUrl: "https://example.test/rss.xml",
  });
  assert.strictEqual(noLoader, null);

  const noUrl = await resolveFeedRequest(
    {},
    { loadText: async () => SAMPLE_RSS },
  );
  assert.strictEqual(noUrl, null);

  const notFeed = await resolveFeedRequest(
    { feedUrl: "https://example.test/page" },
    { loadText: async () => "<html><body>not a feed</body></html>" },
  );
  assert.strictEqual(notFeed, null);
});

const published = (raw, type) =>
  resolveFeedEpisodeContent(
    `<rss><channel><title>P</title><item><title>E</title><podcast:transcript url="https://x.test/t" type="${type}"/></item></channel></rss>`,
    { fetchTextFn: async () => raw },
  );

// The junk sits in a JSON key the transcript parser ignores, so only the
// speaker-name scan reads it. Each input took seconds before.
test("hostile voice tags cannot stall the speaker-name scan", async () => {
  const started = performance.now();
  const found = [];
  for (const junk of [
    `<v${" ".repeat(48_000)}`,
    "<v a".repeat(12_000),
    `<v ${"&lt;".repeat(64_000)}>`,
  ]) {
    const result = await published(
      `{"segments":[{"speaker":"Ann","text":"hi"}],"x":"${junk}"}`,
      "application/json",
    );
    found.push(result.transcriptSpeakers);
  }
  const took = performance.now() - started;
  assert.ok(took < 1000, `took ${took.toFixed(0)} ms`);
  assert.deepStrictEqual(found, [["Ann"], ["Ann"], ["Ann"]]);
});

const cues = (...lines) =>
  `WEBVTT\n\n${lines.map((line, i) => `00:0${i}:00.000 --> 00:0${i}:05.000\n${line}`).join("\n\n")}\n`;

test("voice tag names are read with any spacing", async () => {
  const result = await published(
    cues("<v Ann>one", "<v   Bob Smith >two", "<v\tCy>three"),
    "text/vtt",
  );
  assert.deepStrictEqual(result.transcriptSpeakers, ["Ann", "Bob Smith", "Cy"]);
});

test("an over-long speaker name is dropped and the others still split", async () => {
  const longest = "L".repeat(100);
  const result = await published(
    cues(
      "<v Ann>one",
      `<v ${"n".repeat(40_000)}>two`,
      `<v ${"m".repeat(101)}>three`,
      `<v ${longest}>four`,
    ),
    "text/vtt",
  );
  const rows = transcriptRows(result);
  assert.deepStrictEqual(
    rows.map((row) => row.speaker),
    ["Ann", "", "", longest],
  );
  // A dropped name stays in the text.
  assert.strictEqual(rows[2].text, `${"m".repeat(101)}: three`);
  assert.deepStrictEqual(result.transcriptSpeakers, ["Ann", longest]);
});
