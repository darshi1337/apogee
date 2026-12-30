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
