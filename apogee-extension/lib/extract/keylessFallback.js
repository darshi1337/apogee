import { UserFacingError } from "../util/userError.js";
import { tryParseUrl } from "../util/url.js";

export const KEYLESS_FALLBACK_PROVIDER = "r.jina.ai";
export const KEYLESS_FALLBACK_ORIGIN = `https://${KEYLESS_FALLBACK_PROVIDER}`;
const MAX_FALLBACK_CHARS = 2 * 1024 * 1024;
const FALLBACK_TIMEOUT_MS = 15000;

function isPrivateOrLocalHostname(hostname) {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [, a, b] = ipv4.map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function isKeylessFallbackEligibleUrl(url) {
  const parsed = tryParseUrl(url);
  if (!parsed) return false;
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return false;
  }
  return !isPrivateOrLocalHostname(parsed.hostname);
}

export async function fetchKeylessFallbackPage(
  url,
  { fetchFn = null, signal = null } = {},
) {
  if (!isKeylessFallbackEligibleUrl(url)) {
    throw new UserFacingError(
      "Third-party fallback is only available for public http(s) pages.",
    );
  }
  const doFetch = fetchFn || ((...args) => fetch(...args));
  const endpoint = `${KEYLESS_FALLBACK_ORIGIN}/${url}`;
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
  const rawText = String(await response.text())
    .slice(0, MAX_FALLBACK_CHARS)
    .trim();
  if (!rawText) {
    throw new UserFacingError(
      `Third-party fallback (${KEYLESS_FALLBACK_PROVIDER}) returned no readable text.`,
    );
  }

  const titleMatch = rawText.match(/^Title:\s*(.+)$/m);
  const title = titleMatch
    ? titleMatch[1].trim()
    : tryParseUrl(url)?.hostname || url;
  const disclosure = `Fetched via third-party keyless reader (${KEYLESS_FALLBACK_PROVIDER}) after direct extraction failed.`;

  return {
    type: "article",
    title,
    url,
    content: rawText,
    extractedViaThirdParty: true,
    fallbackProvider: KEYLESS_FALLBACK_PROVIDER,
    disclosure,
  };
}
