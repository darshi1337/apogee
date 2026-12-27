const MAX_HISTORY_TURNS = 4;

/**
 * Resolves the source pageData to use for a follow-up question, keeping the
 * summarized video or extracted file context intact even when the active tab
 * changes or live tab extraction fails.
 */
export async function resolveAskPageData({
  tab,
  currentPageData = null,
  currentSummaryText = "",
  getPageDataFn = null,
} = {}) {
  const hasStoredSummary = Boolean(String(currentSummaryText || "").trim());
  const hasVideoOrExtractedContext = Boolean(
    currentPageData?.content &&
    (currentPageData.type === "youtube" ||
      currentPageData.isExtractedFile ||
      currentPageData.type === "selection"),
  );

  if (hasStoredSummary && hasVideoOrExtractedContext) {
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
  if (currentPageData?.content) {
    return currentPageData;
  }

  return {
    title: currentPageData?.title || tab?.title || "",
    url: currentPageData?.url || tab?.url || "",
    content:
      currentSummaryText ||
      "No page context is available. Answer the user's question using general knowledge.",
  };
}

/**
 * Builds combined context for follow-up questions containing the stored
 * summary, recent multi-turn Q&A history, and the original source/transcript.
 */
export function buildFollowupContext({
  sourceContent = "",
  currentSummaryText = "",
  conversationHistory = [],
} = {}) {
  const summary = String(currentSummaryText || "").trim();
  const source = String(sourceContent || "").trim();
  const turns = Array.isArray(conversationHistory)
    ? conversationHistory
        .filter((turn) => turn?.question && turn?.answer)
        .slice(-MAX_HISTORY_TURNS)
    : [];

  if (!summary && turns.length === 0) {
    return source;
  }

  const sections = [];
  if (summary) {
    sections.push(`## Summary\n${summary}`);
  }
  if (turns.length > 0) {
    const formatted = turns
      .map((turn) => `Q: ${turn.question}\nA: ${turn.answer}`)
      .join("\n\n");
    sections.push(`## Previous Q&A\n${formatted}`);
  }
  if (source && source !== summary) {
    sections.push(`## Source Content\n${source}`);
  }
  return sections.join("\n\n");
}
