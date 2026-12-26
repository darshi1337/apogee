import test from "node:test";
import assert from "node:assert";
import {
  hasSpeakerLabels,
  hasTimestamps,
  stripMarkers,
  transcriptRows,
} from "../../lib/util/transcript.js";
import { resolveFeedRequest } from "../../lib/extract/feedExtract.js";

const row = (start, speaker, text) => ({ start, speaker, text });

const MEDIA =
  "[0:00] Speaker 1: Good morning.\nNote: we start at 10:30.\n[0:12] Speaker 2: Thanks.\nNext item.\n[1:01:40] Speaker unknown: Bye.";

test("on-device transcripts give a row per marked line", () => {
  const slides = "\n\n## Video Slides\n- [0:12](#seek=12) Thanks.";
  assert.deepStrictEqual(transcriptRows({ content: MEDIA + slides }), [
    row("0:00", "Speaker 1", "Good morning. Note: we start at 10:30."),
    row("0:12", "Speaker 2", "Thanks. Next item."),
    row("1:01:40", "Speaker unknown", "Bye."),
  ]);
});

test("video transcripts split on markers, not on description or comments", () => {
  const content =
    "Video Title:\nDemo talk\n\nChapters:\n- [0:00] Intro\n\nLast transcript timestamp: 2:10 (130s)\n\nTranscript:\n[0:00] hello and welcome meet at 10:30 today [1:05] now the setup [2:10] results time\n\nTop Comments:\n- [3:00] nice\n";
  assert.deepStrictEqual(transcriptRows({ type: "youtube", content }), [
    row("0:00", "", "hello and welcome meet at 10:30 today"),
    row("1:05", "", "now the setup"),
    row("2:10", "", "results time"),
  ]);
  assert.deepStrictEqual(transcriptRows({ type: "article", content }), []);
  assert.deepStrictEqual(
    transcriptRows({
      type: "youtube",
      content: "Video Title:\nx\n\n(No transcript/captions available.)\n",
    }),
    [],
  );
});

async function podcast(transcript, url) {
  const xml = `<?xml version="1.0"?><rss xmlns:podcast="https://podcastindex.org/namespace/1.0"><channel><title>Pod</title><item><title>Ep 1</title><link>https://p.test/1</link><podcast:transcript url="${url}" type=""/></item></channel></rss>`;
  return resolveFeedRequest(
    { feedUrl: "https://p.test/feed", episodeTitle: "Ep 1" },
    { loadText: async (u) => (u === url ? transcript : xml) },
  );
}

test("published VTT transcripts split on declared speakers only", async () => {
  const vtt =
    "WEBVTT\n\n00:00:00.000 --> 00:00:04.000\n<v Alice>Hello there.</v>\n\n00:00:05.000 --> 00:00:08.000\n<v Bob>Hi. Note: at 10:30.\n\n00:00:40.000 --> 00:00:42.000\nNo voice tag.\n";
  const episode = await podcast(vtt, "https://p.test/1.vtt");
  assert.deepStrictEqual(episode.transcriptSpeakers, ["Alice", "Bob"]);
  assert.strictEqual(
    episode.content,
    "# Ep 1\nPodcast/Feed: Pod\n\n## Published transcript\n[0:00] Alice: Hello there. Bob: Hi. Note: at 10:30. [0:40] No voice tag.",
  );
  assert.deepStrictEqual(transcriptRows(episode), [
    row("0:00", "Alice", "Hello there."),
    row("", "Bob", "Hi. Note: at 10:30."),
    row("0:40", "", "No voice tag."),
  ]);
});

test("published JSON transcripts name speakers, SRT does not", async () => {
  const json = JSON.stringify({
    segments: [
      { startTime: 0, speaker: "Alice", body: "Hello." },
      { startTime: 5, speaker: "Alice", body: "Again." },
      { startTime: 31, speaker: "Bob", body: "Later." },
    ],
  });
  assert.deepStrictEqual(
    transcriptRows(await podcast(json, "https://p.test/1.json")),
    [row("0:00", "Alice", "Hello. Again."), row("0:31", "Bob", "Later.")],
  );
  const srt = "1\n00:00:01,000 --> 00:00:02,000\nALICE: hey\n";
  assert.deepStrictEqual(
    transcriptRows(await podcast(srt, "https://p.test/1.srt")),
    [row("0:01", "", "ALICE: hey")],
  );
});

test("show notes and plain pages have no transcript", () => {
  const content = "# Ep\n\n## Show notes\n[0:00] Intro";
  assert.deepStrictEqual(transcriptRows({ source: "show-notes", content }), []);
  assert.deepStrictEqual(
    transcriptRows({ type: "article", content: "Speaker 1: prose" }),
    [],
  );
  assert.deepStrictEqual(transcriptRows(null), []);
});

const URL_ = "https://www.youtube.com/watch?v=abc&t=12s";

test("timestamps come off links, bare markers and headings", () => {
  const strip = (text) => stripMarkers(text, { timestamps: false });
  for (const [input, expected] of [
    [`- [0:12](${URL_}): Opens`, "- Opens"],
    [`### [0:00](${URL_}) Intro`, "### Intro"],
    [`- **[0:12](${URL_})**: Opens`, "- Opens"],
    ["1. [1:02:03] - Ends", "1. Ends"],
    ["[1:05] now the setup", "now the setup"],
    ["It ends here [4:12].", "It ends here."],
    ["Both agree ([1:00], [2:00]).", "Both agree."],
    ["- [0:12](#seek=12) Thanks.", "- Thanks."],
  ]) {
    assert.strictEqual(strip(input), expected, input);
  }
});

test("speaker labels come off the start of a line", () => {
  const strip = (text) => stripMarkers(text, { speakers: false });
  for (const [input, expected] of [
    ["Speaker 1: hi", "hi"],
    ["[0:00] Speaker unknown: hi", "[0:00] hi"],
    ["- **Speaker 2:** hi", "- hi"],
    ["- **Speaker 2**: hi", "- hi"],
    [`- [0:12](${URL_}): Speaker 1: hi`, `- [0:12](${URL_}): hi`],
  ]) {
    assert.strictEqual(strip(input), expected, input);
  }
});

test("ordinary content is never treated as a marker", () => {
  const prose =
    "Meet at 10:30 the meeting, ratio 16:9, John 3:16.\nNote: bring ID [99:99] [1].\nSpeaker 1 said the two: fine.\n- [site](https://e.x/a): link";
  assert.strictEqual(
    stripMarkers(prose, { timestamps: false, speakers: false }),
    prose,
  );
  assert.strictEqual(hasTimestamps(prose), false);
  assert.strictEqual(hasSpeakerLabels(prose), false);
  assert.strictEqual(hasTimestamps(MEDIA), true);
  assert.strictEqual(hasSpeakerLabels(MEDIA), true);
  assert.strictEqual(stripMarkers(MEDIA), MEDIA);
});

test("a bracketed time right after a word is a slice, not a timestamp", () => {
  const code = "Use items[1:10] or row_2[0:30], then x[1:05](y).";
  assert.strictEqual(hasTimestamps(code), false);
  assert.strictEqual(stripMarkers(code, { timestamps: false }), code);
  assert.strictEqual(
    stripMarkers("Take items[1:10] ([0:12][0:15]) now", { timestamps: false }),
    "Take items[1:10] now",
  );
});

test("CR, CRLF and Unicode separators end a media transcript line", () => {
  const rows = [
    { start: "0:00", speaker: "Speaker 1", text: "hi" },
    { start: "0:05", speaker: "Speaker 2", text: "yo" },
  ];
  for (const end of ["\r\n", "\r", "\u2028", "\u2029"]) {
    const content = `[0:00] Speaker 1: hi${end}[0:05] Speaker 2: yo${end}${end}## Video Slides${end}slide`;
    assert.deepStrictEqual(
      transcriptRows({ content }),
      rows,
      JSON.stringify(end),
    );
  }
  assert.deepStrictEqual(
    transcriptRows({ content: "[0:00] Speaker 1: hi\u2028there" }),
    [{ start: "0:00", speaker: "Speaker 1", text: "hi there" }],
  );
});
