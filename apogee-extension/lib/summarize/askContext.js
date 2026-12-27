import { isVideoType } from "../constants.js";
import { MAX_PASTED_CHARS } from "../extract/fileLimits.js";

export const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_ANSWER_CHARS = 4000;
const TRUNCATION_NOTE = "\n[...source truncated...]";

function matchesTabUrl(pageData, tab) {
  if (!pageData?.url || !tab?.url) return true;
  return pageData.url === tab.url;
}

function isPinnedContext(pageData, tab) {
  if (!pageData?.content) return false;
  if (pageData.isExtractedFile || pageData.type === "selection") return true;
  if (isVideoType(pageData.type) || pageData.type === "media") {
    return matchesTabUrl(pageData, tab);
  }
  return false;
}

/**
 * Resolves the source pageData to use for a follow-up question, keeping the
 * summarized video or extracted file context intact when it belongs to the
 * active tab or uploaded/selected input.
 */
export async function resolveAskPageData({
  tab,
  currentPageData = null,
  currentSummaryText = "",
  getPageDataFn = null,
} = {}) {
  const hasStoredSummary = Boolean(String(currentSummaryText || "").trim());

  if (hasStoredSummary && isPinnedContext(currentPageData, tab)) {
    return currentPageData;
  }

  let pageData = null;
  if (typeof getPageDataFn === "function" && tab) {
    try {
      pageData = await getPageDataFn(tab);
    } catch {
      pageData = null;
    }
  }

  if (pageData?.content) {
    return pageData;
  }
  if (currentPageData?.content && matchesTabUrl(currentPageData, tab)) {
    return currentPageData;
  }

  return {
    title:
      (matchesTabUrl(currentPageData, tab) && currentPageData?.title) ||
      tab?.title ||
      "",
    url: tab?.url || currentPageData?.url || "",
    content:
      (matchesTabUrl(currentPageData, tab) && currentSummaryText) ||
      "No page context is available. Answer the user's question using general knowledge.",
  };
}

function formatHistoryTurns(turns) {
  return turns
    .map((turn) => {
      const answer = String(turn.answer);
      const bounded =
        answer.length > MAX_HISTORY_ANSWER_CHARS
          ? `${answer.slice(0, MAX_HISTORY_ANSWER_CHARS).trimEnd()}…`
          : answer;
      return `Q: ${turn.question}\nA: ${bounded}`;
    })
    .join("\n\n");
}

/**
 * Builds combined context for follow-up questions containing the stored
 * summary, recent multi-turn Q&A history, and the original source/transcript,
 * bounded to maxChars so remote generation payloads remain valid.
 */
export function buildFollowupContext({
  sourceContent = "",
  currentSummaryText = "",
  conversationHistory = [],
  maxChars = MAX_PASTED_CHARS,
} = {}) {
  const summary = String(currentSummaryText || "").trim();
  const source = String(sourceContent || "").trim();
  const turns = Array.isArray(conversationHistory)
    ? conversationHistory
        .filter((turn) => turn?.question && turn?.answer)
        .slice(-MAX_HISTORY_TURNS)
    : [];

  if (!summary && turns.length === 0) {
    return source.length > maxChars ? source.slice(0, maxChars) : source;
  }

  const sections = [];
  if (summary) {
    const header = "## Summary\n";
    const room = Math.max(0, maxChars - header.length);
    sections.push(`${header}${summary.slice(0, room)}`);
  }

  let used = sections.join("\n\n").length;
  const keptTurns = [...turns];
  while (keptTurns.length > 0) {
    const block = `## Previous Q&A\n${formatHistoryTurns(keptTurns)}`;
    const sep = sections.length > 0 ? 2 : 0;
    if (used + sep + block.length <= maxChars) {
      sections.push(block);
      used += sep + block.length;
      break;
    }
    keptTurns.shift();
  }

  if (source && source !== summary) {
    const header = "## Source Content\n";
    const sep = sections.length > 0 ? 2 : 0;
    const room = maxChars - used - sep - header.length;
    if (room > 0) {
      const body =
        source.length <= room
          ? source
          : room > TRUNCATION_NOTE.length
            ? `${source.slice(0, room - TRUNCATION_NOTE.length).trimEnd()}${TRUNCATION_NOTE}`
            : source.slice(0, room);
      sections.push(`${header}${body}`);
    }
  }

  return sections.join("\n\n");
}
