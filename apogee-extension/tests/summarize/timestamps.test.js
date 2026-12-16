import test from "node:test";
import assert from "node:assert";
import {
  timestampToSeconds,
  formatSecondsAsTimestamp,
  videoLinkParts,
  linkifyTimestamps,
  seekSecondsFor,
  seekVideoInPage,
} from "../../lib/summarize/timestamps.js";

test("timestampToSeconds converts timestamps to second offsets", () => {
  assert.strictEqual(timestampToSeconds("1:23:45"), 5025);
  assert.strictEqual(timestampToSeconds("4:20"), 260);
  assert.strictEqual(timestampToSeconds("0:00"), 0);
});

test("formatSecondsAsTimestamp formats offsets with and without hours", () => {
  assert.strictEqual(formatSecondsAsTimestamp(5025), "1:23:45");
  assert.strictEqual(formatSecondsAsTimestamp(260), "4:20");
  assert.strictEqual(formatSecondsAsTimestamp(0), "0:00");
});

test("timestamp helpers preserve canonical timestamps through a round trip", () => {
  for (const timestamp of ["0:00", "4:20", "1:23:45"]) {
    assert.strictEqual(
      formatSecondsAsTimestamp(timestampToSeconds(timestamp)),
      timestamp,
    );
  }
});

test("videoLinkParts recognizes YouTube and Bilibili video URLs only (#442)", () => {
  const yt = { base: "https://www.youtube.com/watch?v=abc&t=", suffix: "s" };
  for (const url of [
    "https://www.youtube.com/watch?v=abc&list=x&t=9s",
    "https://m.youtube.com/watch?v=abc",
    "https://youtu.be/abc",
    "https://www.youtube.com/shorts/abc",
  ])
    assert.deepStrictEqual(videoLinkParts(url), yt, url);
  assert.deepStrictEqual(
    videoLinkParts("https://www.bilibili.com/video/BV1x?p=2&t=30"),
    { base: "https://www.bilibili.com/video/BV1x?p=2&t=", suffix: "" },
  );
  for (const url of [
    "https://example.com/watch?v=abc",
    "https://www.youtube.com/",
    "not a url",
    undefined,
  ])
    assert.strictEqual(videoLinkParts(url), null, String(url));
});

test("linkifyTimestamps turns cited markers into jump links on video pages (#442)", () => {
  const url = "https://www.youtube.com/watch?v=abc";
  assert.strictEqual(
    linkifyTimestamps("Covered at [4:12] and [1:02:03].", url),
    "Covered at [4:12](https://www.youtube.com/watch?v=abc&t=252s) and [1:02:03](https://www.youtube.com/watch?v=abc&t=3723s).",
  );
  assert.strictEqual(
    linkifyTimestamps("At [0:30].", "https://www.bilibili.com/video/BV1x"),
    "At [0:30](https://www.bilibili.com/video/BV1x?t=30).",
  );
  for (const text of [
    "Already [4:12](https://www.youtube.com/watch?v=abc&t=252s) linked",
    "Not a time [4:72] or [note]",
  ])
    assert.strictEqual(linkifyTimestamps(text, url), text);
  assert.strictEqual(
    linkifyTimestamps("At [4:12].", "https://example.com/post"),
    "At [4:12].",
  );
});

test("seekSecondsFor matches jump links into the open video only (#442)", () => {
  const tab = "https://www.youtube.com/watch?v=abc&list=x";
  assert.strictEqual(
    seekSecondsFor("https://www.youtube.com/watch?v=abc&t=252s", tab),
    252,
  );
  assert.strictEqual(
    seekSecondsFor(
      "https://www.bilibili.com/video/BV1x?t=30",
      "https://www.bilibili.com/video/BV1x?t=5",
    ),
    30,
  );
  for (const [href, tabUrl] of [
    ["https://www.youtube.com/watch?v=other&t=252s", tab],
    ["https://www.youtube.com/watch?v=abc&t=252", tab],
    ["https://www.youtube.com/watch?v=abc&t=252s&x=1", tab],
    ["https://example.com/watch?v=abc&t=252s", "https://example.com/"],
    [undefined, tab],
  ])
    assert.strictEqual(seekSecondsFor(href, tabUrl), null, String(href));
});

test("seekVideoInPage seeks the main player and reports a missing one (#442)", () => {
  const played = [];
  const main = {
    currentTime: 0,
    play: () => Promise.resolve(played.push("main")),
  };
  const preview = { currentTime: 0, play: () => Promise.resolve() };
  const original = globalThis.document;
  try {
    globalThis.document = {
      querySelector: (sel) =>
        sel === "video.html5-main-video" ? main : preview,
    };
    assert.strictEqual(seekVideoInPage(252), true);
    assert.strictEqual(main.currentTime, 252);
    assert.deepStrictEqual(played, ["main"]);
    globalThis.document = { querySelector: () => null };
    assert.strictEqual(seekVideoInPage(10), false);
  } finally {
    globalThis.document = original;
  }
});
