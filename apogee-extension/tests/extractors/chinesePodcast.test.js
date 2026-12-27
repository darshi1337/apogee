import test from "node:test";
import assert from "node:assert/strict";
import { loadExtractors } from "./helpers/extractorHarness.js";

function load(url, html = "<html><body></body></html>") {
  return loadExtractors({
    files: ["extractors/chinesePodcast.js"],
    url,
    html,
  });
}

test("detectChinesePodcastPlatform recognizes Xiaoyuzhou, Himalaya, Qingting, and Ximalaya (#908)", () => {
  const { detectChinesePodcastPlatform } = load(
    "https://www.xiaoyuzhoufm.com/",
  );
  assert.equal(
    detectChinesePodcastPlatform("www.xiaoyuzhoufm.com"),
    "Xiaoyuzhou",
  );
  assert.equal(detectChinesePodcastPlatform("www.himalaya.com"), "Himalaya");
  assert.equal(detectChinesePodcastPlatform("m.qingting.fm"), "Qingting FM");
  assert.equal(detectChinesePodcastPlatform("www.ximalaya.com"), "Ximalaya");
  assert.equal(detectChinesePodcastPlatform("example.com"), "");
});

test("extractChinesePodcastFromSnapshot extracts Xiaoyuzhou __NEXT_DATA__ episode details (#908)", () => {
  const url = "https://www.xiaoyuzhoufm.com/episode/abc123";
  const { extractChinesePodcastFromSnapshot } = load(url);
  const result = extractChinesePodcastFromSnapshot({
    url,
    hostname: "www.xiaoyuzhoufm.com",
    nextData: {
      props: {
        pageProps: {
          episode: {
            title: "EP42 AI Engineering",
            duration: 1800,
            shownotes: "<p>First topic.</p><p>Second topic.</p>",
            podcast: { title: "Tech Talk" },
            media: { source: { url: "https://media.xyzcdn.net/ep42.m4a" } },
          },
        },
      },
    },
  });

  assert.equal(result.type, "feed");
  assert.equal(result.title, "EP42 AI Engineering");
  assert.equal(result.audioUrl, "https://media.xyzcdn.net/ep42.m4a");
  assert.match(result.content, /Platform: Xiaoyuzhou/);
  assert.match(result.content, /Show: Tech Talk/);
  assert.match(result.content, /Duration: 30 min/);
  assert.match(result.content, /First topic\./);
});

test("extractChinesePodcastFromSnapshot extracts Himalaya JSON-LD and Qingting audio fallback (#908)", () => {
  const { extractChinesePodcastFromSnapshot } = load(
    "https://www.himalaya.com/",
  );
  const himalaya = extractChinesePodcastFromSnapshot({
    url: "https://www.himalaya.com/episode/99",
    hostname: "www.himalaya.com",
    jsonLd: [
      {
        "@type": "PodcastEpisode",
        name: "Himalaya Episode",
        partOfSeries: { name: "Morning Brief" },
        description: "Episode notes here.",
        associatedMedia: { contentUrl: "https://cdn.himalaya.com/ep99.mp3" },
      },
    ],
  });
  assert.equal(himalaya.audioUrl, "https://cdn.himalaya.com/ep99.mp3");
  assert.match(himalaya.content, /Platform: Himalaya/);

  const qingting = extractChinesePodcastFromSnapshot({
    url: "https://www.qingting.fm/channels/1/programs/2",
    hostname: "www.qingting.fm",
    meta: { title: "Qingting Talk", description: "Nightly show" },
    audioSrc: "https://audio.qingting.fm/ep2.m4a",
  });
  assert.equal(qingting.audioUrl, "https://audio.qingting.fm/ep2.m4a");
  assert.match(qingting.content, /Platform: Qingting FM/);
});
