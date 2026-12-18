export function timestampToSeconds(ts) {
  return ts.split(":").reduce((acc, n) => acc * 60 + Number(n), 0);
}

export function formatSecondsAsTimestamp(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Jump-link template (`${base}${seconds}${suffix}`) for a YouTube or Bilibili
// video URL, or null when the URL is not a recognized video page.
export function videoLinkParts(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, "");
  if (host === "bilibili.com" || host.endsWith(".bilibili.com")) {
    u.searchParams.delete("t");
    const query = u.searchParams.toString();
    const path = `${u.origin}${u.pathname}`;
    return { base: query ? `${path}?${query}&t=` : `${path}?t=`, suffix: "" };
  }
  let videoId = null;
  if (host === "youtu.be") {
    videoId = u.pathname.slice(1).split("/")[0];
  } else if (host === "youtube.com" || host.endsWith(".youtube.com")) {
    if (u.pathname.startsWith("/shorts/")) videoId = u.pathname.split("/")[2];
    else if (u.pathname === "/watch") videoId = u.searchParams.get("v");
  }
  return videoId
    ? { base: `https://www.youtube.com/watch?v=${videoId}&t=`, suffix: "s" }
    : null;
}

// A [M:SS] / [H:MM:SS] transcript marker not already followed by a link.
const MARKER_RE = /\[(?:\d{1,2}:)?[0-5]?\d:[0-5]\d\](?!\()/g;

// Turn transcript markers cited in a model answer into jump links to that
// moment of the video. Text on non-video pages is returned unchanged.
export function linkifyTimestamps(text, url) {
  const parts = videoLinkParts(url);
  if (!parts || typeof text !== "string") return text;
  return text.replace(
    MARKER_RE,
    (marker) =>
      `${marker}(${parts.base}${timestampToSeconds(marker.slice(1, -1))}${parts.suffix})`,
  );
}

// Seconds to seek to when `href` is a jump link into the video open at
// `tabUrl`, or null when it points anywhere else.
export function seekSecondsFor(href, tabUrl) {
  const parts = videoLinkParts(tabUrl);
  if (!parts || typeof href !== "string" || !href.startsWith(parts.base))
    return null;
  const match = href
    .slice(parts.base.length)
    .match(parts.suffix ? /^(\d+)s$/ : /^(\d+)$/);
  return match ? Number(match[1]) : null;
}

// Injected into the video tab via chrome.scripting.executeScript, so it must
// stay self-contained. Returns false when the page has no player to seek.
export function seekVideoInPage(seconds) {
  const video =
    document.querySelector("video.html5-main-video") ||
    document.querySelector("video");
  if (!video) return false;
  video.currentTime = seconds;
  video.play()?.catch(() => {});
  return true;
}
