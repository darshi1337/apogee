function detectChinesePodcastPlatform(hostname) {
  const host = String(hostname || "").toLowerCase();
  if (host === "xiaoyuzhoufm.com" || host.endsWith(".xiaoyuzhoufm.com")) {
    return "Xiaoyuzhou";
  }
  if (host === "himalaya.com" || host.endsWith(".himalaya.com")) {
    return "Himalaya";
  }
  if (host === "qingting.fm" || host.endsWith(".qingting.fm")) {
    return "Qingting FM";
  }
  if (host === "ximalaya.com" || host.endsWith(".ximalaya.com")) {
    return "Ximalaya";
  }
  return "";
}

function stripHtmlTags(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractXiaoyuzhouEpisode(nextData) {
  const episode =
    nextData?.props?.pageProps?.episode ||
    nextData?.props?.pageProps?.initialState?.episode ||
    null;
  if (!episode) return null;
  return {
    title: episode.title || "",
    show: episode.podcast?.title || "",
    description: stripHtmlTags(episode.shownotes || episode.description || ""),
    audioUrl:
      episode.media?.source?.url ||
      episode.enclosure?.url ||
      episode.audioUrl ||
      "",
    durationSeconds: Number(episode.duration) || 0,
  };
}

function extractFromJsonLd(jsonLdList) {
  for (const item of jsonLdList || []) {
    if (!item || typeof item !== "object") continue;
    const type = String(item["@type"] || "").toLowerCase();
    if (
      type === "podcastepisode" ||
      type === "audioobject" ||
      type === "episode"
    ) {
      return {
        title: item.name || item.headline || "",
        show: item.partOfSeries?.name || item.author?.name || "",
        description: stripHtmlTags(item.description || ""),
        audioUrl:
          item.associatedMedia?.contentUrl || item.contentUrl || item.url || "",
        durationSeconds: 0,
      };
    }
  }
  return null;
}

function extractChinesePodcastFromSnapshot({
  url = "",
  hostname = "",
  documentTitle = "",
  meta = {},
  nextData = null,
  jsonLd = [],
  audioSrc = "",
  bodyText = "",
} = {}) {
  const platform = detectChinesePodcastPlatform(hostname);
  if (!platform) return null;

  const xyz =
    platform === "Xiaoyuzhou" ? extractXiaoyuzhouEpisode(nextData) : null;
  const ld = !xyz ? extractFromJsonLd(jsonLd) : null;
  const source = xyz || ld || {};

  const title = (source.title || meta.title || documentTitle || "").trim();
  const show = (source.show || meta.siteName || "").trim();
  const description = (
    source.description ||
    meta.description ||
    bodyText ||
    ""
  ).trim();
  const audioUrl = (source.audioUrl || audioSrc || meta.audio || "").trim();
  const durationSeconds = source.durationSeconds || 0;

  if (!title && !description && !audioUrl) {
    return null;
  }

  let content = `Podcast Episode:\n${title || platform}\n`;
  content += `\nPlatform: ${platform}\n`;
  if (show) content += `Show: ${show}\n`;
  if (durationSeconds > 0) {
    content += `Duration: ${Math.max(1, Math.round(durationSeconds / 60))} min\n`;
  }
  if (audioUrl) content += `Audio URL: ${audioUrl}\n`;
  if (description) content += `\nShow Notes:\n${description}\n`;

  return {
    type: "feed",
    title: title || documentTitle || platform,
    url,
    content: content.trim(),
    audioUrl: audioUrl || undefined,
    durationSeconds,
  };
}

function readMetaContent(names) {
  for (const name of names) {
    const el =
      document.querySelector(`meta[property="${name}"]`) ||
      document.querySelector(`meta[name="${name}"]`);
    const val = el?.getAttribute("content")?.trim();
    if (val) return val;
  }
  return "";
}

async function extractChinesePodcast() {
  const host = location.hostname.toLowerCase();
  if (!detectChinesePodcastPlatform(host)) return null;

  let nextData = null;
  const nextEl = document.getElementById("__NEXT_DATA__");
  if (nextEl?.textContent) {
    try {
      nextData = JSON.parse(nextEl.textContent);
    } catch {
      nextData = null;
    }
  }

  const jsonLd = [];
  for (const script of document.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    try {
      const parsed = JSON.parse(script.textContent || "");
      if (Array.isArray(parsed)) jsonLd.push(...parsed);
      else if (parsed) jsonLd.push(parsed);
    } catch {
      // ignore malformed JSON-LD
    }
  }

  const audioEl = document.querySelector("audio[src], audio source[src]");
  const audioSrc = audioEl?.getAttribute("src") || "";

  return extractChinesePodcastFromSnapshot({
    url: location.href,
    hostname: host,
    documentTitle: document.title,
    meta: {
      title: readMetaContent(["og:title", "twitter:title"]),
      description: readMetaContent(["og:description", "description"]),
      siteName: readMetaContent(["og:site_name"]),
      audio: readMetaContent(["og:audio", "og:audio:secure_url"]),
    },
    nextData,
    jsonLd,
    audioSrc,
    bodyText: (document.body?.innerText || "").slice(0, 8000),
  });
}
