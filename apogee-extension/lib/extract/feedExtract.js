import { tryParseUrl } from "../util/url.js";
import { formatSecondsAsTimestamp } from "../summarize/timestamps.js";

export const MAX_FEED_BYTES = 5 * 1024 * 1024;
export const MAX_FEED_ITEMS = 500;
export const MAX_FEED_TRANSCRIPT_CHARS = 500 * 1024;
const TRANSCRIPT_SEGMENT_INTERVAL_S = 30;

function decodeXmlEntities(text) {
  return String(text ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      const code = parseInt(n, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : _;
    })
    .replace(/&amp;/g, "&");
}

// Sanitizing runs to a fixpoint: one pass can expose a new tag from nested
// input like "<<script>script>", and end tags may carry whitespace or junk
// attributes ("</script >", "</script\t\n bar>"), so a single pass with a
// strict closing pattern leaves markup behind.
function stripHtmlTags(html) {
  let text = decodeXmlEntities(html);
  let previous;
  do {
    previous = text;
    text = text
      .replace(/<script(?:\s[^<>]*)?>[\s\S]*?<\/script(?:\s[^<>]*)?>/gi, " ")
      .replace(/<style(?:\s[^<>]*)?>[\s\S]*?<\/style(?:\s[^<>]*)?>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|blockquote)\s*>/gi, "\n")
      .replace(/<[^<>]+>/g, " ");
  } while (text !== previous);
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseAttributes(attrString) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const match of attrString.matchAll(re)) {
    attrs[match[1].toLowerCase()] = decodeXmlEntities(
      match[2] !== undefined ? match[2] : match[3],
    );
  }
  return attrs;
}

function extractTagText(block, tagNames) {
  for (const name of tagNames) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
      `<${escaped}(?:\\s[^<>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
      "i",
    );
    const match = block.match(re);
    if (match) {
      return decodeXmlEntities(match[1]).trim();
    }
  }
  return "";
}

function extractAllSelfOrOpenTags(block, tagPattern) {
  const re = new RegExp(`<(${tagPattern})([^<>]*?)(?:\\/?>)`, "gi");
  const results = [];
  for (const match of block.matchAll(re)) {
    results.push({
      tag: match[1].toLowerCase(),
      attrs: parseAttributes(match[2] || ""),
    });
  }
  return results;
}

function extractAtomLink(block, relTarget = "alternate") {
  const links = extractAllSelfOrOpenTags(block, "link");
  for (const { attrs } of links) {
    const rel = (attrs.rel || "alternate").toLowerCase();
    if (rel === relTarget && attrs.href) return attrs.href;
  }
  return "";
}

function parseTranscriptTags(block, baseUrl) {
  const tags = extractAllSelfOrOpenTags(
    block,
    "[a-z0-9_-]+:transcript|transcript",
  );
  const transcripts = [];
  for (const { attrs } of tags) {
    if (!attrs.url) continue;
    const parsed = tryParseUrl(attrs.url, baseUrl);
    if (!parsed || !/^https?:$/i.test(parsed.protocol)) continue;
    transcripts.push({
      url: parsed.toString(),
      type: (attrs.type || "").toLowerCase(),
      language: (attrs.language || "").toLowerCase(),
      rel: (attrs.rel || "").toLowerCase(),
    });
  }
  return transcripts;
}

function parseEnclosure(block, isAtom, baseUrl) {
  if (!isAtom) {
    const tags = extractAllSelfOrOpenTags(block, "enclosure");
    for (const { attrs } of tags) {
      if (!attrs.url) continue;
      const parsed = tryParseUrl(attrs.url, baseUrl);
      if (!parsed || !/^https?:$/i.test(parsed.protocol)) continue;
      return {
        url: parsed.toString(),
        type: (attrs.type || "").toLowerCase(),
        length: attrs.length ? Number(attrs.length) || 0 : 0,
      };
    }
    return null;
  }
  const links = extractAllSelfOrOpenTags(block, "link");
  for (const { attrs } of links) {
    if ((attrs.rel || "").toLowerCase() === "enclosure" && attrs.href) {
      const parsed = tryParseUrl(attrs.href, baseUrl);
      if (!parsed || !/^https?:$/i.test(parsed.protocol)) continue;
      return {
        url: parsed.toString(),
        type: (attrs.type || "").toLowerCase(),
        length: attrs.length ? Number(attrs.length) || 0 : 0,
      };
    }
  }
  return null;
}

export function isFeedXml(text) {
  if (typeof text !== "string" || !text.trim()) return false;
  const head = text.slice(0, 4096);
  return /<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(head);
}

export function parseFeedXml(xmlText, baseUrl = "https://example.invalid/") {
  if (typeof xmlText !== "string" || !xmlText.trim()) {
    return null;
  }
  const bounded =
    xmlText.length > MAX_FEED_BYTES
      ? xmlText.slice(0, MAX_FEED_BYTES)
      : xmlText;

  const isAtom = /<feed(?:\s|>)/i.test(bounded.slice(0, 4096));
  const isRss = /<(?:rss|rdf:RDF)(?:\s|>)/i.test(bounded.slice(0, 4096));
  if (!isAtom && !isRss) return null;

  const itemTag = isAtom ? "entry" : "item";
  const itemRe = new RegExp(
    `<${itemTag}(?:\\s[^<>]*)?>([\\s\\S]*?)<\\/${itemTag}>`,
    "gi",
  );

  const firstItemMatch = bounded.match(new RegExp(`<${itemTag}(?:\\s|>)`, "i"));
  const headerBlock = firstItemMatch
    ? bounded.slice(0, firstItemMatch.index)
    : bounded;

  const feedTitle = stripHtmlTags(extractTagText(headerBlock, ["title"]));
  const feedLink = isAtom
    ? extractAtomLink(headerBlock, "alternate")
    : extractTagText(headerBlock, ["link"]);
  const feedDescription = stripHtmlTags(
    extractTagText(headerBlock, ["description", "subtitle", "itunes:summary"]),
  );

  const episodes = [];
  for (const match of bounded.matchAll(itemRe)) {
    if (episodes.length >= MAX_FEED_ITEMS) break;
    const block = match[1];
    const title = stripHtmlTags(extractTagText(block, ["title"]));
    const link = isAtom
      ? extractAtomLink(block, "alternate")
      : extractTagText(block, ["link"]);
    const guid = extractTagText(block, ["guid", "id"]);
    const pubDate = extractTagText(block, [
      "pubDate",
      "published",
      "updated",
      "dc:date",
    ]);
    const duration = extractTagText(block, ["itunes:duration", "duration"]);
    const author = stripHtmlTags(
      extractTagText(block, ["itunes:author", "author", "dc:creator"]),
    );
    const rawDescription = extractTagText(block, [
      "content:encoded",
      "content",
      "description",
      "summary",
      "itunes:summary",
    ]);
    const description = stripHtmlTags(rawDescription);
    const enclosure = parseEnclosure(block, isAtom, baseUrl);
    const transcripts = parseTranscriptTags(block, baseUrl);

    episodes.push({
      title,
      link,
      guid,
      pubDate,
      duration,
      author,
      description,
      enclosure,
      transcripts,
    });
  }

  return {
    format: isAtom ? "atom" : "rss",
    title: feedTitle,
    link: feedLink,
    description: feedDescription,
    episodes,
  };
}

// Preserve non-Latin letters (\p{L}) and numbers (\p{N}) while stripping
// punctuation/symbols and normalizing case and compatibility forms.
export function normalizeEpisodeTitle(title) {
  return String(title ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeNormalized(norm) {
  if (!norm) return [];
  return norm.split(" ").filter(Boolean);
}

export function matchFeedEpisode(
  episodes,
  { episodeTitle = "", episodeUrl = "" } = {},
) {
  if (!Array.isArray(episodes) || episodes.length === 0) return null;

  const targetUrl = String(episodeUrl || "")
    .trim()
    .replace(/\/+$/, "");
  if (targetUrl) {
    const byUrl = episodes.find((ep) => {
      const candidates = [ep.link, ep.guid, ep.enclosure?.url]
        .filter(Boolean)
        .map((u) => String(u).trim().replace(/\/+$/, ""));
      return candidates.includes(targetUrl);
    });
    if (byUrl) return byUrl;
  }

  const normQuery = normalizeEpisodeTitle(episodeTitle);
  if (!normQuery) return episodes[0];

  const exact = episodes.find(
    (ep) => normalizeEpisodeTitle(ep.title) === normQuery,
  );
  if (exact) return exact;

  const queryTokens = tokenizeNormalized(normQuery);
  const querySet = new Set(queryTokens);

  let bestEpisode = null;
  let bestScore = 0;

  for (const ep of episodes) {
    const normEp = normalizeEpisodeTitle(ep.title);
    if (!normEp) continue;

    if (
      normQuery.length >= 4 &&
      (normEp.includes(normQuery) || normQuery.includes(normEp))
    ) {
      const lenRatio =
        Math.min(normEp.length, normQuery.length) /
        Math.max(normEp.length, normQuery.length);
      const score = 0.75 + 0.25 * lenRatio;
      if (score > bestScore) {
        bestScore = score;
        bestEpisode = ep;
      }
      continue;
    }

    const epTokens = tokenizeNormalized(normEp);
    if (epTokens.length === 0 || querySet.size === 0) continue;
    const epSet = new Set(epTokens);
    let overlap = 0;
    for (const tok of querySet) {
      if (epSet.has(tok)) overlap++;
    }
    const union = new Set([...querySet, ...epSet]).size;
    const jaccard = union > 0 ? overlap / union : 0;
    if (jaccard > bestScore) {
      bestScore = jaccard;
      bestEpisode = ep;
    }
  }

  return bestScore >= 0.5 ? bestEpisode : null;
}

function parseTimestampToSeconds(ts) {
  const clean = String(ts || "")
    .trim()
    .replace(",", ".");
  const parts = clean.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

function markTranscriptSegments(segments, interval) {
  let lastMarked = -Infinity;
  const parts = [];
  for (const seg of segments) {
    if (seg.start - lastMarked >= interval) {
      parts.push(`[${formatSecondsAsTimestamp(seg.start)}]`);
      lastMarked = seg.start;
    }
    parts.push(seg.text);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function parseVttOrSrt(raw) {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const segments = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const arrowMatch = line.match(
      /^(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}\s*-->\s*(\d{1,2}:)?\d{2}:\d{2}[.,]\d{3}/,
    );
    if (!arrowMatch) {
      i++;
      continue;
    }
    const startRaw = line.split("-->")[0].trim();
    const start = parseTimestampToSeconds(startRaw);
    i++;
    const textLines = [];
    while (i < lines.length && lines[i].trim() !== "") {
      const cleaned = stripHtmlTags(
        lines[i].replace(/<v\s([^<>]+)>/gi, "$1: "),
      );
      if (cleaned) textLines.push(cleaned);
      i++;
    }
    if (textLines.length) {
      segments.push({ start, text: textLines.join(" ") });
    }
  }
  if (!segments.length) return "";
  return markTranscriptSegments(segments, TRANSCRIPT_SEGMENT_INTERVAL_S);
}

function parseJsonTranscript(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return "";
  }
  const items = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.segments)
      ? parsed.segments
      : [];
  const segments = [];
  for (const item of items) {
    const text = stripHtmlTags(String(item?.body ?? item?.text ?? ""));
    if (!text) continue;
    const start = Number(item?.startTime ?? item?.start ?? 0);
    const speaker = item?.speaker
      ? `${stripHtmlTags(String(item.speaker))}: `
      : "";
    segments.push({
      start: Number.isFinite(start) ? start : 0,
      text: `${speaker}${text}`,
    });
  }
  if (!segments.length) return "";
  return markTranscriptSegments(segments, TRANSCRIPT_SEGMENT_INTERVAL_S);
}

export function parseTranscriptContent(raw, contentType = "", url = "") {
  if (typeof raw !== "string" || !raw.trim()) return "";
  const bounded =
    raw.length > MAX_FEED_TRANSCRIPT_CHARS
      ? raw.slice(0, MAX_FEED_TRANSCRIPT_CHARS)
      : raw;
  const type = String(contentType || "").toLowerCase();
  const lowerUrl = String(url || "").toLowerCase();

  if (
    type.includes("json") ||
    lowerUrl.endsWith(".json") ||
    bounded.trimStart().startsWith("{")
  ) {
    const jsonText = parseJsonTranscript(bounded);
    if (jsonText) return jsonText;
  }

  if (
    type.includes("vtt") ||
    type.includes("srt") ||
    type.includes("subrip") ||
    lowerUrl.endsWith(".vtt") ||
    lowerUrl.endsWith(".srt") ||
    /^WEBVTT/i.test(bounded.trimStart()) ||
    /\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{2}:\d{2}[.,]\d{3}/.test(bounded)
  ) {
    const cueText = parseVttOrSrt(bounded);
    if (cueText) return cueText;
  }

  if (type.includes("html") || /<(?:p|div|body|html)\b/i.test(bounded)) {
    return stripHtmlTags(bounded);
  }

  // Plain text can still carry markup ("<script>" does not match the HTML
  // probe above), so the same sanitizer runs before the text is returned.
  return stripHtmlTags(bounded).replace(/\s+/g, " ");
}

const MAX_SPEAKER_NAME_CHARS = 100;

// Names from VTT <v Name> and JSON "speaker", spelled as they appear in the
// parsed text. Export splits the transcript on these.
function transcriptSpeakerNames(raw) {
  const bounded = String(raw).slice(0, MAX_FEED_TRANSCRIPT_CHARS);
  // One \s and no "<" in the name: each tag is scanned once, not to the end.
  const names = Array.from(bounded.matchAll(/<v\s([^<>]+)>/gi), (m) => m[1]);
  try {
    const parsed = JSON.parse(bounded);
    for (const item of parsed?.segments ?? parsed) {
      if (item?.speaker) names.push(String(item.speaker));
    }
  } catch {
    // Not JSON: the <v> names are all there is.
  }
  const clean = names
    // Dropped before cleaning: a huge name stalls stripHtmlTags, and makes the
    // export's split pattern too large to compile.
    .filter((name) => name.trim().length <= MAX_SPEAKER_NAME_CHARS)
    .map((name) => stripHtmlTags(name).replace(/\s+/g, " ").trim());
  // Capped: a hostile feed could name every cue differently.
  return [...new Set(clean.filter(Boolean))].slice(0, 50);
}

function transcriptPreferenceScore(transcript) {
  const type = transcript.type || "";
  const url = transcript.url.toLowerCase();
  if (type.includes("json") || url.endsWith(".json")) return 4;
  if (type.includes("vtt") || url.endsWith(".vtt")) return 3;
  if (type.includes("srt") || type.includes("subrip") || url.endsWith(".srt"))
    return 2;
  if (type.includes("plain") || url.endsWith(".txt")) return 1;
  return 0;
}

export async function resolveFeedEpisodeContent(
  feedXml,
  {
    episodeTitle = "",
    episodeUrl = "",
    baseUrl = "https://example.invalid/",
    fetchTextFn,
    transcribeMediaFn,
  } = {},
) {
  const feed = parseFeedXml(feedXml, baseUrl);
  if (!feed || feed.episodes.length === 0) return null;

  const episode = matchFeedEpisode(feed.episodes, {
    episodeTitle,
    episodeUrl,
  });
  if (!episode) return null;

  const orderedTranscripts = [...episode.transcripts].sort(
    (a, b) => transcriptPreferenceScore(b) - transcriptPreferenceScore(a),
  );

  if (typeof fetchTextFn === "function") {
    for (const tr of orderedTranscripts) {
      try {
        const raw = await fetchTextFn(tr.url);
        const parsed = parseTranscriptContent(raw, tr.type, tr.url);
        if (parsed) {
          return {
            title: episode.title || feed.title,
            url: episode.link || feed.link || baseUrl,
            content: formatEpisodeMarkdown(
              feed,
              episode,
              parsed,
              "Published transcript",
            ),
            source: "feed-transcript",
            transcriptSpeakers: transcriptSpeakerNames(raw),
            transcriptType: tr.type || "text",
            episode,
            feed,
          };
        }
      } catch {
        // intent: fall through to next transcript or media transcription
      }
    }
  }

  if (episode.enclosure?.url && typeof transcribeMediaFn === "function") {
    try {
      const transcribed = await transcribeMediaFn(
        episode.enclosure.url,
        episode,
      );
      if (transcribed && String(transcribed).trim()) {
        return {
          title: episode.title || feed.title,
          url: episode.link || feed.link || baseUrl,
          content: formatEpisodeMarkdown(
            feed,
            episode,
            String(transcribed).trim(),
            "Media transcription",
          ),
          source: "media-transcription",
          episode,
          feed,
        };
      }
    } catch {
      // intent: fall through to show notes if transcription fails
    }
  }

  if (episode.description) {
    return {
      title: episode.title || feed.title,
      url: episode.link || feed.link || baseUrl,
      content: formatEpisodeMarkdown(
        feed,
        episode,
        episode.description,
        "Show notes",
      ),
      source: "show-notes",
      episode,
      feed,
    };
  }

  return null;
}

// Production entry point for feed extraction. The content script supplies
// the feed URL (direct feed documents use their own address, episode pages
// use the advertised feed link). `loadText` fetches a URL's text and is
// gated on host permissions by the caller: when it is missing or the feed
// fetch fails or is not feed XML, resolution returns null so the caller can
// fall back to DOM extraction.
export async function resolveFeedRequest(
  { feedUrl = "", episodeTitle = "", episodeUrl = "" } = {},
  { loadText } = {},
) {
  if (typeof loadText !== "function" || !feedUrl) return null;
  const xml = await loadText(feedUrl);
  if (!xml || !isFeedXml(xml)) return null;
  return resolveFeedEpisodeContent(xml, {
    episodeTitle,
    episodeUrl,
    baseUrl: feedUrl,
    fetchTextFn: loadText,
  });
}

function formatEpisodeMarkdown(feed, episode, bodyText, bodyLabel) {
  const lines = [];
  if (episode.title) lines.push(`# ${episode.title}`);
  const meta = [];
  if (feed.title) meta.push(`Podcast/Feed: ${feed.title}`);
  if (episode.author) meta.push(`Author: ${episode.author}`);
  if (episode.pubDate) meta.push(`Published: ${episode.pubDate}`);
  if (episode.duration) meta.push(`Duration: ${episode.duration}`);
  if (meta.length) lines.push(meta.join(" | "));
  lines.push("");
  if (bodyLabel) lines.push(`## ${bodyLabel}`);
  lines.push(bodyText);
  return lines.join("\n").trim();
}
