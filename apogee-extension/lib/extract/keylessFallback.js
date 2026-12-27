import { UserFacingError } from "../util/userError.js";
import { tryParseUrl } from "../util/url.js";

export const KEYLESS_FALLBACK_PROVIDER = "r.jina.ai";
export const KEYLESS_FALLBACK_ORIGIN = `https://${KEYLESS_FALLBACK_PROVIDER}`;
export const KEYLESS_FALLBACK_HOST_PATTERN = `${KEYLESS_FALLBACK_ORIGIN}/*`;
const MAX_FALLBACK_CHARS = 2 * 1024 * 1024;
const MAX_FALLBACK_BYTES = MAX_FALLBACK_CHARS * 4;
const FALLBACK_TIMEOUT_MS = 15000;

function isPrivateIpv4Octets(a, b) {
  return (
    a === 0 ||
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isPrivateOrLocalHostname(hostname) {
  const host = hostname
    .toLowerCase()
    .replace(/\.+$/, "")
    .replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "127.0.0.1" ||
    host === "::" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, a, b] = ipv4.map(Number);
    return isPrivateIpv4Octets(a, b);
  }

  // IPv6 unique local (fc00::/7) and link-local (fe80::/10).
  if (host.includes(":")) {
    if (/^(fc|fd)[0-9a-f]{2}:/.test(host) || /^fe[89ab][0-9a-f]:/.test(host)) {
      return true;
    }
    const mappedDotted = host.match(
      /^::ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/,
    );
    if (mappedDotted) {
      const [, a, b] = mappedDotted.map(Number);
      return isPrivateIpv4Octets(a, b);
    }
    const mappedHex = host.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const a = (hi >> 8) & 0xff;
      const b = hi & 0xff;
      return isPrivateIpv4Octets(a, b);
    }
  }

  return false;
}

export function normalizeKeylessFallbackUrl(url) {
  const parsed = tryParseUrl(url);
  if (!parsed) return null;
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return null;
  }
  parsed.hash = "";
  return parsed.href;
}

export function isKeylessFallbackEligibleUrl(url) {
  return normalizeKeylessFallbackUrl(url) !== null;
}

async function readBoundedText(response, maxChars, maxBytes) {
  const contentLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new UserFacingError(
      `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) returned a response that is too large.`,
    );
  }
  if (!response.body?.getReader) {
    return String(await response.text()).slice(0, maxChars);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let text = "";
  try {
    while (text.length < maxChars) {
      const { value, done } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new UserFacingError(
          `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) returned a response that is too large.`,
        );
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return text.slice(0, maxChars);
  } finally {
    reader.releaseLock();
  }
}

function parseJinaResponse(rawText, fallbackUrl) {
  const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
  const title = titleMatch
    ? titleMatch[1].trim()
    : tryParseUrl(fallbackUrl)?.hostname || fallbackUrl;
  const markerMatch = rawText.match(/(?:^|\n)Markdown Content:(?:\r?\n|$)/);
  const content = markerMatch
    ? rawText.slice(markerMatch.index + markerMatch[0].length).trim()
    : rawText;
  return { title, content };
}

export async function fetchKeylessFallbackPage(
  url,
  { fetchFn = null, signal = null } = {},
) {
  const normalizedUrl = normalizeKeylessFallbackUrl(url);
  if (!normalizedUrl) {
    throw new UserFacingError(
      "Third-party fallback is only available for public http(s) pages without credentials.",
    );
  }
  const doFetch = fetchFn || ((...args) => fetch(...args));
  const endpoint = `${KEYLESS_FALLBACK_ORIGIN}/${normalizedUrl}`;
  let response;
  try {
    response = await doFetch(endpoint, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "text/plain" },
      signal: signal || AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
    });
  } catch (error) {
    throw new UserFacingError(
      `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) could not reach this page.`,
      { cause: error },
    );
  }
  if (!response?.ok) {
    throw new UserFacingError(
      `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) failed (HTTP ${response?.status || "error"}).`,
    );
  }
  const rawText = (
    await readBoundedText(response, MAX_FALLBACK_CHARS, MAX_FALLBACK_BYTES)
  ).trim();
  const { title, content } = parseJinaResponse(rawText, normalizedUrl);
  if (!content) {
    throw new UserFacingError(
      `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) returned no readable text.`,
    );
  }

  const disclosure = `Fetched via third-party keyless reader (${KEYLESS_FALLBACK_PROVIDER}) after direct extraction failed.`;

  return {
    type: "article",
    title,
    url: normalizedUrl,
    content,
    extractedViaThirdParty: true,
    fallbackProvider: KEYLESS_FALLBACK_PROVIDER,
    disclosure,
  };
}
