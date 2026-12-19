import { formatSecondsAsTimestamp } from "../summarize/timestamps.js";
import { tryParseUrl } from "../util/url.js";

const EMBED_IFRAME_HOSTS = [
  "youtube.com",
  "youtube-nocookie.com",
  "youtu.be",
  "player.vimeo.com",
  "vimeo.com",
  "loom.com",
  "dailymotion.com",
  "fast.wistia.net",
  "player.twitch.tv",
  "player.bilibili.com",
];

function isHostMatch(hostname, domain) {
  const h = String(hostname || "").toLowerCase();
  return h === domain || h.endsWith(`.${domain}`);
}

export function classifySocialVideoUrl(rawUrl) {
  const parsed = tryParseUrl(rawUrl);
  if (!parsed || !/^https?:$/i.test(parsed.protocol)) return null;
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname;

  if (isHostMatch(host, "loom.com")) {
    if (/^\/(share|embed)\/[a-zA-Z0-9_-]+/i.test(path)) {
      return {
        kind: "loom-share",
        url: parsed.toString(),
        requiresDownloadAndTranscribe: true,
      };
    }
  }

  if (isHostMatch(host, "x.com") || isHostMatch(host, "twitter.com")) {
    if (/^\/i\/broadcasts\/[a-zA-Z0-9_-]+/i.test(path)) {
      return {
        kind: "broadcast",
        url: parsed.toString(),
        requiresDownloadAndTranscribe: true,
      };
    }
    if (/^\/[^/]+\/status\/\d+/i.test(path)) {
      return {
        kind: "tweet-video",
        url: parsed.toString(),
        requiresDownloadAndTranscribe: true,
      };
    }
  }

  if (isHostMatch(host, "video.twimg.com")) {
    return {
      kind: "tweet-video",
      url: parsed.toString(),
      requiresDownloadAndTranscribe: true,
    };
  }

  return null;
}

export function detectPageMediaCandidates(doc, pageUrl) {
  const candidates = [];
  const seen = new Set();

  const addCandidate = (candidate) => {
    const resolved = tryParseUrl(candidate.src, pageUrl);
    if (!resolved || !/^https?:$/i.test(resolved.protocol)) return;
    const key = `${candidate.kind}:${resolved.toString()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ ...candidate, src: resolved.toString() });
  };

  for (const video of doc.querySelectorAll("video")) {
    const src =
      video.getAttribute("src") ||
      video.querySelector("source[src]")?.getAttribute("src");
    if (src) addCandidate({ kind: "video", source: "tag", src });
  }

  for (const audio of doc.querySelectorAll("audio")) {
    const src =
      audio.getAttribute("src") ||
      audio.querySelector("source[src]")?.getAttribute("src");
    if (src) addCandidate({ kind: "audio", source: "tag", src });
  }

  const metaSelectors = [
    ['meta[property="og:video"]', "video"],
    ['meta[property="og:video:url"]', "video"],
    ['meta[property="og:video:secure_url"]', "video"],
    ['meta[property="og:audio"]', "audio"],
    ['meta[name="twitter:player:stream"]', "video"],
  ];
  for (const [selector, kind] of metaSelectors) {
    for (const meta of doc.querySelectorAll(selector)) {
      const content = meta.getAttribute("content");
      if (content) addCandidate({ kind, source: "metadata", src: content });
    }
  }

  for (const iframe of doc.querySelectorAll("iframe[src]")) {
    const src = iframe.getAttribute("src");
    const parsed = tryParseUrl(src, pageUrl);
    if (!parsed || !/^https?:$/i.test(parsed.protocol)) continue;
    if (EMBED_IFRAME_HOSTS.some((d) => isHostMatch(parsed.hostname, d))) {
      addCandidate({ kind: "embed", source: "iframe", src: parsed.toString() });
    }
  }

  const socialVideo = classifySocialVideoUrl(pageUrl);
  const bodyTextLen = (doc.body?.textContent || "").trim().length;
  const hasPageText = bodyTextLen >= 200;
  const hasMedia = candidates.length > 0 || Boolean(socialVideo);

  return {
    hasPageText,
    hasMedia,
    offersPageVsMediaChoice: hasPageText && hasMedia,
    choices: hasMedia
      ? hasPageText
        ? ["page", "media"]
        : ["media"]
      : ["page"],
    socialVideo,
    mediaCandidates: candidates,
  };
}

export function pairKeyframesWithTranscript(
  keyframes,
  transcriptSegments,
  { windowSeconds = 15 } = {},
) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) {
    return { slides: [], markdown: "" };
  }
  const segments = Array.isArray(transcriptSegments) ? transcriptSegments : [];
  const halfWindow = Math.max(1, windowSeconds / 2);

  const slides = keyframes
    .map((kf) => {
      const ts = Math.max(0, Number(kf?.timestamp ?? 0));
      const matchedText = segments
        .filter((seg) => {
          const start = Number(seg?.start ?? 0);
          return start >= ts - halfWindow && start <= ts + halfWindow;
        })
        .map((seg) => String(seg.text || "").trim())
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      return {
        timestamp: ts,
        timestampLabel: formatSecondsAsTimestamp(ts),
        seekSeconds: Math.floor(ts),
        imageDataUrl: kf?.imageDataUrl || null,
        caption: matchedText,
      };
    })
    .sort((a, b) => a.timestamp - b.timestamp);

  const lines = ["## Video Slides"];
  for (const slide of slides) {
    const label = `[${slide.timestampLabel}](#seek=${slide.seekSeconds})`;
    lines.push(slide.caption ? `- ${label} ${slide.caption}` : `- ${label}`);
  }

  return {
    slides,
    markdown: lines.join("\n"),
  };
}

export async function resolveSocialVideoDownloadTranscribe(
  target,
  { resolveMediaUrlFn, downloadAndTranscribeFn } = {},
) {
  const classified =
    typeof target === "string" ? classifySocialVideoUrl(target) : target;
  if (!classified) return null;

  const mediaUrl =
    typeof resolveMediaUrlFn === "function"
      ? await resolveMediaUrlFn(classified)
      : classified.mediaUrl || classified.url;

  if (!mediaUrl || typeof downloadAndTranscribeFn !== "function") {
    return null;
  }

  const transcript = await downloadAndTranscribeFn(mediaUrl, classified);
  if (!transcript || !String(transcript).trim()) return null;

  return {
    kind: classified.kind,
    url: classified.url,
    mediaUrl,
    transcript: String(transcript).trim(),
  };
}
