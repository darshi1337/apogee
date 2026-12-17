import test from "node:test";
import assert from "node:assert";
import { parseHTML } from "linkedom";
import {
  classifySocialVideoUrl,
  detectPageMediaCandidates,
  pairKeyframesWithTranscript,
  resolveSocialVideoDownloadTranscribe,
} from "../../lib/extract/mediaEmbeds.js";

test("classifySocialVideoUrl detects tweet videos, broadcasts, and Loom shares", () => {
  assert.deepStrictEqual(
    classifySocialVideoUrl("https://x.com/alice/status/1234567890"),
    {
      kind: "tweet-video",
      url: "https://x.com/alice/status/1234567890",
      requiresDownloadAndTranscribe: true,
    },
  );
  assert.deepStrictEqual(
    classifySocialVideoUrl("https://x.com/i/broadcasts/1RDGlabcXYZ"),
    {
      kind: "broadcast",
      url: "https://x.com/i/broadcasts/1RDGlabcXYZ",
      requiresDownloadAndTranscribe: true,
    },
  );
  assert.deepStrictEqual(
    classifySocialVideoUrl("https://www.loom.com/share/abcd1234efgh"),
    {
      kind: "loom-share",
      url: "https://www.loom.com/share/abcd1234efgh",
      requiresDownloadAndTranscribe: true,
    },
  );
  assert.strictEqual(classifySocialVideoUrl("https://example.test/post"), null);
});

test("detectPageMediaCandidates detects video/audio tags, metadata, iframe embeds, and Page vs Media choice", () => {
  const { document } = parseHTML(`<!doctype html><html><head>
    <meta property="og:video" content="https://cdn.example.test/meta.mp4">
    <meta property="og:audio" content="/audio/ep.mp3">
  </head><body>
    <article><p>${"Long article text. ".repeat(20)}</p></article>
    <video src="https://cdn.example.test/clip.mp4"></video>
    <iframe src="https://www.loom.com/embed/abc123"></iframe>
    <iframe src="https://ads.example.test/banner.html"></iframe>
  </body></html>`);

  const detected = detectPageMediaCandidates(
    document,
    "https://example.test/article",
  );
  assert.strictEqual(detected.hasPageText, true);
  assert.strictEqual(detected.hasMedia, true);
  assert.strictEqual(detected.offersPageVsMediaChoice, true);
  assert.deepStrictEqual(detected.choices, ["page", "media"]);
  assert.strictEqual(detected.mediaCandidates.length, 4);
  assert.ok(
    detected.mediaCandidates.some(
      (c) => c.src === "https://www.loom.com/embed/abc123",
    ),
  );
  assert.ok(
    !detected.mediaCandidates.some((c) => c.src.includes("ads.example.test")),
  );
});

test("pairKeyframesWithTranscript pairs keyframes with transcript windows and seek links", () => {
  const keyframes = [
    { timestamp: 12, imageDataUrl: "data:image/png;base64,AAA" },
    { timestamp: 75, imageDataUrl: "data:image/png;base64,BBB" },
  ];
  const segments = [
    { start: 8, text: "Introduction to the architecture." },
    { start: 15, text: "Notice the diagram here." },
    { start: 72, text: "Now look at the benchmark chart." },
  ];

  const { slides, markdown } = pairKeyframesWithTranscript(
    keyframes,
    segments,
    {
      windowSeconds: 15,
    },
  );
  assert.strictEqual(slides.length, 2);
  assert.strictEqual(slides[0].timestampLabel, "0:12");
  assert.strictEqual(slides[0].seekSeconds, 12);
  assert.match(slides[0].caption, /Introduction to the architecture/);
  assert.match(slides[0].caption, /Notice the diagram here/);
  assert.strictEqual(slides[1].timestampLabel, "1:15");
  assert.match(markdown, /\[0:12\]\(#seek=12\)/);
  assert.match(markdown, /\[1:15\]\(#seek=75\)/);
});

test("resolveSocialVideoDownloadTranscribe routes tweet/broadcast/Loom through download-plus-transcription", async () => {
  const result = await resolveSocialVideoDownloadTranscribe(
    "https://www.loom.com/share/demo123",
    {
      resolveMediaUrlFn: async () =>
        "https://cdn.loom.com/sessions/demo123.mp4",
      downloadAndTranscribeFn: async (mediaUrl, target) =>
        `[${target.kind}] Transcribed from ${mediaUrl}`,
    },
  );
  assert.strictEqual(result.kind, "loom-share");
  assert.strictEqual(
    result.mediaUrl,
    "https://cdn.loom.com/sessions/demo123.mp4",
  );
  assert.match(result.transcript, /\[loom-share\] Transcribed/);
});
