import test from "node:test";
import assert from "node:assert";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";
import {
  MAX_BILIBILI_SUBTITLE_CHARS,
  MAX_BILIBILI_SUBTITLE_SEGMENTS,
} from "../../lib/extract/fileLimits.js";

const { chrome } = createExtensionApiMock({
  settings: {
    saveHistory: true,
  },
});
chrome.permissions = {
  contains: (_req, cb) => cb(true),
};
globalThis.chrome = chrome;

const { fetchBilibiliSubtitlesWithStatus } =
  await import("../../background/service-worker.js");

const ARGS = { aid: "12345", cid: "67890", preferredLang: "en" };
const TRACK_URL = "https://xy123.hdslb.com/track.json";

// Exact hostname match: a substring check here would treat an attacker's
// api.bilibili.com.evil.example as the first-party metadata endpoint.
function isMetadataRequest(url) {
  try {
    return new URL(String(url)).hostname === "api.bilibili.com";
  } catch {
    return false;
  }
}

function mockFetch(trackBody, requests = []) {
  return async (url, init = {}) => {
    requests.push({ url: String(url), credentials: init.credentials });
    const payload = isMetadataRequest(url)
      ? {
          data: {
            subtitle: { subtitles: [{ lan: "en", subtitle_url: TRACK_URL }] },
          },
        }
      : { body: trackBody };
    return new Response(JSON.stringify(payload), { status: 200 });
  };
}

function seg(i) {
  return { from: i * 2.5, content: ` hello  world ${i} ` };
}

test("fetchBilibiliSubtitlesWithStatus normalizes small tracks", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch([seg(0), seg(1), { from: 5, content: "   " }]);
  try {
    const { segments: result, status } =
      await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.strictEqual(status, "ok");
    assert.deepStrictEqual(result, [
      { start: 0, text: "hello world 0" },
      { start: 2.5, text: "hello world 1" },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("metadata and subtitle-track fetches both omit session cookies", async () => {
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mockFetch([seg(0)], requests);
  try {
    const { status } = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.strictEqual(status, "ok");
    assert.deepStrictEqual(
      requests.map(({ url, credentials }) => ({
        hostname: new URL(url).hostname,
        credentials,
      })),
      [
        { hostname: "api.bilibili.com", credentials: "omit" },
        { hostname: "xy123.hdslb.com", credentials: "omit" },
      ],
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus caps runaway segment counts", async () => {
  assert.strictEqual(MAX_BILIBILI_SUBTITLE_SEGMENTS, 5000);
  const originalFetch = globalThis.fetch;
  const oversized = Array.from(
    { length: MAX_BILIBILI_SUBTITLE_SEGMENTS + 1000 },
    (_, i) => seg(i),
  );
  globalThis.fetch = mockFetch(oversized);
  try {
    const { segments: result } = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.strictEqual(result.length, MAX_BILIBILI_SUBTITLE_SEGMENTS);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus caps total characters", async () => {
  assert.strictEqual(MAX_BILIBILI_SUBTITLE_CHARS, 500 * 1024);
  const originalFetch = globalThis.fetch;
  const big = Array.from({ length: 100 }, (_, i) => ({
    from: i,
    content: "x".repeat(10 * 1024),
  }));
  globalThis.fetch = mockFetch(big);
  try {
    const { segments: result } = await fetchBilibiliSubtitlesWithStatus(ARGS);
    const total = result.reduce((n, s) => n + s.text.length, 0);
    assert.ok(total <= MAX_BILIBILI_SUBTITLE_CHARS);
    assert.ok(result.length < big.length);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus rejects invalid input without fetching", async () => {
  let fetched = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => {
    fetched++;
    return originalFetch(...args);
  };
  try {
    assert.deepStrictEqual(await fetchBilibiliSubtitlesWithStatus({}), {
      segments: [],
      status: "invalid",
    });
    assert.deepStrictEqual(
      await fetchBilibiliSubtitlesWithStatus({
        aid: "1",
        cid: "not-a-number",
      }),
      { segments: [], status: "invalid" },
    );
    assert.strictEqual(fetched, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus distinguishes denied vs network vs empty (#306)", async () => {
  // Denied: host permission missing.
  const originalContains = chrome.permissions.contains;
  chrome.permissions.contains = (_req, cb) => cb(false);
  try {
    const denied = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.deepStrictEqual(denied, { segments: [], status: "denied" });
  } finally {
    chrome.permissions.contains = originalContains;
  }

  // Network: permission granted but the metadata fetch throws.
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  try {
    const network = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.deepStrictEqual(network, {
      segments: [],
      status: "network-error",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Empty: reachable API with no subtitles for this video.
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ data: { subtitle: { subtitles: [] } } }), {
      status: 200,
    });
  try {
    const empty = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.deepStrictEqual(empty, { segments: [], status: "empty" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus supports AI-generated Chinese captions in subtitles and ai_subtitles (#911)", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const payload = isMetadataRequest(url)
      ? {
          data: {
            subtitle: {
              subtitles: [{ lan: "en", subtitle_url: "" }],
              ai_subtitles: [
                { lan: "ai-zh", ai_type: 1, subtitle_url: TRACK_URL },
              ],
            },
          },
        }
      : { body: [{ from: 1.2, content: "你好世界" }] };
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  try {
    const { segments, status } = await fetchBilibiliSubtitlesWithStatus(ARGS);
    assert.strictEqual(status, "ok");
    assert.deepStrictEqual(segments, [{ start: 1.2, text: "你好世界" }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("fetchBilibiliSubtitlesWithStatus prefers official tracks over AI tracks and skips invalid URLs (#911)", async () => {
  const originalFetch = globalThis.fetch;
  const aiUrl = "https://xy123.hdslb.com/ai.json";
  const officialUrl = "https://xy123.hdslb.com/official.json";
  const protoRelZhUrl = "//i2.hdslb.com/bfs/ai_subtitle/zh.json";
  const requestedUrls = [];

  const runWith = async (subtitle, preferredLang) => {
    requestedUrls.length = 0;
    globalThis.fetch = async (url) => {
      const urlStr = String(url);
      requestedUrls.push(urlStr);
      if (isMetadataRequest(urlStr)) {
        return new Response(JSON.stringify({ data: { subtitle } }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({ body: [{ from: 0, content: urlStr }] }),
        { status: 200 },
      );
    };
    return fetchBilibiliSubtitlesWithStatus({
      aid: "12345",
      cid: "67890",
      preferredLang,
    });
  };

  try {
    // Official track beats earlier AI-translated (ai_type: 2) track for preferredLang.
    const officialRes = await runWith(
      {
        subtitles: [
          { lan: "zh-CN", ai_type: 2, subtitle_url: aiUrl },
          { lan: "zh-Hans", ai_type: 0, subtitle_url: officialUrl },
        ],
      },
      "zh-CN",
    );
    assert.strictEqual(officialRes.status, "ok");
    assert.strictEqual(requestedUrls[1], officialUrl);

    // Unset preferredLang still prefers an official track over an earlier AI track.
    const unsetLangRes = await runWith(
      {
        subtitles: [
          { lan: "ai-zh", type: 1, subtitle_url: aiUrl },
          { lan: "ja", subtitle_url: officialUrl },
        ],
      },
      "",
    );
    assert.strictEqual(unsetLangRes.status, "ok");
    assert.strictEqual(requestedUrls[1], officialUrl);

    // Non-hdslb.com and malformed URLs are skipped, falling back to protocol-relative ai-zh.
    const fallbackRes = await runWith(
      {
        subtitles: [
          { lan: "en", subtitle_url: "https://evil.example/en.json" },
          { lan: "en-US", subtitle_url: "not a url" },
          { lan: "ai-ja", ai_type: 1, subtitle_url: aiUrl },
        ],
        ai_subtitles: [
          { lan: "ai-zh", ai_type: 1, subtitle_url: protoRelZhUrl },
        ],
      },
      "fr",
    );
    assert.strictEqual(fallbackRes.status, "ok");
    assert.strictEqual(requestedUrls[1], `https:${protoRelZhUrl}`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
