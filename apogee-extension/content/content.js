async function extractPageContent(customExtractors = []) {
  const host = window.location.hostname.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();

  const isHost = (domain) => host === domain || host.endsWith(`.${domain}`);

  const tryExtractor = async (extractor) => {
    try {
      return await extractor();
    } catch (error) {
      console.warn(
        "Apogee extractor failed, falling back:",
        extractor?.name,
        error,
      );
      return null;
    }
  };

  if (pathname.endsWith(".pdf") || document.contentType === "application/pdf") {
    return {
      title: document.title,
      url: window.location.href,
      content: null,
      isPdf: true,
    };
  }

  // Host-gated extractors, tried in order. A null return falls through
  // to the next entry instead of aborting dispatch.
  const hostedExtractors = [
    [["youtube.com", "youtu.be"], extractYoutube],
    [["bilibili.com"], extractBilibili],
    [["mail.google.com"], extractGmail],
    [["news.ycombinator.com"], extractHackerNews],
    [["reddit.com"], extractReddit],
    [["lobste.rs"], extractLobsters],
    [["github.com"], extractGitHub],
    [["gitlab.com"], extractGitLab],
    [["wikipedia.org"], extractWikipedia],
    [["arxiv.org"], extractArxiv],
  ];

  let data = null;

  if (typeof extractCustom === "function" && Array.isArray(customExtractors)) {
    data = await tryExtractor(() => extractCustom(customExtractors));
  }

  if (!data) {
    for (const [domains, extractor] of hostedExtractors) {
      if (domains.some(isHost)) {
        data = await tryExtractor(extractor);
        if (data) break;
      }
    }
  }

  // Probing extractors detect their pages by content, not by host.
  const probingExtractors = [
    extractFeed,
    extractSocialVideo,
    extractStackOverflow,
    extractMastodon,
    extractLemmy,
    extractDiscourse,
    extractDevto,
    extractBluesky,
  ];

  if (!data) {
    for (const extractor of probingExtractors) {
      data = await tryExtractor(extractor);
      if (data) break;
    }
  }

  if (!data) {
    data = extractGeneric();

    const mediaCandidates =
      typeof detectEmbeddedMediaOnPage === "function"
        ? detectEmbeddedMediaOnPage()
        : [];

    if (mediaCandidates.length > 0) {
      data = { ...data, mediaCandidates };
    }
  }

  let domSnapshot = "";

  try {
    if (typeof extractDomSnapshot === "function") {
      domSnapshot = extractDomSnapshot();
    }
  } catch (error) {
    console.warn("Apogee DOM snapshot extraction failed:", error);
  }

  const { domSnapshot: structuredDomSnapshot, ...pageData } = data;

  return {
    ...pageData,
    ...(structuredDomSnapshot &&
    typeof structuredDomSnapshot === "object" &&
    !Array.isArray(structuredDomSnapshot)
      ? { structuredDomSnapshot }
      : {}),
    ...(typeof domSnapshot === "string" && domSnapshot ? { domSnapshot } : {}),
    isPdf: false,
  };
}
if (
  typeof chrome !== "undefined" &&
  chrome.runtime &&
  chrome.runtime.onMessage
) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id) return;
    // Extraction requests come from the extension page via tabs.sendMessage
    // (no sender tab); tab-hosted contexts must not pull page text this way.
    if (sender.tab) return;
    if (message && message.action === "extract-page-content") {
      extractPageContent(message.customExtractors)
        .then((data) => sendResponse(data))
        .catch((err) => sendResponse({ error: err?.message || String(err) }));
      return true;
    }
  });
}
