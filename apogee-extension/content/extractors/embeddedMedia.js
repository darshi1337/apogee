// Embedded media detection and social video helper (classic-script scope).
// Detects <video>, <audio>, OG/Twitter media metadata, common iframe embeds,
// and tweet videos, broadcasts, and Loom shares.

const EMBED_IFRAME_DOMAINS = [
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

function matchesEmbedDomain(hostname, domain) {
  const h = (hostname || "").toLowerCase();
  return h === domain || h.endsWith(`.${domain}`);
}

function detectEmbeddedMediaOnPage() {
  const candidates = [];
  const seen = new Set();

  const pushCandidate = (kind, source, rawSrc) => {
    const parsed = tryParseUrl(rawSrc, window.location.href);
    if (!parsed || !/^https?:$/i.test(parsed.protocol)) return;
    const key = `${kind}:${parsed.toString()}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ kind, source, src: parsed.toString() });
  };

  for (const el of document.querySelectorAll("video")) {
    const src =
      el.getAttribute("src") ||
      el.querySelector("source[src]")?.getAttribute("src");
    if (src) pushCandidate("video", "tag", src);
  }

  for (const el of document.querySelectorAll("audio")) {
    const src =
      el.getAttribute("src") ||
      el.querySelector("source[src]")?.getAttribute("src");
    if (src) pushCandidate("audio", "tag", src);
  }

  for (const [selector, kind] of [
    ['meta[property="og:video"]', "video"],
    ['meta[property="og:video:url"]', "video"],
    ['meta[property="og:video:secure_url"]', "video"],
    ['meta[property="og:audio"]', "audio"],
    ['meta[name="twitter:player:stream"]', "video"],
  ]) {
    for (const meta of document.querySelectorAll(selector)) {
      const content = meta.getAttribute("content");
      if (content) pushCandidate(kind, "metadata", content);
    }
  }

  for (const iframe of document.querySelectorAll("iframe[src]")) {
    const parsed = tryParseUrl(
      iframe.getAttribute("src"),
      window.location.href,
    );
    if (!parsed || !/^https?:$/i.test(parsed.protocol)) continue;
    if (
      EMBED_IFRAME_DOMAINS.some((d) => matchesEmbedDomain(parsed.hostname, d))
    ) {
      pushCandidate("embed", "iframe", parsed.toString());
    }
  }

  return candidates;
}

function detectSocialVideoPage() {
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname;
  const isHost = (d) => host === d || host.endsWith(`.${d}`);

  if (isHost("loom.com") && /^\/(share|embed)\/[a-zA-Z0-9_-]+/i.test(path)) {
    return { kind: "loom-share", url: window.location.href };
  }

  if (isHost("x.com") || isHost("twitter.com")) {
    if (/^\/i\/broadcasts\/[a-zA-Z0-9_-]+/i.test(path)) {
      return { kind: "broadcast", url: window.location.href };
    }
    if (/^\/[^/]+\/status\/\d+/i.test(path)) {
      const hasVideo = Boolean(
        document.querySelector(
          'video, meta[property="og:video"], meta[name="twitter:player:stream"]',
        ),
      );
      if (hasVideo) {
        return { kind: "tweet-video", url: window.location.href };
      }
    }
  }

  return null;
}

async function extractSocialVideo() {
  const social = detectSocialVideoPage();
  if (!social) return null;

  const mediaCandidates = detectEmbeddedMediaOnPage();
  const title = (
    document
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content") ||
    document.title ||
    ""
  ).trim();
  const description = (
    document
      .querySelector('meta[property="og:description"]')
      ?.getAttribute("content") ||
    document.querySelector("article, main")?.innerText ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim();

  const lines = [`# ${title || "Social Video"}`];
  lines.push(`Type: ${social.kind} | Source: ${social.url}`);
  if (mediaCandidates.length > 0) {
    lines.push(`Media: ${mediaCandidates[0].src}`);
  }
  if (description) {
    lines.push("", description.slice(0, 8000));
  }

  return {
    title: title || document.title,
    url: window.location.href,
    content: lines.join("\n").trim(),
    socialVideo: social,
    mediaUrl: mediaCandidates[0]?.src || social.url,
    mediaCandidates,
    requiresDownloadAndTranscribe: true,
  };
}
