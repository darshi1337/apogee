import test from "node:test";
import assert from "node:assert";
import { loadExtractors } from "./helpers/extractorHarness.js";

const FILES = ["extractors/video.js", "extractors/embeddedMedia.js"];

test("extractSocialVideo extracts Loom share page", async () => {
  const { extractSocialVideo } = loadExtractors({
    files: FILES,
    url: "https://www.loom.com/share/abc123def",
    html: `<!doctype html><html><head><title>Demo Loom</title><meta property="og:video" content="https://cdn.loom.com/abc.mp4"></head><body><main><p>Product walkthrough</p></main></body></html>`,
  });
  const result = await extractSocialVideo();
  assert.ok(result);
  assert.strictEqual(result.socialVideo.kind, "loom-share");
  assert.strictEqual(result.requiresDownloadAndTranscribe, true);
  assert.match(result.content, /cdn\.loom\.com\/abc\.mp4/);
});

test("extractSocialVideo extracts tweet with video and ignores text-only tweet", async () => {
  const { extractSocialVideo: extractVideoTweet } = loadExtractors({
    files: FILES,
    url: "https://x.com/alice/status/99999",
    html: `<!doctype html><html><head><title>Alice on X</title></head><body><article><video src="https://video.twimg.com/clip.mp4"></video><p>Watch this clip</p></article></body></html>`,
  });
  const videoRes = await extractVideoTweet();
  assert.ok(videoRes);
  assert.strictEqual(videoRes.socialVideo.kind, "tweet-video");

  const { extractSocialVideo: extractTextTweet } = loadExtractors({
    files: FILES,
    url: "https://x.com/alice/status/88888",
    html: `<!doctype html><html><head><title>Alice on X</title></head><body><article><p>Just a text tweet</p></article></body></html>`,
  });
  assert.strictEqual(await extractTextTweet(), null);
});

test("detects direct audio and nested source URLs", () => {
  const { detectEmbeddedMediaOnPage } = loadExtractors({
    files: FILES,
    url: "https://example.com/article",
    html: `<html><body>
      <audio src="/audio.mp3"></audio>
      <audio><source src="/podcast.ogg"></audio>
      <audio></audio>
      <video><source src="/movie.mp4"></video>
    </body></html>`,
  });

  const candidates = detectEmbeddedMediaOnPage();

  assert.deepStrictEqual(
    Array.from(candidates, ({ kind, source, src }) => ({
      kind,
      source,
      src,
    })),
    [
      { kind: "video", source: "tag", src: "https://example.com/movie.mp4" },
      { kind: "audio", source: "tag", src: "https://example.com/audio.mp3" },
      { kind: "audio", source: "tag", src: "https://example.com/podcast.ogg" },
    ],
  );
});

test("recognizes supported iframe hosts and rejects unrelated URLs", () => {
  const { detectEmbeddedMediaOnPage } = loadExtractors({
    files: FILES,
    url: "https://example.com/article",
    html: `<html><body>
      <iframe src="https://youtube.com/embed/abc"></iframe>
      <iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe>
      <iframe src="https://player.vimeo.com/video/123"></iframe>
      <iframe src="https://youtube.com.example.org/embed/abc"></iframe>
      <iframe src="https://notyoutube.com/embed/abc"></iframe>
      <iframe src="javascript:void(0)"></iframe>
      <iframe src="http://["></iframe>
    </body></html>`,
  });

  const candidates = detectEmbeddedMediaOnPage();

  assert.deepStrictEqual(
    Array.from(candidates, ({ kind, source, src }) => ({
      kind,
      source,
      src,
    })),
    [
      {
        kind: "embed",
        source: "iframe",
        src: "https://youtube.com/embed/abc",
      },
      {
        kind: "embed",
        source: "iframe",
        src: "https://www.youtube-nocookie.com/embed/abc",
      },
      {
        kind: "embed",
        source: "iframe",
        src: "https://player.vimeo.com/video/123",
      },
    ],
  );
});

test("deduplicates media URLs and ignores unsupported protocols", () => {
  const { detectEmbeddedMediaOnPage } = loadExtractors({
    files: FILES,
    url: "https://example.com/article",
    html: `<html><head>
      <meta property="og:video" content="https://example.com/video.mp4">
      <meta property="og:audio" content="/sound.mp3">
      <meta property="og:video:url" content="javascript:void(0)">
    </head><body>
      <video src="/video.mp4"></video>
      <audio src="/sound.mp3"></audio>
    </body></html>`,
  });

  const candidates = detectEmbeddedMediaOnPage();

  assert.deepStrictEqual(
    Array.from(candidates, ({ kind, src }) => ({ kind, src })),
    [
      { kind: "video", src: "https://example.com/video.mp4" },
      { kind: "audio", src: "https://example.com/sound.mp3" },
    ],
  );
});

test("uses fallback content and page URL when media is unavailable", async () => {
  const url = "https://www.loom.com/share/abc123";
  const { extractSocialVideo } = loadExtractors({
    files: FILES,
    url,
    html: "<html><head></head><body></body></html>",
  });

  const result = await extractSocialVideo();

  assert.ok(result);
  assert.strictEqual(result.socialVideo.kind, "loom-share");
  assert.strictEqual(result.mediaUrl, url);
  assert.strictEqual(result.mediaCandidates.length, 0);
  assert.strictEqual(result.requiresDownloadAndTranscribe, true);
  assert.strictEqual(
    result.content,
    `# Social Video\nType: loom-share | Source: ${url}`,
  );
});

test("recognizes a social video broadcast", async () => {
  const url = "https://twitter.com/i/broadcasts/abc123";
  const { extractSocialVideo } = loadExtractors({
    files: FILES,
    url,
    html: "<html><head><title>Live broadcast</title></head><body></body></html>",
  });

  const result = await extractSocialVideo();

  assert.ok(result);
  assert.strictEqual(result.socialVideo.kind, "broadcast");
  assert.strictEqual(result.mediaUrl, url);
});
