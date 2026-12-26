// Podcast & RSS/Atom feed extractor (classic-script scope).
// Activates on direct RSS/Atom XML documents or podcast episode pages that
// advertise a feed <link> alongside audio/podcast metadata. Returns null on
// ordinary webpages so Readability handles them unchanged. Episode content
// resolution (published transcript, then show notes) runs in the background
// service worker; this file falls back to DOM extraction when that path is
// unavailable or a host permission is denied.

function isDirectFeedDocument() {
  const ct = (document.contentType || "").toLowerCase();
  if (
    ct.includes("rss+xml") ||
    ct.includes("atom+xml") ||
    ct === "text/xml" ||
    ct === "application/xml"
  ) {
    const rootTag = (document.documentElement?.tagName || "").toLowerCase();
    if (rootTag === "rss" || rootTag === "feed" || rootTag === "rdf:rdf") {
      return true;
    }
  }
  const rootTag = (document.documentElement?.tagName || "").toLowerCase();
  return rootTag === "rss" || rootTag === "feed";
}

function findFeedAlternateUrl() {
  const links = document.querySelectorAll(
    'link[rel~="alternate"][type*="rss"], link[rel~="alternate"][type*="atom"]',
  );
  for (const link of links) {
    const href = link.getAttribute("href");
    if (!href) continue;
    const parsed = tryParseUrl(href, window.location.href);
    if (parsed && /^https?:$/i.test(parsed.protocol)) {
      return parsed.toString();
    }
  }
  return null;
}

function isPodcastEpisodePage() {
  const hasAudio = Boolean(
    document.querySelector(
      "audio, audio source[src], meta[property='og:audio']",
    ),
  );
  const ogType = (
    document
      .querySelector("meta[property='og:type']")
      ?.getAttribute("content") || ""
  ).toLowerCase();
  const hasPodcastMeta =
    ogType.includes("podcast") ||
    ogType.includes("music.song") ||
    Boolean(document.querySelector('link[rel="transcript"]'));
  return hasAudio || hasPodcastMeta;
}

// Asks the service worker to resolve the episode through the feed parser.
// The worker fetches the feed and any published transcripts itself, gated on
// host permissions. Messaging failures and non-ok statuses return null so
// the DOM fallback below keeps working.
async function resolveViaBackground(payload) {
  try {
    const resp = await chrome.runtime.sendMessage({
      target: "service-worker",
      action: "feed-resolve",
      payload,
    });
    if (resp?.status === "ok" && resp.result?.content) return resp.result;
  } catch {
    // intent: background unavailable; DOM fallback below keeps working
  }
  return null;
}

async function extractDirectFeedPage() {
  const resolved = await resolveViaBackground({
    feedUrl: window.location.href,
  });
  if (resolved) {
    return {
      title: resolved.title || document.title || "Feed",
      url: window.location.href,
      content: resolved.content,
      source: resolved.source,
      transcriptSpeakers: resolved.transcriptSpeakers,
      isFeed: true,
    };
  }

  // DOM fallback: lists the latest items without fetching any transcript.
  const root = document.documentElement;
  const isAtom = (root?.tagName || "").toLowerCase() === "feed";
  const itemSelector = isAtom ? "entry" : "channel > item, item";
  const items = Array.from(document.querySelectorAll(itemSelector));
  const feedTitle = (
    document.querySelector(isAtom ? "feed > title" : "channel > title, title")
      ?.textContent ||
    document.title ||
    ""
  ).trim();

  if (items.length === 0) return null;

  const lines = [`# ${feedTitle || "Feed"}`];
  const limit = Math.min(items.length, 20);
  for (let i = 0; i < limit; i++) {
    const item = items[i];
    const title = (
      item.querySelector("title")?.textContent || `Item ${i + 1}`
    ).trim();
    const pubDate = (
      item.querySelector("pubDate, published, updated")?.textContent || ""
    ).trim();
    const desc = (
      item.querySelector("description, summary, content")?.textContent || ""
    )
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 600);
    const transcriptEl = item.querySelector("transcript");
    const transcriptUrl = transcriptEl?.getAttribute("url") || "";
    const enclosureUrl =
      item.querySelector("enclosure")?.getAttribute("url") || "";

    lines.push(`\n## ${title}`);
    if (pubDate) lines.push(`Published: ${pubDate}`);
    if (transcriptUrl) lines.push(`Transcript: ${transcriptUrl}`);
    if (enclosureUrl) lines.push(`Media: ${enclosureUrl}`);
    if (desc) lines.push(desc);
  }

  return {
    title: feedTitle || document.title || "Feed",
    url: window.location.href,
    content: lines.join("\n").trim(),
    isFeed: true,
  };
}

async function extractPodcastEpisodePage(feedUrl) {
  const title = (
    document
      .querySelector("meta[property='og:title']")
      ?.getAttribute("content") ||
    document.querySelector("h1")?.textContent ||
    document.title ||
    ""
  ).trim();

  const resolved = await resolveViaBackground({
    feedUrl,
    episodeTitle: title,
    episodeUrl: window.location.href,
  });
  if (resolved) {
    return {
      title: resolved.title || title || document.title,
      url: window.location.href,
      content: resolved.content,
      source: resolved.source,
      transcriptSpeakers: resolved.transcriptSpeakers,
      feedUrl,
      isPodcast: true,
    };
  }

  // DOM fallback: page text plus the media URL, without a feed fetch.
  const audioSrc =
    document.querySelector("audio")?.getAttribute("src") ||
    document.querySelector("audio source")?.getAttribute("src") ||
    document
      .querySelector("meta[property='og:audio']")
      ?.getAttribute("content") ||
    "";

  const lines = [`# ${title || "Podcast Episode"}`];
  lines.push(`Feed: ${feedUrl}`);
  if (audioSrc) {
    const resolvedUrl = tryParseUrl(audioSrc, window.location.href);
    if (resolvedUrl) lines.push(`Media: ${resolvedUrl.toString()}`);
  }

  const bodyText = (
    document.querySelector("article, main")?.innerText ||
    document.body?.innerText ||
    ""
  )
    .replace(/\s+/g, " ")
    .trim();
  if (bodyText) {
    lines.push("", bodyText.slice(0, 12000));
  }

  return {
    title: title || document.title,
    url: window.location.href,
    content: lines.join("\n").trim(),
    feedUrl,
    isPodcast: true,
  };
}

async function extractFeed() {
  if (isDirectFeedDocument()) {
    return extractDirectFeedPage();
  }

  const feedUrl = findFeedAlternateUrl();
  if (!feedUrl || !isPodcastEpisodePage()) {
    return null;
  }

  return extractPodcastEpisodePage(feedUrl);
}
