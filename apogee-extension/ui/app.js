if (
  typeof chrome === "undefined" ||
  !chrome.runtime ||
  !chrome.runtime.sendMessage
) {
  await import("./mock.js");
}

import {
  getProvider,
  getProviderType,
  getModelForSettings,
  attachToStream,
  cancelStream,
  StreamCancelledError,
  isRemoteProvider,
} from "../lib/engines/providers.js";
import {
  INPUT_KINDS,
  detectInputKind,
  resolveCandidateChain,
} from "../lib/engines/engineRules.js";
import { estimateTokens } from "../lib/engines/modelLimits.js";
import {
  MAX_HISTORY_TURNS,
  buildFollowupContext,
  resolveAskPageData,
} from "../lib/summarize/askContext.js";
import { runStreamingJob, createJobStartGate } from "./jobs.js";
import { createThemeController } from "./theme.js";
import { renderSummaryStream } from "./summaryStream.js";
import { formatEffectiveConfigJSON } from "./effectiveConfig.js";
import {
  customContentPromptsCacheKey,
  getSummaryAndPromptsCacheKeys,
  restorePromptsContext,
  savedSummaryRestorePlan,
} from "./promptsContext.js";
import {
  KEYLESS_FALLBACK_HOST_PATTERN,
  fetchKeylessFallbackPage,
  isKeylessFallbackEligibleUrl,
} from "../lib/extract/keylessFallback.js";
import {
  collectGenericSpeakers,
  hashDiarizedTranscript,
  identifySpeakersInTranscript,
} from "../lib/extract/speakerIdentity.js";
import {
  clearSpeakerMappings,
  getRememberedSpeakerMapping,
  listSpeakerProfiles,
  saveRememberedSpeakerMapping,
  saveSpeakerProfiles,
} from "../lib/storage/speakerProfiles.js";
import {
  gateFocusKeyword,
  isFocusKeywordSupportedType,
  createKeywordPageTracker,
} from "./focusKeyword.js";
import { pageKey, isRouteChange } from "./routeChange.js";
import {
  syncCappedInputMaxLengths,
  updateCappedInputCount,
  wireCappedSettingsInput,
} from "./cappedInputs.js";
import {
  PROVIDERS,
  WEBLLM_MODELS,
  TRANSFORMERS_MODELS,
  TRANSCRIPTION_MODELS,
  TRANSCRIPTION_RUNTIMES,
  LOCAL_MODELS,
  DEFAULT_OLLAMA_HOST,
  DEFAULT_LLAMACPP_HOST,
  SUMMARY_LANGUAGES,
  CUSTOM_INSTRUCTIONS_MAX_CHARS,
  PRIVATE_HOSTS_MAX_CHARS,
  MODEL_NAME_MAX_CHARS,
  isVideoType,
} from "../lib/constants.js";
import { getSettings, updateSettings } from "../lib/storage/settings.js";
import {
  validateLoopbackUrl,
  validateOllamaHost,
} from "../lib/util/ollamaHost.js";
import {
  formatSummaryAsJSON,
  exportSource,
  formatSummaryAsMarkdown,
} from "../lib/util/exportFormat.js";
import { transcriptRows } from "../lib/util/transcript.js";
import { createExportDialog } from "./exportDialog.js";
import { openPrintTab } from "./printHandoff.js";
import {
  formatDiagnosticSettings,
  formatDiagnosticsMarkdown,
} from "../lib/util/diagnostics.js";
import { errorHelpUrl } from "../lib/util/errorHelp.js";
import { toUserMessage, UserFacingError } from "../lib/util/userError.js";
import {
  formatTimeSaved,
  formatVideoTimeSaved,
  timeSavedInputsFor,
  formatTimeSavedFromInputs,
} from "../lib/util/readingTime.js";
import { formatRunMetrics } from "../lib/util/throughput.js";
import {
  saveViewState,
  saveViewStateIfJobMatches,
  saveViewStateIfSubviewMatches,
  loadViewState,
  clearAllViewStates,
} from "../lib/storage/viewState.js";
import {
  hashUrl,
  getPromptsCacheKeyForSettings,
  parseSummaryCacheKey,
  persistContent,
  getCachedContent,
  isPrivateUrl,
  shouldPersist,
  clearCachedPages,
  removeCachedSummary,
  sweepExpiredSummaries,
  getCachedSummary,
  CACHEABLE_PAGE_TYPES,
} from "../lib/storage/pageCache.js";
import { clearActivityAuditLog } from "../lib/storage/activityAudit.js";
import {
  searchPastSummaries,
  clearPastSummariesSearchCache,
} from "../lib/retrieval/pastSummariesSearch.js";
import { createPastSummariesController } from "./pastSummaries.js";
import {
  extractFromActiveTab,
  extractPdfContent,
  ensureTabUrl,
} from "../lib/extract/pageExtraction.js";
import {
  assertUploadOk,
  assertUploadSizeOk,
  MAX_EXTRACTED_TEXT_CHARS,
  MAX_PASTED_CHARS,
  readTextHead,
  truncateWithNote,
  uploadExtension,
  MEDIA_MIME_TYPES,
  isDirectMediaUrl,
} from "../lib/extract/fileLimits.js";
import {
  pairKeyframesWithTranscript,
  resolveSocialVideoDownloadTranscribe,
} from "../lib/extract/mediaEmbeds.js";
import {
  activateSelectionCapture,
  MIN_SELECTION_LENGTH,
} from "../lib/extract/selection.js";
import {
  ensurePermissionsOrThrow,
  hasHostPermissions,
  requestHostPermissions,
  requestSiteAccessFromGesture,
  permissionBlockedMessage,
} from "../lib/util/permissions.js";
import { canAutoSummarize } from "./autoSummarize.js";
import {
  setLinkifyOriginFromUrl,
  setMarkdownHtml,
  resolveNavigableHttpUrl,
  cleanModelOutput,
} from "../lib/util/markdown.js";
import {
  linkifyTimestamps,
  seekSecondsFor,
  seekVideoInPage,
} from "../lib/summarize/timestamps.js";
import { icon, ICONS } from "./icons.js";
import {
  COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
  NOTHING_TO_SUMMARIZE_ERROR_MSG,
  COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG,
  PDF_TOO_LARGE_ERROR_MSG,
} from "../lib/util/messages.js";
import { initRemoteSettings } from "./remoteSettings.js";
import { initTranscriptionSettings } from "./transcriptionSettings.js";
import { createLlamaModelPicker } from "./llamaModelPicker.js";
import { t, applyI18nToDom } from "../lib/util/i18n.js";
import { safeDisconnect } from "../lib/util/streamBroadcast.js";
import { tryParseUrl } from "../lib/util/url.js";
import { createAnnouncer, handleTrapTabKey } from "../lib/util/a11y.js";
import { FOCUS_KEYWORD_MAX_CHARS } from "../lib/summarize/prompts.js";

async function isSidePanelOpenForTab(tabId) {
  if (!tabId || typeof chrome.runtime?.sendMessage !== "function") return false;
  try {
    const res = await chrome.runtime.sendMessage({
      target: "service-worker",
      type: "check-side-panel-open",
      tabId,
    });
    return res?.isOpen === true;
  } catch {
    return false;
  }
}

let sidePanelPort = null;
function connectSidePanelPort(tabId) {
  if (!tabId || typeof chrome.runtime?.connect !== "function") return;
  try {
    if (sidePanelPort) {
      safeDisconnect(sidePanelPort);
    }
    sidePanelPort = chrome.runtime.connect({
      name: `side-panel-tab-${tabId}`,
    });
    try {
      sidePanelPort.onMessage?.addListener((message) => {
        if (message?.type === "side-panel-active-tab-changed") {
          refreshSidePanelForActiveTab();
        }
      });
    } catch {
      // intent: best-effort, ignore if already closed/unavailable
    }
  } catch (err) {
    console.error("Failed to connect side-panel port:", err);
  }
}

// Re-renders the panel for this window's active tab. Runs from
// tabs.onActivated and from the service worker broadcast, which fires
// even when the panel document misses the tab event itself.
async function refreshSidePanelForActiveTab() {
  if (!isSidePanelSurface) return;
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab) return;
    connectSidePanelPort(tab.id);
    const settings = await getSettings();
    if (typeof restoreTabViewFn === "function") {
      await restoreTabViewFn(tab, settings);
    }
  } catch (err) {
    console.error("Side-panel tab restore failed:", err);
  }
}

let autoSummarizeTimer = null;

// Delayed so that flicking through tabs does not start a run on each one.
function scheduleAutoSummarize() {
  clearTimeout(autoSummarizeTimer);
  autoSummarizeTimer = setTimeout(() => {
    autoSummarizeActiveTab().catch((err) =>
      console.error("Auto-summarize failed:", err),
    );
  }, 800);
}

async function autoSummarizeActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || tab.id !== activeTabId || tab.status === "loading") return;
  if (!(await canAutoSummarize(tab.url, await getSettings()))) return;
  // Home is only showing when this tab has no saved result, and a run still
  // in progress for another tab must not be cancelled.
  if (homeView.classList.contains("hidden")) return;
  if (activeSummaryJob || activeSummarizeStreamId) return;
  await summarizeActivePage();
}

const isSidePanelSurface =
  new URLSearchParams(window.location.search).get("surface") === "side-panel";
// onActivated is an event object, so test for addListener, not for a function.
if (isSidePanelSurface && chrome.tabs?.onActivated?.addListener) {
  chrome.tabs.onActivated.addListener(() => {
    refreshSidePanelForActiveTab().then(scheduleAutoSummarize);
  });
}
if (isSidePanelSurface) {
  document.documentElement.dataset.surface = "side-panel";
  chrome.tabs?.query({ active: true, currentWindow: true }).then(([tab]) => {
    if (tab?.id) {
      connectSidePanelPort(tab.id);
    }
  });
  if (typeof chrome.tabs?.onActivated === "function") {
    chrome.tabs.onActivated.addListener(() => {
      refreshSidePanelForActiveTab();
      // The side panel is one persistent document that survives a tab
      // switch, so a focus keyword left over from the previous page would
      // otherwise silently steer the next page's summary too.
      clearFocusKeyword();
    });
  }
}

// Same reasoning as the tab-switch reset above, for navigating the same tab
// to a new URL without switching tabs at all. Not gated behind
// isSidePanelSurface: a plain popup could in principle stay open across a
// page-initiated navigation too. changeInfo.url is only present on the one
// update event that actually carries a new URL, not every status-change
// event during a load, and re-summarizing the same page never fires this
// (resummarizeBtn doesn't navigate the tab), so the value is kept then.
if (typeof chrome.tabs?.onUpdated === "function") {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (tabId !== activeTabId || !changeInfo.url) return;
    activeTranscriptionController?.abort();
    activeTabUrl = changeInfo.url;
    clearKeywordOnPageChange(tabId, changeInfo.url);
    if (isSidePanelSurface && isRouteChange(activePageUrl, changeInfo.url)) {
      activePageUrl = changeInfo.url;
      currentPageData = null;
      clearAskHistory();
      refreshSidePanelForActiveTab();
    }
  });
}

function closeTransientSurface() {
  if (!isSidePanelSurface) window.close();
}

function sidePanelOpenFunction() {
  return chrome.sidePanel?.open || chrome.sidebarAction?.open;
}

async function openSidePanel() {
  const openPanel = sidePanelOpenFunction();
  if (typeof openPanel !== "function") {
    throw new Error("Side panel is not available.");
  }
  if (chrome.sidePanel?.open) {
    await openPanel({ windowId: chrome.windows.WINDOW_ID_CURRENT });
  } else {
    await openPanel();
  }
}

function setSidePanelButtons({ panelOpen, available }) {
  const showClose = panelOpen && !isSidePanelSurface;
  const showOpen = available && !panelOpen && !isSidePanelSurface;
  for (const button of openSidePanelBtns) {
    button.classList.toggle("hidden", !showClose && !showOpen);
    button.dataset.sidePanelOpen = String(panelOpen);
    const label = showClose ? t("closeSidePanel") : t("openInSidePanel");
    button.setAttribute("aria-label", label);
    button.title = label;
    button
      .querySelector(".side-panel-icon")
      ?.classList.toggle("hidden", !showOpen);
    button.querySelector(".close-icon")?.classList.toggle("hidden", !showClose);
  }
}

const summarizeBtn = document.getElementById("summarizeBtn");
const summarizeSelectionBtn = document.getElementById("summarizeSelectionBtn");
const extractTextBtn = document.getElementById("extractTextBtn");
const summarizeShortcutHint = document.getElementById("summarizeShortcutHint");
const focusKeywordInput = document.getElementById("focusKeywordInput");
const summaryText = document.getElementById("summaryText");
const reviewAsk = document.getElementById("reviewAsk");
const reviewAskDismissBtn = document.getElementById("reviewAskDismissBtn");
const cancelSummarizeBtn = document.getElementById("cancelSummarizeBtn");
const resummarizeBtn = document.getElementById("resummarizeBtn");
const resummarizeHint = document.getElementById("resummarizeHint");
const resummarizeHintText = document.getElementById("resummarizeHintText");
const resummarizeHintBtn = document.getElementById("resummarizeHintBtn");
const timeSavedBadge = document.getElementById("timeSavedBadge");
const tokensPerSecBadgeSummary = document.getElementById(
  "tokensPerSecBadgeSummary",
);
const exportBtn = document.getElementById("exportBtn");
const copyMarkdownBtn = document.getElementById("copyMarkdownBtn");
const copyAnswerBtn = document.getElementById("copyAnswerBtn");
const cancelAskBtn = document.getElementById("cancelAskBtn");
const tokensPerSecBadgeAsk = document.getElementById("tokensPerSecBadgeAsk");
const pastSummariesSection = document.getElementById("pastSummariesSection");
const pastSummariesList = document.getElementById("pastSummariesList");
const pastSummariesFilter = document.getElementById("pastSummariesFilter");
const pastSummariesFrom = document.getElementById("pastSummariesFrom");
const pastSummariesTo = document.getElementById("pastSummariesTo");
const pastSummariesType = document.getElementById("pastSummariesType");
const pastSummariesSort = document.getElementById("pastSummariesSort");
const pastSummariesReset = document.getElementById("pastSummariesReset");
const exportSavedBtn = document.getElementById("exportSavedBtn");
const settingsBtn = document.getElementById("settingsBtn");
const settingsBtn2 = document.getElementById("settingsBtn2");
const openSidePanelBtns = document.querySelectorAll(".open-side-panel-btn");
const homeView = document.getElementById("homeView");
const summaryView = document.getElementById("summaryView");
const settingsView = document.getElementById("settingsView");
const summaryCard = document.getElementById("summaryCard");
const promptsSection = document.getElementById("promptsSection");
const chatSection = document.querySelector(".chat-section");
const questionHeading = document.getElementById("questionHeading");
const answerHeading = document.getElementById("answerHeading");
const questionInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const answerBox = document.getElementById("answerBox");
const formatRadios = document.querySelectorAll('input[name="format"]');
const customInstructionsInput = document.getElementById(
  "customInstructionsInput",
);
const customInstructionsCount = document.getElementById(
  "customInstructionsCount",
);
const autoSummarizeCheckbox = document.getElementById("autoSummarizeCheckbox");
const privateHostsInput = document.getElementById("privateHostsInput");
const privateHostsCount = document.getElementById("privateHostsCount");
const summaryLanguageSelect = document.getElementById("summaryLanguageSelect");
const translationEngineRadios = document.querySelectorAll(
  'input[name="translationEngine"]',
);
const providerRadios = document.querySelectorAll('input[name="provider"]');
const themeRadios = document.querySelectorAll('input[name="theme"]');
const themeToggleBtns = document.querySelectorAll(".side-panel-theme-btn");
const themeController = createThemeController(
  document.documentElement,
  window.matchMedia("(prefers-color-scheme: dark)"),
  window.requestAnimationFrame.bind(window),
);
let hasAppliedTheme = false;
const backendUrlInput = document.getElementById("backendUrlInput");
const promptsCloseBtn = document.querySelector(".prompts-toggle");
const togglePromptsBtn = document.getElementById("togglePromptsBtn");
const downloadConfigBtn = document.getElementById("downloadConfigBtn");
const getInTouchBtn = document.getElementById("getInTouchBtn");
const contactView = document.getElementById("contactView");
const settingsBackBtn = document.getElementById("settingsBackBtn");
const contactBackBtn = document.getElementById("contactBackBtn");
const webllmProviderOption = document.getElementById("webllmProviderOption");
const webllmModelsCard = document.getElementById("webllmModelsCard");
const transformersModelsCard = document.getElementById(
  "transformersModelsCard",
);
const localSettingsCard = document.getElementById("localSettingsCard");
const localModelsCard = document.getElementById("localModelsCard");
const llamaSettingsCard = document.getElementById("llamaSettingsCard");
const llamaModelsCard = document.getElementById("llamaModelsCard");
const llamaHostInput = document.getElementById("llamaHostInput");
const llamaApiKeyInput = document.getElementById("llamaApiKeyInput");
const llamaModelInput = document.getElementById("llamaModelInput");
const llamaModelSelectRow = document.getElementById("llamaModelSelectRow");
const llamaModelSelect = document.getElementById("llamaModelSelect");
const llamaModelStatus = document.getElementById("llamaModelStatus");
const webllmModelList = document.getElementById("webllmModelList");
const transformersModelList = document.getElementById("transformersModelList");
const transcriptionModelSelect = document.getElementById(
  "transcriptionModelSelect",
);
const transcriptionRuntimeSelect = document.getElementById(
  "transcriptionRuntimeSelect",
);
const transcriptionRuntimeStatus = document.getElementById(
  "transcriptionRuntimeStatus",
);
const localModelList = document.getElementById("localModelList");
const localModelStatus = document.getElementById("localModelStatus");
const autoEngineCheckbox = document.getElementById("autoEngineCheckbox");
const pasteDialog = document.getElementById("pasteDialog");
const pasteDialogForm = document.getElementById("pasteDialogForm");
const pasteDialogInput = document.getElementById("pasteDialogInput");
const pasteDialogCancel = document.getElementById("pasteDialogCancel");
const webgpuWarning = document.getElementById("webgpuWarning");
const modelProgress = document.getElementById("modelProgress");
const modelProgressText = document.getElementById("modelProgressText");
const modelProgressPercent = document.getElementById("modelProgressPercent");
const modelProgressFill = document.getElementById("modelProgressFill");
const toggleDebugLogsBtn = document.getElementById("toggleDebugLogsBtn");
const debugLogsCard = document.getElementById("debugLogsCard");
const debugLogsContent = document.getElementById("debugLogsContent");
const copyDiagnosticsBtn = document.getElementById("copyDiagnosticsBtn");
const clearDebugLogsBtn = document.getElementById("clearDebugLogsBtn");
const a11yAnnouncer = document.getElementById("a11yAnnouncer");
const saveHistoryRadios = document.querySelectorAll(
  'input[name="saveHistory"]',
);
const sponsorBlockRadios = document.querySelectorAll(
  'input[name="useSponsorBlock"]',
);
const keylessFallbackRadios = document.querySelectorAll(
  'input[name="allowKeylessFallback"]',
);
const localJsRenderingRadios = document.querySelectorAll(
  'input[name="allowLocalJsRendering"]',
);
const identifySpeakersRadios = document.querySelectorAll(
  'input[name="identifySpeakers"]',
);
const speakerAnchorsInput = document.getElementById("speakerAnchorsInput");
const speakerProfilesInput = document.getElementById("speakerProfilesInput");
const debugLogsRadios = document.querySelectorAll('input[name="debugLogs"]');
const clearDataBtn = document.getElementById("clearDataBtn");
const clearDataStatus = document.getElementById("clearDataStatus");
const historyWipeConfirm = document.getElementById("historyWipeConfirm");
const historyWipeText = document.getElementById("historyWipeText");
const historyWipeCancelBtn = document.getElementById("historyWipeCancelBtn");
const historyWipeDeleteBtn = document.getElementById("historyWipeDeleteBtn");
const versionText = document.getElementById("versionText");

const llamaModelPicker = createLlamaModelPicker({
  field: llamaModelInput,
  select: llamaModelSelect,
  row: llamaModelSelectRow,
  onChoose: (value) => {
    saveSettings({ llamaModel: value }).catch((err) =>
      console.error("Saving the selected llama.cpp model failed:", err),
    );
  },
});

// Single source of truth for input caps lives in JS (#320): the HTML
// maxlength attributes are fallback only, re-synced here so bumping a
// constant updates the enforced UI limit without touching markup.
syncCappedInputMaxLengths([
  [focusKeywordInput, FOCUS_KEYWORD_MAX_CHARS],
  [customInstructionsInput, CUSTOM_INSTRUCTIONS_MAX_CHARS],
  [privateHostsInput, PRIVATE_HOSTS_MAX_CHARS],
  [llamaModelInput, MODEL_NAME_MAX_CHARS],
]);

// The side panel document survives tab switches, same-tab navigations,
// and fresh opens on new pages, so a leftover keyword would silently
// steer the next summary.
function clearFocusKeyword() {
  if (focusKeywordInput) focusKeywordInput.value = "";
}

// One page-change check for the navigation listener and the restore
// path below: clear a leftover keyword when the tab or URL moved on,
// keep it on a same-page re-render.
const keywordPageTracker = createKeywordPageTracker({
  onClear: () => clearFocusKeyword(),
});

function clearKeywordOnPageChange(tabId, url) {
  keywordPageTracker.handlePageChange(tabId, url);
}

// Shared counter + debounced-autosave wiring for the capped settings
// inputs lives in cappedInputs.js; saveSettings is injected at the call
// sites below so tests can pass a fake.

if (versionText) {
  versionText.textContent = `v${chrome.runtime.getManifest().version}`;
}

let currentPageData = null;
let currentSummaryText = "";
// Page data behind the last finished run, tagged with its text: once other text
// is on screen, export no longer trusts the data.
let currentSummarySource = { text: "", pageData: null };
let currentSummaryLanguage = null;
let currentTranslationEngine = null;
let askHistory = [];
let askHistoryContextKey = "";

function clearAskHistory() {
  askHistory = [];
  askHistoryContextKey = "";
}

function getAskContextKey(pageData, summaryText) {
  return `${pageData?.url || ""}\0${pageData?.title || ""}\0${summaryText || ""}`;
}

// Review prompt is shown only when a successfully saved summary is available.
async function refreshReviewAsk() {
  if (!reviewAsk || !summaryView || !summaryCard) return;

  try {
    const { reviewAskState } = await chrome.storage.local.get("reviewAskState");

    const hasSummary = Boolean(currentSummaryText.trim());

    const summaryIsVisible =
      !summaryView.classList.contains("hidden") &&
      !summaryView.classList.contains("ask-mode") &&
      !summaryCard.classList.contains("hidden");

    reviewAsk.classList.toggle(
      "hidden",
      reviewAskState !== "pending" || !hasSummary || !summaryIsVisible,
    );
  } catch (error) {
    reviewAsk.classList.add("hidden");
    console.warn("Could not restore review prompt:", error);
  }
}

// Dismiss the review prompt and remember the choice locally.
reviewAskDismissBtn?.addEventListener("click", async () => {
  reviewAsk?.classList.add("hidden");

  try {
    await chrome.storage.local.set({
      reviewAskState: "dismissed",
    });
  } catch (error) {
    console.warn("Could not save review prompt dismissal:", error);
  }
});

const LANGUAGE_LABELS = new Map(
  SUMMARY_LANGUAGES.map((l) => [l.code, l.label]),
);

async function updateResummarizeHint(settings) {
  if (!resummarizeHint) return;
  const s = settings || (await getSettings());
  const target = s.summaryLanguage;
  const languageStale =
    !!currentSummaryText.trim() &&
    currentSummaryLanguage != null &&
    currentSummaryLanguage !== target;
  const engineStale =
    !!currentSummaryText.trim() &&
    currentTranslationEngine != null &&
    currentTranslationEngine !== s.translationEngine;
  if (!languageStale && !engineStale) {
    resummarizeHint.classList.add("hidden");
    return;
  }
  if (languageStale && engineStale) {
    resummarizeHintText.textContent = t("resummarizeLanguageAndEngine");
  } else if (engineStale) {
    resummarizeHintText.textContent = t("resummarizeEngine");
  } else {
    resummarizeHintText.textContent =
      target === "auto"
        ? t("resummarizeOriginalLanguage")
        : t("resummarizeLanguage", [LANGUAGE_LABELS.get(target) || target]);
  }
  resummarizeHint.classList.remove("hidden");
}

resummarizeHintBtn?.addEventListener("click", () => {
  resummarizeHint?.classList.add("hidden");
  summarizeActivePage();
});
let currentAnswerText = "";
let activeSummarizeStreamId = null;
let activeAskStreamId = null;
const summaryStartGate = createJobStartGate();
const askStartGate = createJobStartGate();
let settingsEntryView = "homeView";

let activeTabId = null;
let activePageUrl = null;
let activeTabUrl = "";

// Bumps on every side-panel tab restore so an in-flight restore for a
// previous tab stands down instead of painting stale content.
let tabViewEpoch = 0;

// Handle for the per-tab restore below; the tab-switch listener only
// runs on user action, long after this assignment executes.
let restoreTabViewFn = null;

// The summary job running in this panel. A tab switch during extraction or
// model load leaves streamId null in saved state, so restore uses this to
// show the spinner again instead of falling back to home.
let activeSummaryJob = null;

let currentPromptsCacheKey = null;

function startSuggestedQuestionsBg(
  promptsCacheKey,
  { title, url, summary, pageType, selectionText },
  settings,
  persist = true,
  focusKeyword = "",
) {
  if (isRemoteProvider(settings.provider)) return;
  currentPromptsCacheKey = promptsCacheKey;
  chrome.runtime
    .sendMessage({
      target: "service-worker",
      action: "suggest-questions-bg",
      payload: {
        promptsCacheKey,
        persist,
        pageType,
        selectionText,
        providerType: getProviderType(settings),
        host: settings.ollamaHost,
        title,
        url,
        summary,
        model: getModelForSettings(settings),
        language: settings.summaryLanguage,
        translationEngine: settings.translationEngine,
        focusKeyword,
      },
    })
    .catch(() => {});
}

// Show the saved suggested prompts for a restored summary, or ask the worker
// for fresh ones. useStored=false skips the storage read: a multi-tab
// synthesis has no prompts key of its own (the worker saves null, #494), so
// the key rebuilt from the owner URL is the single-tab key and its cached
// prompts belong to another summary. The key is then only used to match the
// worker's broadcast.
async function restoreSuggestedPrompts({
  promptsCacheKey,
  tab,
  summary,
  settings,
  persist,
  focusKeyword = "",
  useStored = true,
  pageType = "",
  selectionText = "",
  providerType = settings.provider,
  isCurrent,
}) {
  const remote =
    isRemoteProvider(providerType) ||
    isRemoteProvider(settings.provider) ||
    /:p(?:openrouter|opencode)(?=:|$)/.test(promptsCacheKey || "");
  const button = document.getElementById("generateRemoteQuestionsBtn");
  button?.classList.add("hidden");
  if (remote) {
    currentPromptsCacheKey = promptsCacheKey;
    showSummaryContext([]);
    if (useStored && promptsCacheKey) {
      const stored = await chrome.storage.local.get(promptsCacheKey);
      if (isCurrent && !isCurrent()) return;
      if (Array.isArray(stored[promptsCacheKey])) {
        showSummaryContext(stored[promptsCacheKey]);
        return;
      }
    }
    if (
      button &&
      isRemoteProvider(settings.provider) &&
      providerType === settings.provider
    ) {
      button.classList.remove("hidden");
      button.textContent = `${t("remoteGenerateQuestions")} (${providerType})`;
      button.onclick = async () => {
        button.disabled = true;
        try {
          const response = await chrome.runtime.sendMessage({
            target: "service-worker",
            action: "remote-suggest-questions",
            payload: {
              title: tab.title || "",
              url: tab.url || "",
              summary,
              tabId: tab.id,
              pageType,
              selectionText,
              focusKeyword,
            },
          });
          if (response?.started) {
            currentPromptsCacheKey = response.promptsCacheKey;
            setSuggestedQuestionsLoading();
            button.classList.add("hidden");
          } else {
            announce(response?.error || t("remoteSettingsError"));
          }
        } catch {
          announce(t("remoteSettingsError"));
        } finally {
          button.disabled = false;
        }
      };
    }
    return;
  }
  if (useStored && promptsCacheKey) {
    const stored = await chrome.storage.local.get(promptsCacheKey);
    if (isCurrent && !isCurrent()) return;
    if (stored[promptsCacheKey] !== undefined) {
      showSummaryContext(stored[promptsCacheKey]);
      return;
    }
  }
  showSummaryContext([]);
  setSuggestedQuestionsLoading();
  startSuggestedQuestionsBg(
    promptsCacheKey,
    { title: tab.title || "", url: tab.url, summary, pageType, selectionText },
    settings,
    persist,
    focusKeyword,
  );
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;

  // Update review prompt when its locally stored state changes.
  if (changes.reviewAskState) {
    if (changes.reviewAskState.newValue === "pending") {
      refreshReviewAsk().catch((error) =>
        console.warn("Could not update review prompt:", error),
      );
    } else {
      reviewAsk?.classList.add("hidden");
    }
  }

  // Keep the existing suggested-prompts storage behaviour.
  if (!currentPromptsCacheKey) return;

  const change = changes[currentPromptsCacheKey];
  if (!change) return;

  const questions = Array.isArray(change.newValue) ? change.newValue : [];
  setSuggestedQuestions(questions);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender?.id !== chrome.runtime.id) return;
  if (sender.tab) return;
  if (
    message.type === "suggested-prompts-ready" &&
    message.promptsCacheKey === currentPromptsCacheKey
  ) {
    const questions = Array.isArray(message.questions) ? message.questions : [];
    setSuggestedQuestions(questions);
    // An explicit remote request hides its button while it waits. Give the
    // wired action back when the job failed so the user can retry it.
    const button = document.getElementById("generateRemoteQuestionsBtn");
    if (
      !questions.length &&
      message.status === "network-error" &&
      typeof button?.onclick === "function"
    )
      button.classList.remove("hidden");
  }
});

async function saveSettings(partial) {
  return updateSettings(partial);
}

let _webgpuSupported = null;

async function checkWebGPUSupport() {
  if (_webgpuSupported !== null) return _webgpuSupported;
  try {
    const response = await new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { target: "service-worker", action: "check-webgpu" },
        (resp) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(resp);
          }
        },
      );
    });
    _webgpuSupported = response?.supported === true;
    return _webgpuSupported;
  } catch {
    return true;
  }
}

function buildWebllmModelUI(selectedId) {
  webllmModelList.innerHTML = "";
  for (const model of WEBLLM_MODELS) {
    const label = document.createElement("label");
    label.className = "radio-option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "webllmModel";
    input.value = model.id;
    if (model.id === selectedId) input.checked = true;
    const span = document.createElement("span");
    span.textContent = model.label;
    const size = document.createElement("small");
    size.className = "model-size";
    size.textContent = model.size;
    span.append(" ", size);
    label.appendChild(input);
    label.appendChild(span);
    webllmModelList.appendChild(label);
  }

  webllmModelList.querySelectorAll('input[name="webllmModel"]').forEach((r) => {
    r.addEventListener("change", async () => {
      await saveSettings({ webllmModel: r.value });
    });
  });
}

function buildTransformersModelUI(selectedId) {
  transformersModelList.innerHTML = "";
  for (const model of TRANSFORMERS_MODELS) {
    const label = document.createElement("label");
    label.className = "radio-option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "transformersModel";
    input.value = model.id;
    if (model.id === selectedId) input.checked = true;
    const span = document.createElement("span");
    span.textContent = model.label;
    const size = document.createElement("small");
    size.className = "model-size";
    size.textContent = model.size;
    span.append(" ", size);
    label.appendChild(input);
    label.appendChild(span);
    transformersModelList.appendChild(label);
  }

  transformersModelList
    .querySelectorAll('input[name="transformersModel"]')
    .forEach((r) => {
      r.addEventListener("change", async () => {
        await saveSettings({ transformersModel: r.value });
      });
    });
}

function buildLocalModelUI(selectedId, models = LOCAL_MODELS) {
  localModelList.innerHTML = "";
  for (const model of models) {
    const label = document.createElement("label");
    label.className = "radio-option";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "localModel";
    input.value = model.id;
    if (model.id === selectedId) input.checked = true;
    const span = document.createElement("span");
    span.textContent = model.label;
    label.appendChild(input);
    label.appendChild(span);
    localModelList.appendChild(label);
  }

  localModelList.querySelectorAll('input[name="localModel"]').forEach((r) => {
    r.addEventListener("change", async () => {
      await saveSettings({ localModel: r.value });
    });
  });
}

function applyTheme(themeName) {
  themeController.setPreference(themeName);
  hasAppliedTheme = true;
}

async function applySettingsToUI(settings) {
  const themeRadio = document.querySelector(
    `input[name="theme"][value="${settings.theme}"]`,
  );
  if (themeRadio) themeRadio.checked = true;
  applyTheme(settings.theme);
  const provider = settings.provider;

  const provRadio = document.querySelector(
    `input[name="provider"][value="${provider}"]`,
  );
  if (provRadio) provRadio.checked = true;
  if (autoEngineCheckbox) {
    autoEngineCheckbox.checked = Boolean(settings.autoEngine);
    autoEngineCheckbox.disabled = isRemoteProvider(provider);
  }
  if (autoSummarizeCheckbox) {
    autoSummarizeCheckbox.checked = settings.autoSummarize === true;
    autoSummarizeCheckbox.disabled = isRemoteProvider(provider);
  }

  const isWebllm = provider === PROVIDERS.WEBLLM;
  const isTransformers = provider === PROVIDERS.TRANSFORMERS;
  const isLocal = provider === PROVIDERS.LOCAL;
  const isLlamaCpp = provider === PROVIDERS.LLAMACPP;
  webllmModelsCard.classList.toggle("hidden", !isWebllm);
  transformersModelsCard?.classList.toggle("hidden", !isTransformers);
  localSettingsCard.classList.toggle("hidden", !isLocal);
  localModelsCard.classList.toggle("hidden", !isLocal);
  llamaSettingsCard?.classList.toggle("hidden", !isLlamaCpp);
  llamaModelsCard?.classList.toggle("hidden", !isLlamaCpp);

  buildWebllmModelUI(settings.webllmModel);
  buildTransformersModelUI(settings.transformersModel);

  if (backendUrlInput) backendUrlInput.value = settings.ollamaHost;
  buildLocalModelUI(settings.localModel);

  if (llamaHostInput) llamaHostInput.value = settings.llamaHost;
  if (llamaApiKeyInput) llamaApiKeyInput.value = settings.llamaApiKey || "";
  if (llamaModelInput) llamaModelInput.value = settings.llamaModel || "";

  const fmtRadio = document.querySelector(
    `input[name="format"][value="${settings.responseFormat}"]`,
  );
  if (fmtRadio) fmtRadio.checked = true;

  if (customInstructionsInput) {
    customInstructionsInput.value = settings.customInstructions || "";
    updateCustomInstructionsCount();
  }

  if (privateHostsInput) {
    privateHostsInput.value = settings.privateHosts || "";
    updatePrivateHostsCount();
  }

  if (summaryLanguageSelect) {
    if (summaryLanguageSelect.options.length === 0) {
      for (const lang of SUMMARY_LANGUAGES) {
        const opt = document.createElement("option");
        opt.value = lang.code;
        opt.textContent = lang.label;
        summaryLanguageSelect.appendChild(opt);
      }
    }
    summaryLanguageSelect.value = settings.summaryLanguage;
  }

  if (transcriptionModelSelect) {
    if (transcriptionModelSelect.options.length === 0) {
      for (const modelId of TRANSCRIPTION_MODELS) {
        const opt = document.createElement("option");
        opt.value = modelId;
        opt.textContent = modelId.replace("onnx-community/", "");
        transcriptionModelSelect.appendChild(opt);
      }
    }
    transcriptionModelSelect.value = settings.transcriptionModel;
  }

  if (transcriptionRuntimeSelect) {
    if (transcriptionRuntimeSelect.options.length === 0) {
      for (const runtime of TRANSCRIPTION_RUNTIMES) {
        const opt = document.createElement("option");
        opt.value = runtime;
        opt.textContent =
          runtime === "auto"
            ? t("transcriptionRuntimeAuto")
            : runtime.toUpperCase();
        transcriptionRuntimeSelect.appendChild(opt);
      }
    }
    transcriptionRuntimeSelect.value = settings.transcriptionRuntime;
  }

  const translationRadio = document.querySelector(
    `input[name="translationEngine"][value="${settings.translationEngine}"]`,
  );
  if (translationRadio) translationRadio.checked = true;

  const historyRadio = document.querySelector(
    `input[name="saveHistory"][value="${settings.saveHistory === false ? "off" : "on"}"]`,
  );
  if (historyRadio) historyRadio.checked = true;
  hideHistoryWipeConfirm();

  const sponsorBlockRadio = document.querySelector(
    `input[name="useSponsorBlock"][value="${settings.useSponsorBlock === false ? "off" : "on"}"]`,
  );
  if (sponsorBlockRadio) sponsorBlockRadio.checked = true;

  const keylessFallbackRadio = document.querySelector(
    `input[name="allowKeylessFallback"][value="${settings.allowKeylessFallback ? "on" : "off"}"]`,
  );
  if (keylessFallbackRadio) keylessFallbackRadio.checked = true;

  const localJsRenderingRadio = document.querySelector(
    `input[name="allowLocalJsRendering"][value="${settings.allowLocalJsRendering ? "on" : "off"}"]`,
  );
  if (localJsRenderingRadio) localJsRenderingRadio.checked = true;

  const identifySpeakersRadio = document.querySelector(
    `input[name="identifySpeakers"][value="${settings.identifySpeakers ? "on" : "off"}"]`,
  );
  if (identifySpeakersRadio) identifySpeakersRadio.checked = true;
  if (speakerAnchorsInput) {
    speakerAnchorsInput.value = settings.speakerAnchors || "";
  }
  if (speakerProfilesInput) {
    const profiles = await listSpeakerProfiles();
    speakerProfilesInput.value = profiles.join(", ");
  }

  const debugLogsRadio = document.querySelector(
    `input[name="debugLogs"][value="${settings.debugLogs === true ? "on" : "off"}"]`,
  );
  if (debugLogsRadio) debugLogsRadio.checked = true;

  updateWebgpuWarning(isWebllm).catch((err) => console.error(err));
  updatePrivacyAuditUI().catch((err) => console.error(err));
}

async function updatePrivacyAuditUI() {
  const networkEl = document.getElementById("auditNetworkStatus");
  const countEl = document.getElementById("auditAccessCount");
  const storageEl = document.getElementById("auditStorageRetention");
  const listEl = document.getElementById("auditLogList");
  if (!networkEl || !countEl || !storageEl || !listEl) return;

  try {
    const summary = await new Promise((resolve) => {
      if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          { target: "service-worker", action: "get-activity-audit" },
          (res) => resolve(res || {}),
        );
      } else {
        resolve({});
      }
    });

    const zeroEgress = summary.networkEgress?.zeroEgress;
    const statusKey = AUDIT_EGRESS_KEYS[summary.networkEgress?.status];
    networkEl.textContent = t(statusKey || "auditLocal");
    networkEl.className = `audit-badge ${zeroEgress ? "success" : "info"}`;

    countEl.textContent = `${summary.pageAccessCount || 0}`;
    storageEl.textContent = `${summary.storageRetention?.cachedPagesCount || 0}`;

    listEl.innerHTML = "";
    const logs = summary.recentAccesses || [];
    if (logs.length === 0) {
      const empty = document.createElement("p");
      empty.className = "audit-empty";
      empty.textContent = t("noAccessYet");
      listEl.appendChild(empty);
    } else {
      for (const entry of logs) {
        const item = document.createElement("div");
        item.className = "audit-log-item";
        const titleSpan = document.createElement("span");
        titleSpan.className = "audit-log-title";
        titleSpan.textContent = entry.title || entry.url || t("untitled");
        const metaSpan = document.createElement("span");
        metaSpan.className = "audit-log-meta";
        const timeStr = entry.timestamp
          ? new Date(entry.timestamp).toLocaleTimeString()
          : "";
        metaSpan.textContent = t("auditAccessDetails", [
          auditTypeLabel(entry.type),
          String(entry.contentLength || 0),
          timeStr,
        ]);
        item.appendChild(titleSpan);
        item.appendChild(metaSpan);
        listEl.appendChild(item);
      }
    }
  } catch (err) {
    console.error("Failed to update privacy audit UI:", err);
  }
}

async function updateWebgpuWarning(isWebllm) {
  if (!isWebllm) {
    webgpuWarning?.classList.add("hidden");
    return;
  }
  const supported = await checkWebGPUSupport();
  if (!supported) {
    webgpuWarning?.classList.remove("hidden");
  } else {
    webgpuWarning?.classList.add("hidden");
  }
}

const EXTRACTOR_INFO = {
  youtube: { label: "YouTube", icon: "youtube" },
  bilibili: { label: "Bilibili", icon: "bilibili" },
  gmail: { label: "Gmail", icon: "mail" },
  hackernews: { label: "Hacker News", icon: "hacker-news" },
  reddit: { label: "Reddit", icon: "reddit" },
  github: { label: "GitHub", icon: "github" },
  wikipedia: { label: "Wikipedia", icon: "wikipedia" },
  lobsters: { label: "Lobste.rs", icon: "globe" },
  mastodon: { label: "Mastodon", icon: "globe" },
  stackoverflow: { label: "Stack Overflow", icon: "globe" },
  "multi-tab": { label: t("multiTabExtractor"), icon: "lines" },
  pdf: { label: "PDF", icon: "filetext" },
};

const AUDIT_EGRESS_KEYS = {
  local: "auditLocal",
  localSponsorBlock: "auditLocalSponsorBlock",
  remoteCatalog: "auditRemoteCatalog",
  remoteCatalogSponsorBlock: "auditRemoteCatalogSponsorBlock",
  remoteGeneration: "auditRemoteGeneration",
  remoteGenerationSponsorBlock: "auditRemoteGenerationSponsorBlock",
};

const AUDIT_TYPE_KEYS = {
  generic: "auditPage",
  article: "auditTypeArticle",
  selection: "auditTypeSelection",
  "multi-tab": "multiTabExtractor",
};

// Audit entries store machine type ids; the log shows a localized label.
function auditTypeLabel(type) {
  const key = AUDIT_TYPE_KEYS[type];
  if (key) return t(key);
  return EXTRACTOR_INFO[type]?.label || t("auditPage");
}

// Gate on type support (#319): the input is hidden for video, discussion,
// and multi-tab pages, but a value typed before the type resolves (or left
// over) must not fragment the cache or ride along in job payloads the
// prompt path ignores. Logic lives in focusKeyword.js.
function getGatedFocusKeyword(pageType) {
  return gateFocusKeyword(focusKeywordInput?.value, pageType);
}

function updateExtractorChip(pageData) {
  // Visibility lives here so every site that resolves a page's type stays
  // in sync automatically. A visible input that silently does nothing is
  // worse than no input, so it's hidden rather than just disabled.
  focusKeywordInput?.classList.toggle(
    "hidden",
    !isFocusKeywordSupportedType(pageData?.type),
  );
  const type = pageData?.isPdf ? "pdf" : pageData?.type;
  const info = EXTRACTOR_INFO[type];
  const summaryChip = {
    chip: document.getElementById("summaryExtractorChip"),
    iconEl: document.getElementById("summaryExtractorIcon"),
    labelEl: document.getElementById("summaryExtractorLabel"),
  };
  const chips = [summaryChip];

  for (const { chip, iconEl, labelEl } of chips) {
    if (!chip) continue;
    if (info) {
      const isThirdParty = Boolean(pageData?.extractedViaThirdParty);
      const label = isThirdParty
        ? `Third-party fallback (${pageData.fallbackProvider || "r.jina.ai"})`
        : info.label;
      if (iconEl) iconEl.innerHTML = ICONS[info.icon] || "";
      if (labelEl) {
        if (isThirdParty) {
          labelEl.textContent = pageData.fallbackProvider || "r.jina.ai";
          labelEl.classList.remove("hidden");
        } else {
          labelEl.textContent = "";
          labelEl.classList.add("hidden");
        }
      }
      chip.classList.toggle("extractor-chip--third-party", isThirdParty);
      chip.setAttribute("title", pageData?.disclosure || label);
      chip.setAttribute("aria-label", label);
      chip.dataset.label = label;
      chip.classList.remove("hidden");
    } else {
      chip.classList.remove("extractor-chip--third-party");
      chip.classList.add("hidden");
    }
  }
}

async function getPageData(tab) {
  // Firefox sidebar panels do not always see tab.url; resolve it from the
  // tab itself so cache, permissions, and persistence use the real address.
  await ensureTabUrl(tab);
  if (
    currentPageData &&
    currentPageData.url === tab.url &&
    (currentPageData.type === "selection" ||
      CACHEABLE_PAGE_TYPES.has(currentPageData.type) ||
      (currentPageData.isPdf && currentPageData.content))
  ) {
    updateExtractorChip(currentPageData);
    return currentPageData;
  }

  const cached = await getCachedContent(tab.url);
  if (cached && CACHEABLE_PAGE_TYPES.has(cached.type)) {
    currentPageData = cached;
    updateExtractorChip(cached);
    return cached;
  }

  if (tab?.url) {
    await ensurePermissionsOrThrow(tab.url);
  }
  let resolvedPageData = null;
  let directError = null;
  let isPdfPage = false;
  try {
    const pageData = await extractFromActiveTab(tab);
    resolvedPageData = pageData;
    isPdfPage = Boolean(pageData?.isPdf);
  } catch (error) {
    directError = error;
  }
  if (isPdfPage) {
    resolvedPageData.content = await extractPdfContent(tab);
  } else if (
    !resolvedPageData?.content &&
    directError?.name !== "AbortError" &&
    tab?.url &&
    isKeylessFallbackEligibleUrl(tab.url)
  ) {
    const settings = await getSettings();
    if (
      settings.allowKeylessFallback &&
      !(await isPrivateUrl(tab.url, settings)) &&
      (await hasHostPermissions([KEYLESS_FALLBACK_HOST_PATTERN]))
    ) {
      try {
        resolvedPageData = await fetchKeylessFallbackPage(tab.url);
      } catch (fallbackError) {
        if (directError) {
          throw new UserFacingError(
            `${toUserMessage(directError)} ${toUserMessage(fallbackError)}`,
            { cause: fallbackError },
          );
        }
        throw fallbackError;
      }
    }
  }
  if (!resolvedPageData && directError) {
    throw directError;
  }
  const pageData = resolvedPageData;
  if (pageData) {
    currentPageData = pageData;
    updateExtractorChip(pageData);
    if (
      CACHEABLE_PAGE_TYPES.has(pageData.type) &&
      (await shouldPersist(tab.url))
    ) {
      await persistContent(tab.url, pageData);
    }
  } else {
    updateExtractorChip(null);
  }
  return pageData;
}

let modelProgressHideTimer = null;

// Defrag-style progress: one row of square blocks, grey until done.
// Blocks flip instantly, so there is no motion to reduce.
const MODEL_PROGRESS_BLOCKS = 24;

function renderModelProgressBlocks(pct) {
  if (!modelProgressFill) return;
  if (modelProgressFill.childElementCount !== MODEL_PROGRESS_BLOCKS) {
    modelProgressFill.innerHTML = "";
    for (let i = 0; i < MODEL_PROGRESS_BLOCKS; i++) {
      const block = document.createElement("span");
      block.className = "mp-block";
      block.setAttribute("aria-hidden", "true");
      modelProgressFill.appendChild(block);
    }
  }
  const filled = Math.min(
    MODEL_PROGRESS_BLOCKS,
    Math.floor((pct / 100) * MODEL_PROGRESS_BLOCKS),
  );
  for (let i = 0; i < modelProgressFill.childElementCount; i++) {
    const block = modelProgressFill.children[i];
    const on = i < filled;
    block.classList.toggle("on", on);
    block.classList.toggle("lead", on && i === filled - 1);
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender?.id !== chrome.runtime.id) return;
  if (sender.tab) return;
  if (message.type === "selection-summary-started" && isSidePanelSurface) {
    window.location.reload();
    return;
  }
  // Download progress belongs to the top card only. Stage progress must not
  // replace the verb in the summary or answer loading text.
  if (message.type === "model-progress" && message.progress) {
    const p = message.progress;
    if (p.kind === "download") {
      clearTimeout(modelProgressHideTimer);
      modelProgress?.classList.remove("hidden");
      modelProgressText.textContent = p.text || t("loadingModel");
      if (typeof p.progress === "number") {
        const pct = Math.round(p.progress * 100);
        modelProgressPercent.textContent = `${pct}%`;
        renderModelProgressBlocks(pct);
        modelProgressFill.parentElement?.setAttribute("aria-valuenow", pct);
        if (pct >= 100) {
          modelProgressHideTimer = setTimeout(
            () => modelProgress?.classList.add("hidden"),
            1500,
          );
        }
      }
    } else {
      // The first stage event means the download is done.
      clearTimeout(modelProgressHideTimer);
      modelProgress?.classList.add("hidden");
    }
  }

  if (message.type === "live-offscreen-log" && message.log) {
    if (
      debugLogsContent &&
      debugLogsCard &&
      !debugLogsCard.classList.contains("hidden")
    ) {
      const isScrollAtBottom =
        debugLogsCard.scrollHeight - debugLogsCard.clientHeight <=
        debugLogsCard.scrollTop + 10;
      debugLogsContent.textContent = debugLogsContent.textContent.replace(
        /\n?No logs recorded\. Try starting summary or chat\.$/,
        "",
      );
      debugLogsContent.textContent +=
        (debugLogsContent.textContent ? "\n" : "") + message.log;
      if (isScrollAtBottom) {
        debugLogsCard.scrollTop = debugLogsCard.scrollHeight;
      }
    }
  }
});

const SUMMARIZE_VERB_KEYS = [
  "summaryProgressSummarizing",
  "summaryProgressTlDring",
  "summaryProgressDistilling",
  "summaryProgressDigesting",
  "summaryProgressCondensing",
  "summaryProgressSkimming",
  "summaryProgressBoilingDown",
  "summaryProgressSynthesizing",
  "summaryProgressCliffnoting",
  "summaryProgressCompressing",
  "summaryProgressUntangling",
  "summaryProgressCuttingTheFluff",
  "summaryProgressGettingToThePoint",
  "summaryProgressExtractingTheGist",
  "summaryProgressOrbiting",
  "summaryProgressZoomingOut",
  "summaryProgressParaphrasing",
  "summaryProgressRecapping",
  "summaryProgressAbridging",
  "summaryProgressUnpacking",
  "summaryProgressParsing",
  "summaryProgressSiftingThroughIt",
  "summaryProgressMakingSenseOfIt",
  "summaryProgressConnectingTheDots",
  "summaryProgressWrappingItUp",
  "summaryProgressSimplifying",
  "summaryProgressWhittlingDown",
  "summaryProgressPruning",
  "summaryProgressRefining",
  "summaryProgressCrunchingTheText",
  "summaryProgressChewingItOver",
  "summaryProgressSketchingAnOutline",
  "summaryProgressLaunching",
  "summaryProgressStargazing",
  "summaryProgressChartingACourse",
  "summaryProgressReachingApogee",
  "summaryProgressPlottingATrajectory",
  "summaryProgressNavigating",
];

function randomSummarizeVerb() {
  const key =
    SUMMARIZE_VERB_KEYS[Math.floor(Math.random() * SUMMARIZE_VERB_KEYS.length)];
  return t(key);
}

function setLoadingIndicator(element, label) {
  const wrapper = document.createElement("span");
  wrapper.className = "apogee-loading";
  const spinner = document.createElement("span");
  spinner.className = "apogee-spinner ico";
  spinner.innerHTML = ICONS.sparkle;
  const text = document.createElement("span");
  text.textContent = label;
  const dots = document.createElement("span");
  dots.className = "apogee-dots";
  text.appendChild(dots);
  wrapper.appendChild(spinner);
  wrapper.appendChild(text);
  element.textContent = "";
  element.appendChild(wrapper);
}

const throttledAnnounce = createAnnouncer((message) => {
  if (!a11yAnnouncer) return;
  a11yAnnouncer.textContent = "";
  a11yAnnouncer.textContent = message;
});

function announce(message) {
  // Trailing-edge, last-wins with dedup (#315): rapid state changes
  // collapse to one live-region update instead of chattering.
  throttledAnnounce(message);
}

// Markdown rendering (escape-then-allow-list plus a fail-closed sanitizer
// pass) lives in lib/util/markdown.js so node tests can exercise the
// untrusted-input paths directly. All innerHTML sinks for model output and
// cached summaries go through setMarkdownHtml() there.

document.addEventListener("click", (e) => {
  const anchor = e.target.closest?.("a[href^='http']");
  if (!anchor) return;
  const inCurrentPageView = anchor.closest("#summaryText, #answerBox");
  const inPastSummary = anchor.closest("#pastSummariesList");
  if (!inCurrentPageView && !inPastSummary) return;
  e.preventDefault();
  const url = anchor.getAttribute("href");
  const protocol = tryParseUrl(url)?.protocol;
  if (!protocol) return;
  if (protocol !== "http:" && protocol !== "https:") return;
  if (inCurrentPageView && activeTabId != null) {
    seekOrNavigate(activeTabId, url);
  } else {
    chrome.tabs.create({ url });
  }
});

// A timestamp link into the video already open in the tab seeks its player
// instead of reloading the page; anything else navigates as before.
async function seekOrNavigate(tabId, url) {
  try {
    const tab = await chrome.tabs.get(tabId);
    const seconds = seekSecondsFor(url, tab.url);
    if (seconds !== null) {
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId },
        func: seekVideoInPage,
        args: [seconds],
      });
      if (injection?.result === true) {
        await chrome.tabs.update(tabId, { active: true });
        return;
      }
    }
  } catch {
    // intent: no host access or player, fall back to navigating
  }
  chrome.tabs.update(tabId, { url, active: true });
}

function resetRemoteQuestionsAction() {
  const button = document.getElementById("generateRemoteQuestionsBtn");
  if (button) {
    button.classList.add("hidden");
    button.onclick = null;
  }
}

function resetQuestionCards() {
  setSuggestedQuestions([]);
}

function setSuggestedQuestions(questions) {
  if (questions.length > 0) resetRemoteQuestionsAction();
  questionHeading.textContent = t("suggestedPrompts");
  promptsCloseBtn.classList.remove("hidden");
  const container = document.getElementById("questionContainer");
  container.innerHTML = "";
  questions.slice(0, 2).forEach((text) => {
    const btn = document.createElement("button");
    btn.className = "prompt-card";
    btn.textContent = text;
    container.appendChild(btn);
  });
}

function setSuggestedQuestionsLoading() {
  questionHeading.textContent = t("suggestedPrompts");
  const container = document.getElementById("questionContainer");
  container.innerHTML = "";
  const btn = document.createElement("button");
  btn.className = "prompt-card";
  btn.disabled = true;
  btn.textContent = t("generatingSuggestedPrompts");
  container.appendChild(btn);
}

const PAST_SUMMARIES_SHOWN = 8;

function firstLineOf(text) {
  const lines = cleanModelOutput(text || "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  const line =
    lines.find((l) => !/^#{1,6}\s+/.test(l.trim())) || lines[0] || "";
  return line
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^[-*•]\s+/, "")
    .replace(/^\d+[.)]\s+/, "");
}

// Build a normalized export item from a past summary cache entry and stored questions.
function pastSummaryToExportItem(entry, text, stored = {}) {
  const { format, language, model } = parseSummaryCacheKey(entry.s);
  const suggestedQuestions =
    entry?.p && Array.isArray(stored[entry.p]) ? stored[entry.p] : [];
  return {
    title: entry.t || "",
    url: "",
    model,
    format,
    language,
    summary: text,
    suggestedQuestions,
  };
}

// One past-summary card for the history list. Shared by the recent-8 list
// and full-index search results so both stay in sync.
function buildPastSummaryCard(entry, text) {
  const makeButton = (className, label, iconName, title = label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = title;
    button.innerHTML = icon(iconName);
    return button;
  };

  // A group, not a button: the card holds real buttons
  // Button must not contain other button elements
  const card = document.createElement("div");
  card.className = "past-summary-card";
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", entry.t || firstLineOf(text));
  card.dataset.title = (entry.t || "").toLowerCase();
  card.dataset.cacheKey = entry.s;

  const textWrap = document.createElement("div");
  textWrap.className = "past-summary-text";

  if (entry.t) {
    const titleEl = document.createElement("div");
    titleEl.className = "past-summary-title";
    titleEl.setAttribute("dir", "auto");
    titleEl.textContent = entry.t;
    textWrap.appendChild(titleEl);
  }

  const preview = document.createElement("div");
  preview.className = "past-summary-preview";
  preview.setAttribute("dir", "auto");
  preview.textContent = firstLineOf(text);
  textWrap.appendChild(preview);

  const toggleBtn = makeButton(
    "past-summary-toggle",
    t("fullSummary"),
    "chevron",
    t("toggleFullSummary"),
  );
  toggleBtn.setAttribute("aria-expanded", "false");
  card.append(toggleBtn, textWrap);

  const toggleExpanded = () => {
    const expanded = card.classList.toggle("expanded");
    toggleBtn.setAttribute("aria-expanded", String(expanded));
    if (expanded) setMarkdownHtml(preview, text, { stored: true });
    else preview.textContent = firstLineOf(text);
  };
  // Enter and space toggle a normal click, so no keydown code needed
  // to handle them
  toggleBtn.addEventListener("click", toggleExpanded);
  card.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    toggleExpanded();
  });

  const copyMdBtn = makeButton("copy-btn", t("copyAsMarkdown"), "filetext");
  copyMdBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    copyToClipboard(
      formatSummaryAsMarkdown({
        title: entry.t || "",
        url: "",
        summary: text,
      }),
      copyMdBtn,
    );
  });

  const copyJsonBtn = makeButton("copy-btn", t("copyAsJson"), "download");
  copyJsonBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    try {
      const stored = entry.p ? await chrome.storage.local.get(entry.p) : {};
      copyToClipboard(
        formatSummaryAsJSON(pastSummaryToExportItem(entry, text, stored)),
        copyJsonBtn,
      );
    } catch (err) {
      console.error("Copy past summary as JSON error:", err);
    }
  });

  // The actions bar lives outside the collapsible preview, so this one
  // delete button serves both the collapsed (off) and expanded (open)
  // card states: inline in the row when collapsed, pinned top-right via
  // CSS when the card is expanded. Clicking anywhere else on the card
  // toggles it open (see the card click handler above).
  const deleteBtn = makeButton("delete-btn", t("deleteSummary"), "trash");
  deleteBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    pastSummariesController.invalidate({ clearCache: true });
    try {
      // One read-modify-write inside the storage module: a summary saved
      // between the key delete and the index update can no longer resurrect
      // the entry or orphan the keys.
      await removeCachedSummary(entry.s);
      await loadPastSummaries();
    } catch (err) {
      console.error("Delete past summary error:", err);
    }
  });

  const actions = document.createElement("div");
  actions.className = "past-summary-actions";
  actions.append(copyMdBtn, copyJsonBtn, deleteBtn);
  card.appendChild(actions);
  return card;
}

// One targeted read, bounded by the cache cap.
async function fetchPastSummaryTexts(entries) {
  const keys = entries.map((e) => e?.s).filter(Boolean);
  return keys.length > 0 ? await chrome.storage.local.get(keys) : {};
}

function renderPastSummaryCards(entries, stored) {
  pastSummariesList.innerHTML = "";

  let renderedCount = 0;

  for (const entry of entries) {
    const text = cleanModelOutput(stored[entry.s] || "");
    if (!text) continue;

    pastSummariesList.appendChild(buildPastSummaryCard(entry, text));
    renderedCount++;
  }

  if (renderedCount === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "past-summaries-empty";
    emptyMessage.textContent = t("noMatchingSummaries");
    pastSummariesList.appendChild(emptyMessage);
  }

  return renderedCount;
}

function hasActivePastSummaryFilters() {
  return Boolean(
    pastSummariesFilter?.value.trim() ||
    pastSummariesFrom?.value ||
    pastSummariesTo?.value ||
    (pastSummariesType && pastSummariesType.value !== "all") ||
    (pastSummariesSort && pastSummariesSort.value !== "newest"),
  );
}

const pastSummariesController = createPastSummariesController({
  readIndex: sweepExpiredSummaries,
  readTexts: fetchPastSummaryTexts,
  search: searchPastSummaries,
  clearSearchCache: clearPastSummariesSearchCache,
  recentCount: PAST_SUMMARIES_SHOWN,
  getFilters: () => ({
    from: pastSummariesFrom?.value || "",
    to: pastSummariesTo?.value || "",
    type: pastSummariesType?.value || "all",
    sort: pastSummariesSort?.value || "newest",
  }),
  renderRecent(entries, stored) {
    const renderedCount = renderPastSummaryCards(entries, stored);
    const showSection = renderedCount > 0 || hasActivePastSummaryFilters();

    pastSummariesSection.classList.toggle("hidden", !showSection);

    if (pastSummariesFilter) {
      pastSummariesFilter.classList.toggle("hidden", !showSection);
    }

    for (const filter of [
      pastSummariesFrom,
      pastSummariesTo,
      pastSummariesType,
      pastSummariesSort,
    ]) {
      filter?.classList.toggle("hidden", !showSection);
    }
  },
  renderResults(entries, stored) {
    renderPastSummaryCards(entries, stored);
    pastSummariesSection.classList.remove("hidden");
    pastSummariesFilter?.classList.remove("hidden");
  },
  onError: (err) => console.error("Past summaries filter error:", err),
});

async function loadPastSummaries() {
  if (pastSummariesFilter) pastSummariesFilter.value = "";
  updateRelevanceOption();
  await pastSummariesController.loadRecent();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (
    !changes.cacheOrder &&
    !Object.keys(changes).some((key) => key.startsWith("summary:"))
  ) {
    return;
  }
  pastSummariesController.invalidate({ clearCache: true });
  loadPastSummaries().catch((err) => console.error(err));
});

function updateRelevanceOption() {
  const relevanceOption = pastSummariesSort?.querySelector(
    'option[value="relevance"]',
  );

  if (!relevanceOption) return;

  const hasSearchQuery = Boolean(pastSummariesFilter?.value.trim());

  relevanceOption.disabled = !hasSearchQuery;

  if (!hasSearchQuery && pastSummariesSort.value === "relevance") {
    pastSummariesSort.value = "newest";
  }
}

if (pastSummariesFilter) {
  pastSummariesFilter.addEventListener("input", () => {
    updateRelevanceOption();
    pastSummariesController.input(pastSummariesFilter.value);
  });
}

updateRelevanceOption();
for (const filter of [
  pastSummariesFrom,
  pastSummariesTo,
  pastSummariesType,
  pastSummariesSort,
]) {
  filter?.addEventListener("change", () => {
    pastSummariesController
      .searchNow(pastSummariesFilter?.value || "")
      .catch((err) => console.error("Past summaries filter error:", err));
  });
}
pastSummariesReset?.addEventListener("click", () => {
  if (pastSummariesFilter) pastSummariesFilter.value = "";
  if (pastSummariesFrom) pastSummariesFrom.value = "";
  if (pastSummariesTo) pastSummariesTo.value = "";
  if (pastSummariesType) pastSummariesType.value = "all";
  if (pastSummariesSort) pastSummariesSort.value = "newest";

  updateRelevanceOption();

  pastSummariesController
    .loadRecent()
    .catch((err) => console.error("Past summaries reset error:", err));
});

function showSummarizingContext() {
  const heading = document.querySelector(
    '[data-i18n="summarizeThisPageHeading"]',
  );
  if (heading) {
    heading.textContent = t("summarizeThisPageHeading");
  }
  // Hide the review request while a new summary is being generated.
  reviewAsk?.classList.add("hidden");
  resetRemoteQuestionsAction();
  summaryCard.classList.remove("hidden");
  promptsSection.classList.add("hidden");
  chatSection.classList.add("hidden");
  resetQuestionCards();
  questionInput.value = "";
  answerBox.textContent = "";
  answerBox.classList.add("hidden");
  togglePromptsBtn.style.display = "none";
  setSummaryCopyButtonsVisible(false);
  updateTimeSavedBadge(null, null);
  setTokensPerSecBadge(tokensPerSecBadgeSummary, null);
  renderVideoSlides([]);
}

let selectedRunSource = "auto";

function ensureRunSourceToggle(pageData) {
  if (!homeView) return;
  let container = document.getElementById("runSourceToggle");
  const hasMedia =
    Boolean(pageData?.requiresDownloadAndTranscribe) ||
    (Array.isArray(pageData?.mediaCandidates) &&
      pageData.mediaCandidates.length > 0);
  if (!hasMedia) {
    if (container) container.classList.add("hidden");
    selectedRunSource = "auto";
    return;
  }
  if (!container) {
    container = document.createElement("div");
    container.id = "runSourceToggle";
    container.setAttribute("data-testid", "run-source-toggle");
    container.style.cssText =
      "display:flex;gap:6px;align-items:center;margin:8px 0;font-size:12px;";
    const label = document.createElement("span");
    label.textContent = "Source:";
    const pageBtn = document.createElement("button");
    pageBtn.type = "button";
    pageBtn.textContent = "Page";
    pageBtn.dataset.runSource = "page";
    const mediaBtn = document.createElement("button");
    mediaBtn.type = "button";
    mediaBtn.textContent = "Media";
    mediaBtn.dataset.runSource = "media";
    for (const btn of [pageBtn, mediaBtn]) {
      btn.addEventListener("click", () => {
        selectedRunSource = btn.dataset.runSource;
        for (const b of [pageBtn, mediaBtn]) {
          b.setAttribute(
            "aria-pressed",
            String(b.dataset.runSource === selectedRunSource),
          );
        }
      });
    }
    container.append(label, pageBtn, mediaBtn);
    homeView.appendChild(container);
  }
  if (selectedRunSource === "auto") {
    selectedRunSource = pageData?.requiresDownloadAndTranscribe
      ? "media"
      : "page";
  }
  container.classList.remove("hidden");
  for (const btn of container.querySelectorAll("button[data-run-source]")) {
    btn.setAttribute(
      "aria-pressed",
      String(btn.dataset.runSource === selectedRunSource),
    );
  }
}

async function seekActiveTabMedia(seconds) {
  if (typeof chrome === "undefined" || !chrome.scripting?.executeScript) return;
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (t) => {
        const media = document.querySelector("video, audio");
        if (media) {
          media.currentTime = t;
        }
      },
      args: [seconds],
    });
  } catch {
    // Best-effort seek.
  }
}

function renderVideoSlides(slides) {
  if (!summaryCard) return;
  let strip = document.getElementById("videoSlidesStrip");
  if (!Array.isArray(slides) || slides.length === 0) {
    if (strip) {
      strip.innerHTML = "";
      strip.classList.add("hidden");
    }
    return;
  }
  if (!strip) {
    strip = document.createElement("div");
    strip.id = "videoSlidesStrip";
    strip.setAttribute("data-testid", "video-slides");
    strip.style.cssText =
      "display:flex;gap:8px;overflow-x:auto;padding:6px 0;margin-bottom:8px;";
    summaryCard.insertBefore(strip, summaryText);
  }
  strip.innerHTML = "";
  strip.classList.remove("hidden");
  for (const slide of slides) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-seek-seconds", String(slide.seekSeconds));
    btn.style.cssText =
      "display:flex;flex-direction:column;align-items:flex-start;min-width:110px;padding:4px 6px;border-radius:6px;cursor:pointer;font-size:11px;";
    if (slide.imageDataUrl) {
      const img = document.createElement("img");
      img.src = slide.imageDataUrl;
      img.alt = slide.timestampLabel;
      img.style.cssText =
        "width:100px;height:56px;object-fit:cover;border-radius:4px;margin-bottom:4px;";
      btn.appendChild(img);
    }
    const tsSpan = document.createElement("span");
    tsSpan.textContent = slide.timestampLabel;
    btn.appendChild(tsSpan);
    btn.addEventListener("click", () => {
      seekActiveTabMedia(slide.seekSeconds);
    });
    strip.appendChild(btn);
  }
}

async function extractVideoKeyframes(mediaUrl, maxFrames = 4) {
  if (typeof document === "undefined" || !mediaUrl) return [];
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.preload = "metadata";
    video.crossOrigin = "anonymous";
    const cleanup = () => {
      video.removeAttribute("src");
      video.load?.();
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve([]);
    }, 3000);
    video.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve([]);
    };
    video.onloadedmetadata = async () => {
      clearTimeout(timer);
      const duration = Number(video.duration);
      if (!Number.isFinite(duration) || duration <= 0) {
        cleanup();
        resolve([]);
        return;
      }
      const frames = [];
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext?.("2d");
      if (!ctx) {
        cleanup();
        resolve([]);
        return;
      }
      const step = duration / (maxFrames + 1);
      for (let i = 1; i <= maxFrames; i++) {
        const ts = Math.round(step * i);
        await new Promise((res) => {
          video.onseeked = () => {
            try {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              frames.push({
                timestamp: ts,
                imageDataUrl: canvas.toDataURL("image/jpeg", 0.6),
              });
            } catch {
              // Tainted canvas or unsupported frame draw.
            }
            res();
          };
          video.currentTime = ts;
        });
      }
      cleanup();
      resolve(frames);
    };
    video.src = mediaUrl;
  });
}

function setBadgeLabel(el, label) {
  if (!el) return;
  el.textContent = label || "";
  el.classList.toggle("hidden", !label);
}

function setTimeSavedBadgeLabel(label) {
  setBadgeLabel(timeSavedBadge, label);
}

function updateTimeSavedBadge(pageData, summaryText) {
  const label = isVideoType(pageData?.type)
    ? formatVideoTimeSaved(pageData.durationSeconds, summaryText)
    : formatTimeSaved(pageData?.content, summaryText);
  setTimeSavedBadgeLabel(label);
}

function showTimeSavedFromInputs(inputs, summaryText) {
  setTimeSavedBadgeLabel(formatTimeSavedFromInputs(inputs, summaryText));
}

async function getTimeSavedInputsForTab(tab, state) {
  if (state?.timeSaved) return state.timeSaved;
  try {
    const pageData = await getPageData(tab);
    return timeSavedInputsFor(pageData);
  } catch (error) {
    console.warn("Could not restore time saved badge:", error);
    return null;
  }
}

function setTokensPerSecBadge(el, rate, elapsedMs) {
  setBadgeLabel(el, formatRunMetrics(rate, elapsedMs));
}

function statsHandlerFor(badge) {
  return (rate, elapsedMs) => setTokensPerSecBadge(badge, rate, elapsedMs);
}

function setSummaryCopyButtonsVisible(hasText) {
  copyMarkdownBtn?.classList.toggle("hidden", !hasText);
  resummarizeBtn?.classList.toggle("hidden", !hasText);
  exportBtn?.classList.toggle("hidden", !hasText);
}

async function copyToClipboard(text, btn) {
  if (!text || !btn) return false;
  try {
    await navigator.clipboard.writeText(text);
  } catch (err) {
    console.error("Copy to clipboard failed:", err);
    return false;
  }
  announce(t("copiedToClipboard"));
  const original = btn.innerHTML;
  btn.innerHTML = icon("check");
  clearTimeout(btn._copyResetTimer);
  btn._copyResetTimer = setTimeout(() => {
    btn.innerHTML = original;
  }, 1500);
  return true;
}

// Shared download step for the file exports.
function downloadTextFile({ filename, text, mimeType = "application/json" }) {
  const blob = new Blob([text], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

function currentExportPageData() {
  return currentSummarySource.text === currentSummaryText
    ? currentSummarySource.pageData
    : null;
}

// A reopened upload or paste has no page data left and must not borrow the tab's.
function customRunData(text) {
  const live = currentSummarySource.pageData;
  return live?.custom && currentSummarySource.text === text
    ? live
    : { custom: { title: "", url: "" } };
}

// Job ids are unique per run, so a later run retires the flag by itself.
function isCustomRunState(state) {
  return Boolean(state.customJobId) && state.customJobId === state.jobId;
}

const exportDialog = createExportDialog({
  dialog: document.getElementById("exportDialog"),
  t,
  announce,
  deliver: ({ format, filename, text, mimeType }) =>
    format === "pdf"
      ? openPrintTab(chrome, text)
      : downloadTextFile({ filename, text, mimeType }),
});

// Every past summary in cacheOrder, oldest first (#244). Entries without stored
// text are skipped, and the source URL stays empty — cache keys hold a one-way
// hash of it.
async function loadSavedExport() {
  const cacheOrder = await sweepExpiredSummaries();
  const stored = await chrome.storage.local.get(
    cacheOrder.flatMap((entry) => [entry?.s, entry?.p].filter(Boolean)),
  );

  const items = [];
  for (const entry of cacheOrder) {
    const text = entry?.s ? cleanModelOutput(stored[entry.s] || "") : "";
    if (!text) continue;
    items.push({
      ...pastSummaryToExportItem(entry, text, stored),
      date: entry.at ? new Date(entry.at).toISOString() : "",
      stored: true,
      label: entry.t || firstLineOf(text),
    });
  }
  return { items };
}

async function loadCurrentExport() {
  // Read before the first await, so a tab switch cannot mix two summaries.
  const summary = currentSummaryText;
  const pageData = currentExportPageData();
  const plain =
    currentSummarySource.text === summary && currentSummarySource.plain;
  const promptsKey = currentPromptsCacheKey;
  const language = currentSummaryLanguage;

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  const settings = await getSettings();
  const { title, url } = exportSource(pageData, tab);
  const prompts = promptsKey ? await chrome.storage.local.get(promptsKey) : {};

  const item = {
    title,
    url,
    model: getModelForSettings(settings),
    format: settings.responseFormat,
    language: language || settings.summaryLanguage,
    summary,
    suggestedQuestions: Array.isArray(prompts[promptsKey])
      ? prompts[promptsKey]
      : [],
    date: new Date().toISOString(),
    plain,
  };
  return { items: [item], rows: transcriptRows(pageData) };
}

exportSavedBtn?.addEventListener("click", () =>
  exportDialog.open({ batch: true, load: loadSavedExport }),
);

exportBtn?.addEventListener("click", () =>
  exportDialog.open({ load: loadCurrentExport }),
);

copyMarkdownBtn?.addEventListener("click", async () => {
  if (currentExportPageData()?.isExtractedFile) {
    await copyToClipboard(currentSummaryText, copyMarkdownBtn);
    return;
  }
  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  const { title, url } = exportSource(currentExportPageData(), tab);
  const markdown = formatSummaryAsMarkdown({
    title,
    url,
    summary: currentSummaryText,
  });

  copyToClipboard(markdown, copyMarkdownBtn);
});

copyAnswerBtn?.addEventListener("click", () =>
  copyToClipboard(currentAnswerText, copyAnswerBtn),
);
resummarizeBtn?.addEventListener("click", () => summarizeActivePage());

// One controller per stream slot keeps the cancel button, active stream id,
// and the hide race in one place. A stale job cannot hide a newer job's button.
let activeTranscriptionController = null;

window.addEventListener("pagehide", () => {
  activeTranscriptionController?.abort();
});

function createCancelControl(btn, getActiveId, setActiveId) {
  const show = (streamId) => {
    setActiveId(streamId);
    btn.textContent = t("cancel");
    btn.disabled = false;
    btn.classList.remove("hidden");
  };
  const hide = (streamId) => {
    if (streamId != null && getActiveId() !== streamId) return;
    setActiveId(null);
    btn.classList.add("hidden");
    modelProgress?.classList.add("hidden");
  };
  btn?.addEventListener("click", () => {
    if (btn === cancelSummarizeBtn && activeTranscriptionController) {
      btn.disabled = true;
      btn.textContent = t("cancelling");
      activeTranscriptionController.abort();
      return;
    }

    const streamId = getActiveId();
    if (!streamId) return;
    btn.disabled = true;
    btn.textContent = t("cancelling");
    cancelStream(streamId);
  });
  return { show, hide };
}

const summaryCancel = createCancelControl(
  cancelSummarizeBtn,
  () => activeSummarizeStreamId,
  (id) => (activeSummarizeStreamId = id),
);
const askCancel = createCancelControl(
  cancelAskBtn,
  () => activeAskStreamId,
  (id) => (activeAskStreamId = id),
);

function helpLink(message) {
  const link = document.createElement("a");
  link.className = "error-help-link";
  link.href = errorHelpUrl(message);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = t("webgpuWhatMeans");
  return link;
}

// Shared alert-role + docs/ERROR.md help link both error renderers apply.
function attachErrorAlert(target, message) {
  target.setAttribute("role", "alert");
  target.appendChild(helpLink(message));
}

// Every failure the user can see goes through here, so each one gets the alert role, the error styling, and a link into docs/ERROR.md.
function renderError(target, message) {
  const p = document.createElement("p");
  p.className = "error-message";
  p.textContent = message;
  attachErrorAlert(p, message);

  target.textContent = "";
  target.appendChild(p);
}

// Same link, for the one-line status spans in Settings that have no room for a paragraph.
function renderStatusError(target, message) {
  if (!target) return;
  target.textContent = `${message} `;
  attachErrorAlert(target, message);
}

function renderSummaryError(error) {
  console.error(error);
  renderError(summaryText, toUserMessage(error));
}

// Last-resort output (#415): every engine failed, so show the extracted
// page text instead of leaving the run empty.
function renderExtractedTextFallback(target, fallbackText) {
  target.textContent = "";
  const note = document.createElement("p");
  note.className = "error-message";
  note.textContent = t("showingExtractedText");
  target.appendChild(note);
  const body = document.createElement("p");
  body.textContent = fallbackText || t("noReadableText");
  target.appendChild(body);
  announce(t("extractedTextFallbackAnnouncement"));
}

// Shared summarize wiring for the page and custom-content jobs: reset the
// spinner, track the stream on the cancel button, consume into the summary
// view, and show extracted text when every engine fails. persistStream
// saves the job's per-attempt state and returns "superseded" when a newer
// job took over, which ends this job silently instead of falling back.
function summarizeJobRunner(settings, summarizeArgs, opts) {
  const {
    tab,
    jobId,
    promptsCacheKey,
    persistStream,
    onStreamStart,
    isCurrent,
    pageContext,
  } = opts;
  const kind = detectInputKind({
    type: summarizeArgs.type,
    isPdf: opts.isPdf,
    title: summarizeArgs.title,
    url: summarizeArgs.url,
  });
  const tokenCount = estimateTokens(summarizeArgs.content);
  const chain = resolveCandidateChain({ kind, tokenCount, settings });
  return runStreamingJob({
    settings,
    chain,
    content: summarizeArgs.content,
    reset: () => {
      if (isCurrent()) setLoadingIndicator(summaryText, randomSummarizeVerb());
    },
    start: (engine) => engine.summarize(summarizeArgs),
    persistStream: (streamId, _index, execution) =>
      persistStream(streamId, execution),
    onStreamStart,
    showCancel: (id) => {
      if (isCurrent()) summaryCancel.show(id);
    },
    hideCancel: summaryCancel.hide,
    consume: (stream, _index, execution) => {
      // Save the job's own page context: by the time the stream starts the
      // user may be on another tab, and currentPageData would describe it.
      const snapshot = pageContext ?? {
        pageData: currentPageData,
        language: currentSummaryLanguage,
        translationEngine: currentTranslationEngine,
      };
      const context = {
        pageData: snapshot.pageData,
        language: execution?.language ?? snapshot.language,
        translationEngine:
          execution?.translationEngine ?? snapshot.translationEngine,
      };
      if (isCurrent()) {
        currentSummaryLanguage = context.language;
        currentTranslationEngine = context.translationEngine;
      }
      return consumeSummaryStream(stream, {
        tab,
        promptsCacheKey: execution?.promptsCacheKey || promptsCacheKey,
        jobId,
        isCurrent,
        pageContext: context,
        settings,
        providerType: execution?.providerType || getProviderType(settings),
        pageType: summarizeArgs.type || "",
        selectionText:
          summarizeArgs.type === "selection" ? summarizeArgs.content || "" : "",
        focusKeyword: summarizeArgs.focusKeyword || "",
      });
    },
    renderFallback: (fallbackText) => {
      if (isCurrent()) renderExtractedTextFallback(summaryText, fallbackText);
    },
  });
}

async function returnHomeAfterCancel(tabId, jobId, isCurrent) {
  const state = jobId
    ? await saveViewStateIfJobMatches(
        tabId,
        jobId,
        { view: "homeView", subview: null, streamId: null, jobId: null },
        "summarizing",
      )
    : await saveViewState(tabId, {
        view: "homeView",
        subview: null,
        streamId: null,
        jobId: null,
      });
  if (!state || !isCurrent()) return;
  showOnlyView("homeView");
}

// A failed stream must not leave its id in the saved view state, or a later
// restore tries to attach to a dead stream and shows the spinner again.
async function clearFailedStreamState(
  tabId,
  jobId = null,
  subview = null,
  { streamId } = {},
) {
  if (tabId == null) return;
  try {
    if (jobId) {
      await saveViewStateIfJobMatches(
        tabId,
        jobId,
        { streamId: null },
        subview ?? "summarizing",
      );
      return;
    }
    // Without a job id, do not clear a stream that a different subview owns.
    if (subview) {
      await saveViewStateIfSubviewMatches(
        tabId,
        subview,
        { streamId: null },
        { streamId },
      );
      return;
    }
    await saveViewState(tabId, { streamId: null });
  } catch (error) {
    console.warn("Could not clear failed stream state:", error);
  }
}

function showSummaryContext(questions = []) {
  resetRemoteQuestionsAction();
  summaryView.classList.remove("ask-mode");
  summaryCard.classList.remove("hidden");
  promptsSection.classList.remove("hidden");
  questionHeading.textContent = t("suggestedPrompts");
  answerHeading.textContent = t("askApogee");
  setSuggestedQuestions(questions);
  chatSection.classList.remove("hidden");
  promptsCloseBtn.classList.remove("hidden");
  questionInput.classList.remove("hidden");
  sendBtn.classList.remove("hidden");
  answerBox.classList.add("hidden");
  questionInput.value = "";
  answerBox.textContent = "";
  togglePromptsBtn.style.display = "none";
  copyAnswerBtn.classList.add("hidden");

  // Recheck eligibility after the summary view becomes visible.
  void refreshReviewAsk();
}

function showAskContext() {
  // The review request belongs only to the summary view.
  reviewAsk?.classList.add("hidden");
  resetRemoteQuestionsAction();
  summaryView.classList.add("ask-mode");
  summaryCard.classList.add("hidden");
  promptsSection.classList.add("hidden");
  answerHeading.textContent = t("askApogee");
  resetQuestionCards();
  chatSection.classList.remove("hidden");
  questionInput.classList.remove("hidden");
  sendBtn.classList.remove("hidden");
  answerBox.classList.add("hidden");
  questionInput.value = "";
  answerBox.textContent = "";
  togglePromptsBtn.style.display = "none";
  copyAnswerBtn.classList.add("hidden");
  setTokensPerSecBadge(tokensPerSecBadgeAsk, null);
}

function showAnswerContext(question) {
  resetRemoteQuestionsAction();
  summaryView.classList.add("ask-mode");
  const container = document.getElementById("questionContainer");
  container.innerHTML = "";
  const btn = document.createElement("button");
  btn.className = "prompt-card";
  btn.disabled = true;
  btn.textContent = question;
  container.appendChild(btn);
  summaryCard.classList.add("hidden");
  promptsSection.classList.remove("hidden");
  questionHeading.textContent = t("questionTag");
  answerHeading.textContent = t("answerHeading");
  promptsCloseBtn.classList.add("hidden");
  togglePromptsBtn.style.display = "none";
  questionInput.classList.add("hidden");
  sendBtn.classList.add("hidden");
  answerBox.classList.remove("hidden");
  copyAnswerBtn.classList.add("hidden");
  setLoadingIndicator(answerBox, t("thinking"));
  setTokensPerSecBadge(tokensPerSecBadgeAsk, null);
}

function returnToAskAfterCancel(tabId) {
  showAskContext();
  saveViewState(tabId, { view: "summaryView", subview: "ask", streamId: null });
}

// Shared empty-summary fault (#467): blank model output renders the same
// visible error in the live run and on view-state restore, instead of a
// blank success. Callers add their own announce / badge / persistence.
function showEmptySummaryFault() {
  currentSummaryText = "";
  clearAskHistory();
  renderError(summaryText, EMPTY_SUMMARY_MESSAGE);
  setSummaryCopyButtonsVisible(false);
}

// Single builder for the finished summary view state so the empty and
// success paths cannot drift: empty text saves null time-saved inputs,
// non-empty text saves the current page inputs.
function buildSummaryCompletedState(
  tab,
  summaryText,
  { pageData, language, translationEngine },
) {
  const isSelection = pageData?.type === "selection";
  return {
    view: "summaryView",
    subview: "summary",
    url: tab.url,
    streamId: null,
    summaryText,
    timeSaved: summaryText
      ? timeSavedInputsFor({
          type: pageData?.type,
          durationSeconds: pageData?.durationSeconds,
          content: pageData?.content,
        })
      : null,
    summaryLanguage: language,
    translationEngine,
    isSelection,
    ...(isSelection ? { selectionText: pageData.content } : {}),
  };
}

// Single writer for the finished summary view state: a matching jobId
// guards against a superseded run, otherwise the state saves directly.
async function saveSummaryViewState(tabId, jobId, state) {
  if (jobId) {
    await saveViewStateIfJobMatches(tabId, jobId, state, "summarizing");
  } else {
    await saveViewState(tabId, state);
  }
}

async function consumeSummaryStream(
  stream,
  {
    tab,
    promptsCacheKey,
    jobId,
    isCurrent = () => true,
    pageContext = null,
    settings,
    providerType,
    pageType = "",
    selectionText = "",
    focusKeyword = "",
    customRun = false,
  },
) {
  // A job supplies the page context captured when it started, so a tab
  // switch while the engine was loading cannot swap in another tab's page
  // data. Restores capture it here, while their view is still current.
  const context =
    pageContext ??
    (isCurrent()
      ? {
          pageData: currentPageData,
          language: currentSummaryLanguage,
          translationEngine: currentTranslationEngine,
        }
      : null);
  const text = await renderSummaryStream(stream, (text) => {
    if (isCurrent()) setMarkdownHtml(summaryText, text);
  });
  if (!context) return text;

  // Persist a completed run against its original tab even if the panel
  // has switched to a different view while the stream was running.
  const hasSummary = !!text.trim();
  if (isCurrent()) {
    if (hasSummary) {
      currentSummaryText = text;
      clearAskHistory();
      currentSummarySource = {
        text,
        pageData: customRun ? customRunData(text) : context.pageData,
      };
      makeSummaryPassagesFocusable();
      showSummaryContext();
      setSummaryCopyButtonsVisible(true);
      updateResummarizeHint();
      updateTimeSavedBadge(context.pageData, text);
    } else {
      showEmptySummaryFault();
      announce(EMPTY_SUMMARY_MESSAGE);
      updateTimeSavedBadge(null, null);
    }
  }
  await saveSummaryViewState(
    tab.id,
    jobId,
    buildSummaryCompletedState(tab, hasSummary ? text : "", context),
  );
  if (!hasSummary || !isCurrent()) return hasSummary ? text : "";

  currentPromptsCacheKey = promptsCacheKey;
  if (/:p(?:openrouter|opencode)(?=:|$)/.test(promptsCacheKey || "")) {
    if (settings) {
      // The automatic remote job may be off or still running. This shows any
      // saved questions, or the explicit button when the user has to ask for
      // them themselves.
      await restoreSuggestedPrompts({
        promptsCacheKey,
        tab,
        summary: text,
        settings,
        persist: false,
        providerType,
        pageType,
        selectionText,
        focusKeyword,
        isCurrent,
      });
    }
    return text;
  }
  setSuggestedQuestionsLoading();

  const { [promptsCacheKey]: existingQuestions } =
    await chrome.storage.local.get(promptsCacheKey);
  if (isCurrent() && existingQuestions !== undefined) {
    setSuggestedQuestions(
      Array.isArray(existingQuestions) ? existingQuestions : [],
    );
  }
  return text;
}

async function extractAndCopyPage() {
  showOnlyView("summaryView");
  showSummarizingContext();
  setLoadingIndicator(summaryText, t("extracting"));

  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await ensureTabUrl(tab);

    const result = await chrome.runtime.sendMessage({
      target: "service-worker",
      action: "extract-only",
      payload: { tab },
    });
    if (result?.error) {
      renderError(summaryText, result.error);
      return;
    }

    const content = result?.content || "";
    summaryText.textContent = content;
    currentSummaryText = content;
    currentPageData = result;
    // Raw page text, not Markdown. Not on pageData: a later summary reuses it.
    currentSummarySource = { text: content, pageData: result, plain: true };

    setSummaryCopyButtonsVisible(!!content.trim());
    updateExtractorChip(result);
    announce(t("textExtracted"));

    const copied = await copyToClipboard(content, copyMarkdownBtn);
    if (!copied) {
      // Reuse the time-saved badge slot: auto-copy can fail when the
      // user-activation window expires on slow pages/PDFs, and this is the
      // only visible badge in the summary view.
      setTimeSavedBadgeLabel(t("pressCopyHint"));
      announce(t("textExtractedPressCopy"));
    }
  } catch (error) {
    renderError(summaryText, toUserMessage(error));
  }
}

async function summarizeActivePage() {
  const startToken = summaryStartGate.tryStart();
  if (!startToken) return;
  let startedStreamId = null;
  let jobId = null;
  let tab = null;
  // "Current" means the panel is showing this job's tab. The restore epoch
  // cannot be used here: leaving and returning to the same tab bumps it, and
  // the job must be allowed to finish on the tab it belongs to.
  const isCurrent = () =>
    tab?.id != null &&
    tab.id === activeTabId &&
    pageKey(tab.url) === pageKey(activePageUrl);
  try {
    // Optional host permissions must be requested while the Summarize click
    // still carries user activation. Do this before the first await instead
    // of waiting for tab/cache/settings extraction to finish.
    const mediaUrlForPermission = activeTabUrl || currentPageData?.url || "";
    const mediaPermissionPromise = isDirectMediaUrl(mediaUrlForPermission)
      ? requestSiteAccessFromGesture(mediaUrlForPermission)
      : null;

    if (activeSummarizeStreamId) {
      cancelStream(activeSummarizeStreamId);
    }
    homeView.classList.add("hidden");
    summaryView.classList.remove("hidden");
    showSummarizingContext();
    setLoadingIndicator(summaryText, randomSummarizeVerb());

    jobId = `summary-${crypto.randomUUID()}`;
    [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await ensureTabUrl(tab);
    if (mediaPermissionPromise) {
      const granted = await mediaPermissionPromise;
      if (!granted) {
        throw new UserFacingError(
          permissionBlockedMessage(mediaUrlForPermission),
        );
      }
      if (tab.url !== mediaUrlForPermission) {
        throw new UserFacingError(
          "The active tab changed during the media permission request. Click Summarize again.",
        );
      }
    }
    activeTabUrl = tab.url || activeTabUrl;
    activeSummaryJob = { tabId: tab?.id, jobId };
    await saveViewState(tab.id, {
      view: "summaryView",
      subview: "summarizing",
      url: tab.url,
      streamId: null,
      jobId,
      summaryText: "",
      timeSaved: null,
      promptsCacheKey: null,
      // Start every job from a clean context: a previous selection summary in
      // this tab must not relabel or leak into this one.
      pageType: "",
      focusKeyword: "",
      isSelection: false,
      selectionText: "",
    });
    const settings = await getSettings();
    const model = getModelForSettings(settings);
    currentSummaryLanguage = settings.summaryLanguage;
    currentTranslationEngine = settings.translationEngine;
    // Reuse extracted content already in memory or the content cache, so a
    // re-summarize in another format only re-runs the model (#177).
    // A previous selection summary lives only in memory and is summarized
    // through the selection path: clear it so a page summarize extracts the
    // page itself instead of re-summarizing stale selected text.
    if (currentPageData?.type === "selection") currentPageData = null;
    const pageData = await getPageData(tab);

    if (!pageData) {
      renderError(summaryText, COULD_NOT_READ_THIS_PAGE_ERROR_MSG);
      return;
    }
    ensureRunSourceToggle(pageData);
    const wantsMediaRun =
      pageData.type === "media" ||
      (pageData.requiresDownloadAndTranscribe &&
        selectedRunSource !== "page") ||
      (selectedRunSource === "media" &&
        Array.isArray(pageData.mediaCandidates) &&
        pageData.mediaCandidates.length > 0);

    if (pageData.type === "media") {
      const mediaResult = await transcribeMediaInput({ url: pageData.url });
      const keyframes = await extractVideoKeyframes(pageData.url);
      const paired = pairKeyframesWithTranscript(
        keyframes,
        mediaResult.segments || [],
      );
      renderVideoSlides(paired.slides);
      pageData.content = paired.markdown
        ? `${mediaResult.transcript}\n\n${paired.markdown}`
        : mediaResult.transcript;
    } else if (wantsMediaRun && pageData.requiresDownloadAndTranscribe) {
      const socialResult = await resolveSocialVideoDownloadTranscribe(
        pageData.socialVideo
          ? { ...pageData.socialVideo, mediaUrl: pageData.mediaUrl }
          : pageData.url,
        {
          downloadAndTranscribeFn: async (mediaUrl) => {
            const res = await transcribeMediaInput({ url: mediaUrl });
            const keyframes = await extractVideoKeyframes(mediaUrl);
            const paired = pairKeyframesWithTranscript(
              keyframes,
              res.segments || [],
            );
            renderVideoSlides(paired.slides);
            return paired.markdown
              ? `${res.transcript}\n\n${paired.markdown}`
              : res.transcript;
          },
        },
      );
      if (socialResult?.transcript) {
        pageData.content = socialResult.transcript;
      }
    } else if (wantsMediaRun && pageData.mediaCandidates?.length > 0) {
      const targetUrl = pageData.mediaCandidates[0].src;
      const mediaResult = await transcribeMediaInput({ url: targetUrl });
      const keyframes = await extractVideoKeyframes(targetUrl);
      const paired = pairKeyframesWithTranscript(
        keyframes,
        mediaResult.segments || [],
      );
      renderVideoSlides(paired.slides);
      pageData.content = paired.markdown
        ? `${mediaResult.transcript}\n\n${paired.markdown}`
        : mediaResult.transcript;
    }
    if (!pageData.isPdf && !pageData.content) {
      renderError(summaryText, NOTHING_TO_SUMMARIZE_ERROR_MSG);
      return;
    }

    // Gate on type support (#319, #390): the input is hidden for multi-tab
    // pages, but a value typed before the type resolves (or left over) must
    // not fragment the cache or ride along in job payloads the prompt path
    // ignores.
    const focusKeyword = getGatedFocusKeyword(pageData?.type);

    const pageType = pageData?.type || "";
    const selectionText =
      pageType === "selection" ? pageData.content || "" : "";

    const { cacheKey, promptsCacheKey } = await getSummaryAndPromptsCacheKeys(
      tab.url,
      settings,
      model,
      focusKeyword,
      { pageType, selectionText },
    );
    const finalize = {
      cacheKey,
      promptsCacheKey,
      pageType,
      ...(pageType === "selection" ? { isSelection: true, selectionText } : {}),
      persist: await shouldPersist(tab.url),
      persistUrl: tab.url,
      providerType: getProviderType(settings),
      host: settings.ollamaHost,
      notifyOnFinish: false,
      language: settings.summaryLanguage,
      translationEngine: settings.translationEngine,
      jobId,
      tabId: tab.id,
    };

    if (pageData.isPdf) {
      // getPageData already filled the PDF text on a cache hit; extract
      // only when it is still missing (#177).
      let pdfContent = pageData.content;
      if (!pdfContent) {
        if (tab?.url) {
          await ensurePermissionsOrThrow(tab.url);
        }
        setLoadingIndicator(summaryText, t("extractingPdf"));
        try {
          pdfContent = await extractPdfContent(tab);
        } catch (err) {
          const msg = err?.message || String(err);
          if (msg.startsWith("PDF_TOO_LARGE:")) {
            renderError(summaryText, PDF_TOO_LARGE_ERROR_MSG);
            return;
          }
          throw err;
        }
        if (!pdfContent) {
          renderError(summaryText, COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG);
          return;
        }
      }
      pageData.content = pdfContent;
    }
    {
      const pageContext = {
        pageData: currentPageData,
        language: currentSummaryLanguage,
        translationEngine: currentTranslationEngine,
      };
      const domSnapshot =
        pageType !== "selection" && typeof pageData.domSnapshot === "string"
          ? pageData.domSnapshot
          : "";
      const summarizeArgs = {
        title: pageData.title,
        url: pageData.url,
        content: pageData.content,
        mode: settings.responseFormat,
        type: pageData.isPdf ? undefined : pageData.type,
        language: settings.summaryLanguage,
        translationEngine: settings.translationEngine,
        focusKeyword,
        domSnapshot,
        finalize,
        onStats: statsHandlerFor(tokensPerSecBadgeSummary),
      };
      // The whole attempt runs inside the fallback (#415): local HTTP
      // engines report failure mid-stream, after the start handshake
      // already resolved, so retrying only the start call would never
      // reach the next engine.
      const result = await summarizeJobRunner(settings, summarizeArgs, {
        tab,
        jobId,
        promptsCacheKey,
        isPdf: pageData.isPdf,
        isCurrent,
        pageContext,
        persistStream: async (streamId, execution) => {
          const activeJobState = await saveViewStateIfJobMatches(
            tab.id,
            jobId,
            {
              view: "summaryView",
              subview: "summarizing",
              url: tab.url,
              streamId,
              promptsCacheKey: execution?.promptsCacheKey || promptsCacheKey,
              pageType,
              focusKeyword,
              isSelection: pageType === "selection",
              selectionText,
              summaryLanguage: execution?.language ?? settings.summaryLanguage,
              translationEngine:
                execution?.translationEngine ?? settings.translationEngine,
              ...(execution
                ? {
                    providerType: execution.providerType,
                    model: execution.model,
                  }
                : {}),
            },
            "summarizing",
          );
          if (!activeJobState) {
            const latestState = await loadViewState(tab.id);
            if (latestState?.jobId !== jobId) return "superseded";
          }
          return "done";
        },
        onStreamStart: (streamId) => {
          startedStreamId = streamId;
          summaryStartGate.release(startToken);
        },
      });
      if (result !== "done") return;
    }

    if (isCurrent()) announce(t("summaryReady"));
  } catch (error) {
    const jobTabId = tab?.id ?? activeTabId;
    if (error instanceof StreamCancelledError) {
      await returnHomeAfterCancel(jobTabId, jobId, isCurrent);
    } else {
      if (isCurrent()) renderSummaryError(error);
      await clearFailedStreamState(jobTabId, jobId);
    }
  } finally {
    if (activeSummaryJob?.jobId === jobId) activeSummaryJob = null;
    summaryStartGate.release(startToken);
    summaryCancel.hide(startedStreamId);
    // A tab switched to during this run was skipped, so check it again.
    if (tab?.id !== activeTabId) scheduleAutoSummarize();
  }
}

const EMPTY_ANSWER_MESSAGE = t("emptyAnswer");

const EMPTY_SUMMARY_MESSAGE = t("emptySummary");

async function consumeAnswerStream(stream, { tab, question, streamId }) {
  let fullText = "";
  let started = false;
  for await (const chunk of stream) {
    fullText += chunk;
    const cleaned = cleanModelOutput(fullText);
    if (!started && cleaned.trim() === "") continue;
    if (!started) {
      answerBox.textContent = "";
      started = true;
    }
    answerBox.textContent = cleaned;
  }
  const finalText = cleanModelOutput(fullText);
  const hasAnswer = !!finalText.trim();
  if (hasAnswer)
    setMarkdownHtml(answerBox, linkifyTimestamps(finalText, tab.url));
  else renderError(answerBox, EMPTY_ANSWER_MESSAGE);

  currentAnswerText = finalText;
  if (hasAnswer) {
    askHistory.push({ question, answer: currentAnswerText });
    if (askHistory.length > MAX_HISTORY_TURNS) {
      askHistory = askHistory.slice(-MAX_HISTORY_TURNS);
    }
  }
  copyAnswerBtn.classList.toggle("hidden", !hasAnswer);
  announce(hasAnswer ? t("answerReady") : EMPTY_ANSWER_MESSAGE);

  await saveViewStateIfSubviewMatches(
    tab.id,
    "answer",
    {
      subview: "answer",
      url: tab.url,
      streamId: null,
      question,
      answerText: finalText,
    },
    { streamId },
  );
  return finalText;
}

async function submitQuestion(question) {
  const trimmed = question.trim();
  if (!trimmed) {
    questionInput.focus();
    return;
  }
  const startToken = askStartGate.tryStart();
  if (!startToken) return;
  let startedStreamId = null;
  let tab = null;
  try {
    if (activeAskStreamId) {
      cancelStream(activeAskStreamId);
    }
    showAnswerContext(trimmed);

    [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    await saveViewState(tab.id, {
      view: "summaryView",
      subview: "answer",
      url: tab.url,
      streamId: null,
      question: trimmed,
      answerText: "",
    });
    const pageData = await resolveAskPageData({
      tab,
      currentPageData,
      currentSummaryText,
      getPageDataFn: getPageData,
    });
    currentPageData = pageData;
    const nextAskKey = getAskContextKey(pageData, currentSummaryText);
    if (askHistoryContextKey !== nextAskKey) {
      askHistory = [];
      askHistoryContextKey = nextAskKey;
    }

    const settings = await getSettings();
    const content = buildFollowupContext({
      sourceContent: pageData.content || currentSummaryText,
      currentSummaryText,
      conversationHistory: askHistory,
    });
    if (!content) {
      throw new Error("Could not extract enough page content to answer.");
    }

    const askArgs = {
      title: pageData.title,
      url: pageData.url,
      content,
      question: trimmed,
      language: settings.summaryLanguage,
      translationEngine: settings.translationEngine,
      onStats: statsHandlerFor(tokensPerSecBadgeAsk),
    };
    const kind = INPUT_KINDS.ASK;
    const tokenCount = estimateTokens((content || "") + " " + trimmed);
    const chain = resolveCandidateChain({ kind, tokenCount, settings });
    await runStreamingJob({
      settings,
      chain,
      content,
      reset: () => showAnswerContext(trimmed),
      start: (engine) => engine.ask(askArgs),
      persistStream: async (streamId, _index, execution) => {
        await saveViewState(tab.id, {
          view: "summaryView",
          subview: "answer",
          url: tab.url,
          streamId,
          question: trimmed,
          ...(execution
            ? {
                providerType: execution.providerType,
                model: execution.model,
                summaryLanguage: execution.language,
                translationEngine: execution.translationEngine,
              }
            : {}),
        });
        return "done";
      },
      onStreamStart: (streamId) => {
        startedStreamId = streamId;
        askStartGate.release(startToken);
      },
      showCancel: askCancel.show,
      hideCancel: askCancel.hide,
      consume: (stream) =>
        consumeAnswerStream(stream, {
          tab,
          question: trimmed,
          streamId: startedStreamId,
        }),
      renderFallback: (fallbackText) =>
        renderExtractedTextFallback(answerBox, fallbackText),
    });
  } catch (error) {
    const jobTabId = tab?.id ?? activeTabId;
    if (error instanceof StreamCancelledError) {
      returnToAskAfterCancel(jobTabId);
    } else {
      console.error(error);
      renderError(answerBox, toUserMessage(error));
      // Only clear the answer view. A summary may have started in the same tab
      // while this stream was finishing.
      await clearFailedStreamState(jobTabId, null, "answer", {
        streamId: startedStreamId,
      });
    }
  } finally {
    askStartGate.release(startToken);
    askCancel.hide(startedStreamId);
  }
}

async function checkConnection() {
  const settings = await getSettings();
  const provider = getProvider(settings);
  return await provider.checkReady();
}

// Reflect what llama-server reported back into the model field.
// A single-model server has no list to choose from, so the field is filled in
// from the server instead. Router mode and multi-model proxies report several;
// then a picker appears above the field, while the field stays editable for
// names detection cannot cover: a proxy such as llama-swap routing by model
// name, or a build whose /v1/models says something unhelpful. Auto-fill only
// touches an empty field, which is what keeps a name the user typed, and a
// name detected earlier, from being overwritten on the next health check.
// Clearing the field asks for detection again.
function updateLlamaModelUI(settings, status) {
  if (settings.provider !== PROVIDERS.LLAMACPP) return;
  if (!llamaModelInput) return;

  const detected = Array.isArray(status?.models) ? status.models : [];

  if (detected.length > 0 && !llamaModelInput.value.trim()) {
    llamaModelInput.value = detected[0];
    saveSettings({ llamaModel: detected[0] }).catch((err) =>
      console.error("Saving the detected llama.cpp model failed:", err),
    );
  }

  if (!status?.ready) {
    llamaModelPicker?.setModels([], "");
    if (llamaModelStatus) {
      renderStatusError(llamaModelStatus, t("llamaNotConnected"));
    }
    return;
  }

  llamaModelPicker?.setModels(
    detected,
    llamaModelInput.value.trim() || settings.llamaModel || "",
  );

  if (!llamaModelStatus) return;

  llamaModelStatus.removeAttribute("role");
  if (detected.length === 0) {
    // /health answered but the model lookup did not, which is what a wrong API key looks like: reachable, but nothing readable behind it.
    llamaModelStatus.textContent = settings.llamaApiKey
      ? t("llamaModelUnreadable")
      : t("llamaModelNameMissing");
    return;
  }

  if (detected.length > 1) {
    // The reported context window belongs to one model, so showing it here
    // would imply it applies to every choice in the picker.
    llamaModelStatus.textContent = t("llamaModelsAvailable", [
      String(detected.length),
    ]);
    return;
  }

  const context = status.contextTokens
    ? t("modelContextTokens", [status.contextTokens.toLocaleString()])
    : t("contextWindowMissing");
  llamaModelStatus.textContent = t("llamaModelDetected", [context]);
}

function updateLocalModelList(settings, status) {
  if (settings.provider !== PROVIDERS.LOCAL) return;

  const liveModels = Array.isArray(status?.models) ? status.models : [];
  if (liveModels.length > 0) {
    const names = liveModels.includes(settings.localModel)
      ? liveModels
      : [settings.localModel, ...liveModels];
    buildLocalModelUI(
      settings.localModel,
      names.map((name) => ({ id: name, label: name })),
    );
    if (localModelStatus) {
      localModelStatus.removeAttribute("role");
      localModelStatus.textContent =
        liveModels.length === 1
          ? t("ollamaModelFound")
          : t("ollamaModelsFound", [String(liveModels.length)]);
    }
  } else {
    buildLocalModelUI(settings.localModel, LOCAL_MODELS);
    if (localModelStatus) {
      renderStatusError(
        localModelStatus,
        status?.error
          ? status.error
          : status?.ready
            ? t("ollamaNoModels")
            : t("ollamaDefaultModels"),
      );
    }
  }
}

function updateConnectionUI(connected) {
  const text = connected ? t("connected") : t("disconnected");
  const cls = connected ? "status-dot connected" : "status-dot disconnected";
  for (const id of [
    "homeStatusText",
    "settingsStatusText",
    "summaryStatusText",
  ]) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
  for (const id of ["homeStatusDot", "settingsStatusDot", "summaryStatusDot"]) {
    const el = document.getElementById(id);
    if (el) el.className = cls;
  }
}

function showOnlyView(view) {
  if (view !== "summaryView") {
    activeTranscriptionController?.abort();

    const notice = document.getElementById("transcriptionNotice");
    if (notice) {
      notice.textContent = "";
      notice.classList.add("hidden");
    }
  }

  resetRemoteQuestionsAction();
  homeView.classList.toggle("hidden", view !== "homeView");
  summaryView.classList.toggle("hidden", view !== "summaryView");
  settingsView.classList.toggle("hidden", view !== "settingsView");
  contactView.classList.toggle("hidden", view !== "contactView");
  // A rejection from an earlier visit is stale by the time the user comes
  // home, so clear it rather than let it reappear (#472).
  if (view === "homeView") setFileUploadError();

  const target = document.getElementById(view);
  if (!target) return;

  const active = document.activeElement;
  if (
    target.contains(active) &&
    !active.closest(".hidden, [hidden], :disabled")
  ) {
    return;
  }

  const control = target.querySelector("[data-view-focus]");
  control?.focus({ preventScroll: true });
  if (document.activeElement !== control) {
    target.focus({ preventScroll: true });
  }
}

async function updateSummarizeShortcutHint() {
  if (!summarizeShortcutHint || typeof chrome.commands?.getAll !== "function") {
    return;
  }
  const commands = await chrome.commands.getAll();
  const command = commands.find((c) => c.name === "summarize-page");
  if (command?.shortcut) {
    summarizeShortcutHint.textContent = command.shortcut;
    summarizeShortcutHint.classList.remove("hidden");
  } else {
    summarizeShortcutHint.classList.add("hidden");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  void initTranscriptionSettings();
  void initRemoteSettings({
    onChange: async (provider) => {
      const settings = await getSettings();
      if (settings.provider !== provider) return;
      const status = await checkConnection();
      updateConnectionUI(status?.ready === true);
    },
  });
  try {
    applyI18nToDom(document);
  } catch (err) {
    console.error("i18n hydration failed:", err);
  }
  if (process.env.TARGET_BROWSER === "firefox") {
    webllmProviderOption?.classList.add("hidden");
  }

  try {
    loadPastSummaries().catch((err) => console.error(err));
    updateSummarizeShortcutHint().catch((err) => console.error(err));

    const settings = await getSettings();
    await applySettingsToUI(settings);

    checkConnection()
      .then((status) => {
        updateConnectionUI(status?.ready === true);
        updateLocalModelList(settings, status);
        updateLlamaModelUI(settings, status);
      })
      .catch((err) => console.error(err));

    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    // Set up the header chrome before content restore: a restore failure
    // must never leave the header buttons permanently hidden.
    if (!isSidePanelSurface && typeof sidePanelOpenFunction() === "function") {
      setSidePanelButtons({ panelOpen: false, available: true });
    }
    try {
      await restoreTabView(tab, settings);
    } catch (err) {
      console.error("Tab restore failed:", err);
    }

    const sidePanelOpen = await isSidePanelOpenForTab(tab?.id);
    if (
      !isSidePanelSurface &&
      !sidePanelOpen &&
      typeof sidePanelOpenFunction() === "function"
    ) {
      setSidePanelButtons({ panelOpen: false, available: true });
    } else {
      setSidePanelButtons({
        panelOpen: sidePanelOpen,
        available: typeof sidePanelOpenFunction() === "function",
      });
    }

    // Unsummarized tabs fall through to home; summarized tabs re-render
    // their saved summary plus suggested prompts.
    async function restoreTabView(tab, settings) {
      if (tab?.id !== activeTabId || (tab?.url && tab.url !== activePageUrl)) {
        activeTranscriptionController?.abort();

        const notice = document.getElementById("transcriptionNotice");
        if (notice) {
          notice.textContent = "";
          notice.classList.add("hidden");
        }
      }

      const epoch = ++tabViewEpoch;
      const stale = () => epoch !== tabViewEpoch;
      activeTabId = tab?.id;
      activeTabUrl = tab?.url || "";
      await ensureTabUrl(tab);
      if (stale()) return;
      activePageUrl = tab?.url;
      activeTabUrl = tab?.url || activeTabUrl;
      // Same reasoning as the tab-switch and navigation resets above, for
      // a fresh open on another page: the panel document survives, the
      // input still holds the old keyword, and neither listener runs.
      clearKeywordOnPageChange(tab?.id, tab?.url);
      if (tab?.url) {
        setLinkifyOriginFromUrl(tab.url);
      }
      try {
        let state = await loadViewState(tab.id);
        if (stale()) return;

        if (state?.isSelection && state.selectionText) {
          currentPageData = {
            title: tab.title || t("selectedText"),
            url: tab.url,
            content: state.selectionText,
            type: "selection",
            isPdf: false,
          };
          updateExtractorChip(currentPageData);
        }

        // A job that is still extracting or loading its model has no
        // streamId yet. If it belongs to this tab, show its spinner instead
        // of falling through to home and hiding the run.
        if (
          state &&
          state.subview === "summarizing" &&
          !state.streamId &&
          state.urlHash === (await hashUrl(tab.url)) &&
          activeSummaryJob?.tabId === tab.id &&
          activeSummaryJob.jobId === state.jobId
        ) {
          showOnlyView("summaryView");
          showSummarizingContext();
          setLoadingIndicator(summaryText, randomSummarizeVerb());
          return;
        }

        if (
          state &&
          state.urlHash === (await hashUrl(tab.url)) &&
          state.streamId
        ) {
          currentSummaryLanguage =
            state.summaryLanguage ?? settings.summaryLanguage;
          currentTranslationEngine =
            state.translationEngine ?? settings.translationEngine;
          if (state.subview === "summarizing") {
            const restoringStreamId = state.streamId;
            showOnlyView("summaryView");
            showSummarizingContext();
            setLoadingIndicator(summaryText, randomSummarizeVerb());
            summaryCancel.show(restoringStreamId);
            let resumeFromCompletedState = false;
            try {
              await getPageData(tab);
              await consumeSummaryStream(
                attachToStream(state.streamId, {
                  onStats: statsHandlerFor(tokensPerSecBadgeSummary),
                }),
                {
                  tab,
                  promptsCacheKey: state.promptsCacheKey,
                  jobId: state.jobId,
                  isCurrent: () => !stale(),
                  settings,
                  providerType: state.providerType,
                  pageType: state.pageType || "",
                  selectionText: state.isSelection
                    ? state.selectionText || ""
                    : "",
                  focusKeyword: state.focusKeyword || "",
                  customRun: isCustomRunState(state),
                },
              );
            } catch (error) {
              if (error instanceof StreamCancelledError) {
                if (!stale())
                  await returnHomeAfterCancel(
                    tab.id,
                    state.jobId,
                    () => !stale(),
                  );
              } else {
                const completedState = await loadViewState(tab.id);
                if (
                  state.jobId &&
                  completedState?.jobId === state.jobId &&
                  completedState.subview === "summary" &&
                  !completedState.streamId &&
                  completedState.summaryText
                ) {
                  state = completedState;
                  resumeFromCompletedState = true;
                } else {
                  if (!stale()) renderSummaryError(error);
                  if (state.jobId) {
                    await saveViewStateIfJobMatches(
                      tab.id,
                      state.jobId,
                      { streamId: null },
                      "summarizing",
                    );
                  } else {
                    await clearFailedStreamState(
                      tab.id,
                      null,
                      state.subview ?? undefined,
                    );
                  }
                }
              }
            } finally {
              summaryCancel.hide(restoringStreamId);
            }
            if (stale()) return;
            if (!resumeFromCompletedState) return;
          }

          if (state.subview === "answer") {
            const restoringStreamId = state.streamId;
            showOnlyView("summaryView");
            showAnswerContext(state.question || "");
            askCancel.show(restoringStreamId);
            try {
              await consumeAnswerStream(
                attachToStream(state.streamId, {
                  onStats: statsHandlerFor(tokensPerSecBadgeAsk),
                }),
                {
                  tab,
                  question: state.question || "",
                  streamId: restoringStreamId,
                },
              );
            } catch (error) {
              if (error instanceof StreamCancelledError) {
                if (!stale()) returnToAskAfterCancel(tab.id);
              } else {
                console.error(error);
                if (!stale()) renderError(answerBox, toUserMessage(error));
                // Only clear the answer view. A summary may have started in the
                // same tab while this restore was failing.
                await clearFailedStreamState(tab.id, null, "answer", {
                  streamId: restoringStreamId,
                });
              }
            } finally {
              if (!stale()) askCancel.hide(restoringStreamId);
            }
            return;
          }
        }

        if (state && state.urlHash === (await hashUrl(tab.url))) {
          if (stale()) return;
          if (state.view === "settingsView") {
            showOnlyView("settingsView");
            return;
          }
          if (state.view === "contactView") {
            showOnlyView("contactView");
            return;
          }
          if (state.view === "summaryView") {
            if (state.subview === "answer" && state.question) {
              showOnlyView("summaryView");
              showAnswerContext(state.question);
              currentAnswerText = cleanModelOutput(state.answerText || "");
              if (currentAnswerText.trim()) {
                setMarkdownHtml(
                  answerBox,
                  linkifyTimestamps(currentAnswerText, tab.url),
                );
              } else {
                renderError(answerBox, EMPTY_ANSWER_MESSAGE);
              }
              copyAnswerBtn.classList.toggle(
                "hidden",
                !currentAnswerText.trim(),
              );
              return;
            }
            if (state.subview === "ask") {
              showOnlyView("summaryView");
              showAskContext();
              questionInput.focus();
              return;
            }
            if (
              state.subview === "summary" &&
              typeof state.summaryText === "string"
            ) {
              currentSummaryLanguage =
                state.summaryLanguage ?? settings.summaryLanguage;
              currentTranslationEngine =
                state.translationEngine ?? settings.translationEngine;
              const cleanedSummary = cleanModelOutput(state.summaryText);
              if (!cleanedSummary.trim()) {
                showOnlyView("summaryView");
                showEmptySummaryFault();
                showTimeSavedFromInputs(
                  await getTimeSavedInputsForTab(tab, state),
                  "",
                );
                return;
              }
              currentSummaryText = cleanedSummary;
              if (isCustomRunState(state)) {
                currentSummarySource = {
                  text: currentSummaryText,
                  pageData: customRunData(currentSummaryText),
                };
              }
              setMarkdownHtml(summaryText, cleanedSummary);
              makeSummaryPassagesFocusable();
              setSummaryCopyButtonsVisible(!!cleanedSummary.trim());
              updateResummarizeHint(settings);
              showTimeSavedFromInputs(
                await getTimeSavedInputsForTab(tab, state),
                cleanedSummary,
              );
              showOnlyView("summaryView");
              // Multi-tab saves promptsCacheKey: null so a stale single-tab
              // key is not inherited (#494). Rebuild it from the tab URL so
              // the popup listens on the key the worker broadcasts, but do
              // not read it from storage: it is the single-tab key. The
              // restored summary's key/focus policy lives in one helper.
              let fallbackPromptsCacheKey = null;
              if (!state.promptsCacheKey && tab.url) {
                fallbackPromptsCacheKey = await getPromptsCacheKeyForSettings(
                  tab.url,
                  settings,
                  getModelForSettings(settings),
                  "",
                );
              }
              const restorePlan = savedSummaryRestorePlan({
                state,
                fallbackPromptsCacheKey,
              });
              await restoreSuggestedPrompts({
                ...restorePlan,
                tab,
                summary: cleanedSummary,
                settings,
                providerType: state.providerType,
                pageType: state.pageType || "",
                selectionText: state.isSelection
                  ? state.selectionText || ""
                  : "",
                persist: false,
              });
              return;
            }
          }
        }

        const model = getModelForSettings(settings);
        const urlState =
          state?.urlHash === (await hashUrl(tab.url)) ? state : null;
        const restoredContext = await restorePromptsContext({
          url: tab.url,
          state: urlState,
          currentPageData,
        });
        const focusKeyword = getGatedFocusKeyword(restoredContext.pageType);

        const { cacheKey, promptsCacheKey } =
          await getSummaryAndPromptsCacheKeys(
            tab.url,
            settings,
            model,
            focusKeyword,
            restoredContext,
          );
        const cachedSummary = await getCachedSummary(cacheKey);
        if (stale()) return;

        const cleanedCachedSummary = cachedSummary
          ? cleanModelOutput(cachedSummary)
          : "";
        if (cleanedCachedSummary.trim()) {
          currentSummaryText = cleanedCachedSummary;
          currentSummaryLanguage = settings.summaryLanguage;
          currentTranslationEngine = settings.translationEngine;
          setMarkdownHtml(summaryText, cleanedCachedSummary);
          makeSummaryPassagesFocusable();
          setSummaryCopyButtonsVisible(true);
          updateResummarizeHint(settings);
          const badgeInputs = urlState
            ? await getTimeSavedInputsForTab(tab, urlState)
            : null;
          showTimeSavedFromInputs(badgeInputs, cleanedCachedSummary);
          showOnlyView("summaryView");
          await restoreSuggestedPrompts({
            promptsCacheKey,
            tab,
            summary: cleanedCachedSummary,
            settings,
            persist: await shouldPersist(tab.url),
            focusKeyword,
            ...restoredContext,
          });
          return;
        }
      } catch (error) {
        console.error(error);
      }
      if (!stale()) showOnlyView("homeView");
    }
    restoreTabViewFn = restoreTabView;
  } catch (error) {
    if (!hasAppliedTheme) applyTheme("system");
    console.error(error);
  }
});

summarizeBtn?.addEventListener("click", () => summarizeActivePage());
extractTextBtn?.addEventListener("click", () => extractAndCopyPage());

summarizeSelectionBtn?.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    await activateSelectionCapture(tab);
    announce(t("selectMinimumCharacters", [String(MIN_SELECTION_LENGTH)]));
  } catch (error) {
    renderError(summaryText, toUserMessage(error));
  }
});

function bindSettingsButton(btn, entryView) {
  btn?.addEventListener("click", () => {
    settingsEntryView = entryView;
    showOnlyView("settingsView");
    saveViewState(activeTabId, { view: "settingsView" });
  });
}

bindSettingsButton(settingsBtn, "homeView");
bindSettingsButton(settingsBtn2, "summaryView");

openSidePanelBtns.forEach((button) =>
  button.addEventListener("click", async () => {
    if (button.dataset.sidePanelOpen === "true") {
      closeTransientSurface();
      return;
    }
    try {
      await openSidePanel();
      closeTransientSurface();
    } catch (error) {
      console.error("Could not open the side panel:", error);
    }
  }),
);

document.getElementById("askBtn")?.addEventListener("click", async () => {
  showOnlyView("summaryView");
  showAskContext();
  questionInput.focus();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "ask",
    url: tab.url,
    streamId: null,
  });
});

async function summarizeCustomContent(
  title,
  content,
  url = "",
  transcriptionNotice = "",
) {
  const startToken = summaryStartGate.tryStart();
  if (!startToken) return;
  let startedStreamId = null;
  let jobId = null;
  let tab = null;
  // Same rule as summarizeActivePage: the job belongs to its tab, not to a
  // one-shot restore epoch.
  const isCurrent = () =>
    tab?.id != null &&
    tab.id === activeTabId &&
    pageKey(tab.url) === pageKey(activePageUrl);
  try {
    if (activeSummarizeStreamId) {
      cancelStream(activeSummarizeStreamId);
    }
    // Cap pasted / plain-text input up front (#211): clipboard and dialog text
    // reach this choke point unbounded, so truncate with a note before the
    // content fans out into chunks, cache keys, and stored history.
    const capped = truncateWithNote(content, MAX_PASTED_CHARS, "pasted");
    if (capped.truncated) {
      announce(t("pastedTextTruncated", [MAX_PASTED_CHARS.toLocaleString()]));
    }
    content = capped.text;
    currentPageData = { type: "article", content, custom: { title, url } };
    clearAskHistory();
    showOnlyView("summaryView");

    const notice = document.getElementById("transcriptionNotice");

    if (notice) {
      notice.textContent = transcriptionNotice;
      notice.classList.toggle("hidden", !transcriptionNotice);
    }
    showSummarizingContext();
    setLoadingIndicator(summaryText, randomSummarizeVerb());

    jobId = `summary-${crypto.randomUUID()}`;
    [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    activeSummaryJob = { tabId: tab?.id, jobId };
    const settings = await getSettings();
    const model = getModelForSettings(settings);
    currentSummaryLanguage = settings.summaryLanguage;
    currentTranslationEngine = settings.translationEngine;
    const sourceUrl = url || "";
    const promptsCacheKey = await customContentPromptsCacheKey({
      url: sourceUrl,
      content,
      settings,
      model,
    });

    const pageContext = {
      pageData: currentPageData,
      language: currentSummaryLanguage,
      translationEngine: currentTranslationEngine,
    };
    const customArgs = {
      title,
      url: sourceUrl,
      content,
      mode: settings.responseFormat,
      language: settings.summaryLanguage,
      customInstructions: settings.customInstructions,
      translationEngine: settings.translationEngine,
      onStats: statsHandlerFor(tokensPerSecBadgeSummary),
      finalize: {
        customContent: true,
        tabId: tab?.id,
        jobId,
        persistUrl: "",
        pageType: "",
        language: settings.summaryLanguage,
        translationEngine: settings.translationEngine,
      },
    };
    await summarizeJobRunner(settings, customArgs, {
      tab,
      jobId,
      promptsCacheKey,
      isCurrent,
      pageContext,
      persistStream: async (streamId, execution) => {
        if (tab?.id) {
          await saveViewState(tab.id, {
            view: "summaryView",
            subview: "summarizing",
            url: tab.url,
            streamId,
            jobId,
            customJobId: jobId,
            summaryText: "",
            timeSaved: timeSavedInputsFor({ type: "article", content }),
            promptsCacheKey: execution?.promptsCacheKey || promptsCacheKey,
            ...(execution
              ? {
                  providerType: execution.providerType,
                  model: execution.model,
                  summaryLanguage: execution.language,
                  translationEngine: execution.translationEngine,
                }
              : {}),
            pageType: "",
            focusKeyword: "",
            isSelection: false,
            selectionText: "",
          });
        }
        return "done";
      },
      onStreamStart: (streamId) => {
        startedStreamId = streamId;
        summaryStartGate.release(startToken);
      },
    });
  } catch (error) {
    const jobTabId = tab?.id ?? activeTabId;
    if (error instanceof StreamCancelledError) {
      if (jobTabId) returnHomeAfterCancel(jobTabId, jobId, isCurrent);
    } else {
      console.error(error);
      if (isCurrent()) renderSummaryError(error);
      await clearFailedStreamState(jobTabId, jobId);
    }
  } finally {
    if (activeSummaryJob?.jobId === jobId) activeSummaryJob = null;
    summaryStartGate.release(startToken);
    summaryCancel.hide(startedStreamId);
  }
}

document.getElementById("pasteTextBtn")?.addEventListener("click", async () => {
  try {
    let text = "";
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.readText === "function"
    ) {
      text = await navigator.clipboard.readText();
    }
    if (!text || !text.trim()) {
      text = await requestPasteText();
    }
    if (text && text.trim()) {
      await summarizeCustomContent(t("pastedText"), text.trim());
    }
  } catch (err) {
    console.error("Paste text failed:", err);
    const text = await requestPasteText();
    if (text && text.trim()) {
      await summarizeCustomContent(t("pastedText"), text.trim());
    }
  }
});

let pasteDialogResolver = null;
let pasteDialogOpener = null;

function closePasteDialog(value = null) {
  const wasOpen = !pasteDialog?.classList.contains("hidden");
  pasteDialog?.classList.add("hidden");
  const resolve = pasteDialogResolver;
  pasteDialogResolver = null;
  // Focus restore (#315): hand focus back to the opener, but only on a
  // real open -> close transition so stray closes never steal focus.
  const opener = pasteDialogOpener;
  pasteDialogOpener = null;
  if (wasOpen && opener && typeof opener.focus === "function") {
    const stillConnected =
      typeof opener.isConnected !== "boolean" || opener.isConnected;
    if (stillConnected) opener.focus();
  }
  resolve?.(value);
}

function requestPasteText() {
  if (!pasteDialog || !pasteDialogInput) return Promise.resolve(null);
  pasteDialogOpener =
    document.activeElement instanceof Element ? document.activeElement : null;
  pasteDialogInput.value = "";
  pasteDialog.classList.remove("hidden");
  pasteDialogInput.focus();
  return new Promise((resolve) => {
    pasteDialogResolver = resolve;
  });
}

pasteDialogForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  closePasteDialog(pasteDialogInput?.value || "");
});

pasteDialogCancel?.addEventListener("click", () => closePasteDialog());
pasteDialog?.addEventListener("click", (event) => {
  if (event.target === pasteDialog) closePasteDialog();
});
pasteDialog?.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closePasteDialog();
  // Focus trap (#315): Tab/Shift+Tab cycles inside the dialog.
  else if (event.key === "Tab") {
    handleTrapTabKey(event, pasteDialog, document.activeElement);
  }
});

const fileUploadInput = document.getElementById("fileUploadInput");
const fileUploadError = document.getElementById("fileUploadError");

// One setter for the inline upload error: an empty message clears and hides
// it, a message renders it. The live region is the fallback when the element
// is missing.
function setFileUploadError(message = "") {
  if (!fileUploadError) {
    if (message) announce(message);
    return;
  }
  if (message) renderError(fileUploadError, message);
  else fileUploadError.textContent = "";
  fileUploadError.classList.toggle("hidden", !message);
}

async function transcribeMediaInput({ file = null, url = "", signal } = {}) {
  const settings = await getSettings();
  const modelId = settings.transcriptionModel;
  const runtimePreference = settings.transcriptionRuntime;

  let result;

  signal?.throwIfAborted();

  if (!file) {
    const { resolveMediaTranscript } =
      await import("../lib/extract/mediaTranscribe.js");

    setLoadingIndicator(
      summaryText,
      t("transcriptionLoading", [runtimePreference]),
    );

    result = await resolveMediaTranscript({
      file,
      url,
      modelId,
      runtimePreference,
    });
  } else {
    const { transcribeWithUserConsent } =
      await import("./transcriptionWorkflow.js");

    const selectedProvider = document.getElementById(
      "transcriptionPreferredProvider",
    )?.value;

    const preferredProvider = ["local", "openai", "groq"].includes(
      selectedProvider,
    )
      ? selectedProvider
      : "local";

    result = await transcribeWithUserConsent({
      file,
      url,
      preferredProvider,
      modelId,
      runtimePreference,
      signal,

      onStatus(message) {
        setLoadingIndicator(summaryText, message);
        announce(message);
      },
    });
  }

  signal?.throwIfAborted();

  if (result.fallbackNotes?.length) {
    announce(result.fallbackNotes.join(" "));
  }

  if (result?.runtime) {
    const runtimeLabel = result.runtime.toUpperCase();

    const statusText = result.fallbackReason
      ? t("transcriptionDoneFallback", [runtimeLabel, result.fallbackReason])
      : t("transcriptionDone", [runtimeLabel]);

    if (transcriptionRuntimeStatus) {
      transcriptionRuntimeStatus.textContent = statusText;
    }

    setLoadingIndicator(summaryText, statusText);
  } else if (transcriptionRuntimeStatus) {
    transcriptionRuntimeStatus.textContent = "";
  }

  if (
    Array.isArray(result?.segments) &&
    collectGenericSpeakers(result.segments).length > 0
  ) {
    const settings = await getSettings();
    if (settings.identifySpeakers) {
      const profiles = await listSpeakerProfiles();
      const rawTranscript = String(result.transcript || "");
      const rawHash = await hashDiarizedTranscript(rawTranscript);
      const remembered = await getRememberedSpeakerMapping(rawHash);
      const identified = await identifySpeakersInTranscript({
        transcript: rawTranscript,
        segments: result.segments,
        anchors: settings.speakerAnchors || "",
        profiles,
        remembered,
      });
      if (identified.changed) {
        await saveRememberedSpeakerMapping(
          identified.transcriptHash,
          identified.labelMap,
        );
        result = {
          ...result,
          transcript: identified.transcript,
          segments: identified.segments,
          rawTranscript,
          speakerIdentity: {
            transcriptHash: identified.transcriptHash,
            labelMap: identified.labelMap,
            sources: identified.sources,
            conflicts: identified.conflicts,
            unresolved: identified.unresolved,
          },
        };
      }
    }
  }

  return result;
}

async function extractUploadedFile(file, { onNotice } = {}) {
  // Kind and size both gate before any read, so an unsupported or oversized
  // file never enters memory (#472, #184). The PDF branch below parses
  // straight from bytes (#267): the old arrayBuffer -> binary string ->
  // base64 -> decode round-trip held ~3x the file concurrently.
  const extension = uploadExtension(file.name);
  if (MEDIA_MIME_TYPES[extension]) {
    if (activeTranscriptionController) return null;

    const controller = new AbortController();
    activeTranscriptionController = controller;

    showOnlyView("summaryView");
    cancelSummarizeBtn.textContent = t("cancel");
    cancelSummarizeBtn.disabled = false;
    cancelSummarizeBtn.classList.remove("hidden");

    let mediaResult;

    try {
      mediaResult = await transcribeMediaInput({
        file,
        signal: controller.signal,
      });

      controller.signal.throwIfAborted();
    } finally {
      if (activeTranscriptionController === controller) {
        activeTranscriptionController = null;
        cancelSummarizeBtn.classList.add("hidden");
      }
    }
    const cloudProviderLabels = {
      "cloud-transcription:openai": "OpenAI",
      "cloud-transcription:groq": "Groq",
    };
    const sourceLabel =
      mediaResult.source === "on-device-transcription"
        ? t("transcriptionSourceLocal")
        : cloudProviderLabels[mediaResult.source]
          ? t("transcriptionSourceCloud", [
              cloudProviderLabels[mediaResult.source],
            ])
          : "";

    const notice = [...(mediaResult.fallbackNotes || []), sourceLabel]
      .filter(Boolean)
      .join(" ");

    if (!mediaResult.transcript || !mediaResult.transcript.trim()) {
      throw new UserFacingError(t("fileHasNoText"));
    }
    if (notice) onNotice?.(notice);
    return mediaResult.transcript;
  }
  assertUploadOk(file);
  const checkedExtension = extension;
  let text;
  let truncationNotice = "";
  if (checkedExtension === ".pdf") {
    let arrayBuffer = await file.arrayBuffer();
    try {
      // file.size can be missing or wrong; re-check the actual bytes.
      assertUploadSizeOk(arrayBuffer.byteLength, "PDF");
      const { extractPdfTextFromBytes } =
        await import("../lib/extract/pdfExtract.js");
      let bytes = new Uint8Array(arrayBuffer);
      try {
        // maxChars stops page parsing early with a user-visible note, so a
        // pathological expansion never becomes a multi-MB string in the popup.
        const result = await extractPdfTextFromBytes(bytes, {
          maxChars: MAX_EXTRACTED_TEXT_CHARS,
          label: "PDF",
          ocrPage: async (page) => {
            const { extractScannedPdfPage } =
              await import("../lib/extract/ocrExtract.js");

            return extractScannedPdfPage(page);
          },
        });
        text = result.text;
        if (result.truncated) {
          truncationNotice = t("pdfTextTruncated", [
            String(MAX_EXTRACTED_TEXT_CHARS),
          ]);
        }
      } finally {
        // Intentional release: drop the view so the buffer can GC early.
        bytes = null;
      }
    } finally {
      // eslint-disable-next-line no-useless-assignment
      arrayBuffer = null;
    }
  } else if (checkedExtension === ".docx") {
    let arrayBuffer = await file.arrayBuffer();
    try {
      assertUploadSizeOk(arrayBuffer.byteLength, "DOCX file");
      const { extractDocxText } = await import("../lib/extract/docxExtract.js");
      const capped = truncateWithNote(
        await extractDocxText(arrayBuffer),
        MAX_EXTRACTED_TEXT_CHARS,
        "DOCX file",
      );
      text = capped.text;
      if (capped.truncated) {
        truncationNotice = t("docxTextTruncated", [
          String(MAX_EXTRACTED_TEXT_CHARS),
        ]);
      }
    } finally {
      // Intentional release: drop the buffer so it can GC before summarize.
      // eslint-disable-next-line no-useless-assignment
      arrayBuffer = null;
    }
  } else if (
    [".rtf", ".odt", ".mdx", ".tex", ".csv", ".tsv"].includes(extension)
  ) {
    const { extractDocumentText } =
      await import("../lib/extract/documentExtract.js");

    const result = await extractDocumentText(file, extension, {
      maxChars: MAX_EXTRACTED_TEXT_CHARS,
    });

    text = result.text;

    if (result.truncated) {
      truncationNotice = t("fileTextTruncated", [
        String(MAX_EXTRACTED_TEXT_CHARS),
      ]);
    }
  } else if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    const { extractUploadedImageText } =
      await import("../lib/extract/ocrExtract.js");

    const result = await extractUploadedImageText(file, {
      maxChars: MAX_EXTRACTED_TEXT_CHARS,
    });

    text = result.text;

    if (result.truncated) {
      truncationNotice = t("fileTextTruncated", [
        String(MAX_EXTRACTED_TEXT_CHARS),
      ]);
    }
  } else if (extension === ".pptx") {
    let arrayBuffer = await file.arrayBuffer();
    try {
      assertUploadSizeOk(arrayBuffer.byteLength, "PPTX file");
      const { extractPptxText } = await import("../lib/extract/pptxExtract.js");
      const capped = truncateWithNote(
        await extractPptxText(arrayBuffer),
        MAX_EXTRACTED_TEXT_CHARS,
        "PPTX file",
      );
      text = capped.text;
      if (capped.truncated) {
        truncationNotice = t("fileTextTruncated", [
          String(MAX_EXTRACTED_TEXT_CHARS),
        ]);
      }
    } finally {
      // eslint-disable-next-line no-useless-assignment
      arrayBuffer = null;
    }
  } else if (extension === ".xlsx") {
    let arrayBuffer = await file.arrayBuffer();
    try {
      assertUploadSizeOk(arrayBuffer.byteLength, "XLSX file");
      const { extractXlsxText } = await import("../lib/extract/xlsxExtract.js");
      const capped = truncateWithNote(
        await extractXlsxText(arrayBuffer),
        MAX_EXTRACTED_TEXT_CHARS,
        "XLSX file",
      );
      text = capped.text;
      if (capped.truncated) {
        truncationNotice = t("fileTextTruncated", [
          String(MAX_EXTRACTED_TEXT_CHARS),
        ]);
      }
    } finally {
      // eslint-disable-next-line no-useless-assignment
      arrayBuffer = null;
    }
  } else if (extension === ".epub") {
    let arrayBuffer = await file.arrayBuffer();
    try {
      assertUploadSizeOk(arrayBuffer.byteLength, "EPUB file");
      const { extractEpubText } = await import("../lib/extract/epubExtract.js");
      const capped = truncateWithNote(
        await extractEpubText(arrayBuffer),
        MAX_EXTRACTED_TEXT_CHARS,
        "EPUB file",
      );
      text = capped.text;
      if (capped.truncated) {
        truncationNotice = t("fileTextTruncated", [
          String(MAX_EXTRACTED_TEXT_CHARS),
        ]);
      }
    } finally {
      // eslint-disable-next-line no-useless-assignment
      arrayBuffer = null;
    }
  } else {
    // Plain-text branch (txt/md/json/html): stream only the head of the file
    // so a 50 MB upload never materializes as a 50 MB string (#267).
    // summarizeCustomContent re-applies the same cap as a choke point.
    const head = await readTextHead(file);
    text = head.text;
    if (head.truncated) {
      truncationNotice = t("fileTextTruncated", [
        String(MAX_EXTRACTED_TEXT_CHARS),
      ]);
    }
  }

  if (!text || !text.trim()) {
    throw new UserFacingError(t("fileHasNoText"));
  }
  if (truncationNotice) announce(truncationNotice);
  return text.trim();
}
async function summarizeFile(file) {
  let notice = "";
  const text = await extractUploadedFile(file, {
    onNotice: (value) => {
      notice = value;
    },
  });
  if (text === null) return;
  if (notice) {
    await summarizeCustomContent(file.name, text, "", notice);
  } else {
    await summarizeCustomContent(file.name, text);
  }
}
async function extractAndCopyFile(file) {
  const content = await extractUploadedFile(file);
  if (content === null) return;

  showOnlyView("summaryView");
  showSummarizingContext();

  summaryText.textContent = content;
  currentSummaryText = content;
  currentPageData = {
    type: "article",
    title: file.name,
    content,
    isExtractedFile: true,
  };
  currentSummarySource = {
    text: content,
    pageData: currentPageData,
    plain: true,
  };

  setSummaryCopyButtonsVisible(true);

  const heading = document.querySelector(
    '[data-i18n="summarizeThisPageHeading"]',
  );

  if (heading) {
    heading.textContent = t("textExtracted");
  }

  resummarizeBtn?.classList.add("hidden");
  exportBtn?.classList.add("hidden");

  announce(t("textExtracted"));

  const copied = await copyToClipboard(content, copyMarkdownBtn);

  if (!copied) {
    setTimeSavedBadgeLabel(t("pressCopyHint"));
    announce(t("textExtractedPressCopy"));
  }
}

let copyFileMode = false;

document.getElementById("uploadFileBtn")?.addEventListener("click", () => {
  copyFileMode = false;
  fileUploadInput?.click();
});

document.getElementById("copyFileTextBtn")?.addEventListener("click", () => {
  copyFileMode = true;
  fileUploadInput?.click();
});

async function handleFile(file) {
  if (!file) return;
  setFileUploadError();

  try {
    // Transcription reports progress inside the summary view.
    if (MEDIA_MIME_TYPES[uploadExtension(file.name)]) {
      showOnlyView("summaryView");
      showSummarizingContext();
    }

    if (copyFileMode) {
      await extractAndCopyFile(file);
    } else {
      await summarizeFile(file);
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      showOnlyView("homeView");
      return;
    }

    console.error("File read failed:", err);
    showOnlyView("homeView");
    // User-facing messages already name the problem; a raw browser or
    // library string never reaches the page, it gets a plain fallback.
    setFileUploadError(toUserMessage(err, t("fileReadFailed")));
  } finally {
    // copyFileMode is left alone: each button and drop sets it, and another
    // picker may be open by now.
    if (fileUploadInput) fileUploadInput.value = "";
  }
}

fileUploadInput?.addEventListener("change", async (e) => {
  await handleFile(e.target.files?.[0]);
});

document.getElementById("homeView")?.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});

document.getElementById("homeView")?.addEventListener("drop", async (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  copyFileMode = false;
  await handleFile(e.dataTransfer.files[0]);
});

sendBtn?.addEventListener("click", () => submitQuestion(questionInput.value));
questionInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    submitQuestion(questionInput.value);
  }
});

providerRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    // Persist the currently-selected model for the outgoing provider so switching back later restores it (issue #26).
    const prev = await getSettings();
    const modelPatch = {};
    if (prev.provider === PROVIDERS.WEBLLM) {
      const sel = webllmModelList.querySelector(
        'input[name="webllmModel"]:checked',
      );
      if (sel) modelPatch.webllmModel = sel.value;
    } else if (prev.provider === PROVIDERS.TRANSFORMERS) {
      const sel = transformersModelList.querySelector(
        'input[name="transformersModel"]:checked',
      );
      if (sel) modelPatch.transformersModel = sel.value;
    } else if (prev.provider === PROVIDERS.LOCAL) {
      const sel = localModelList.querySelector(
        'input[name="localModel"]:checked',
      );
      if (sel) modelPatch.localModel = sel.value;
    }
    const settings = await saveSettings({
      ...modelPatch,
      provider: radio.value,
      ...(isRemoteProvider(radio.value) ? { autoEngine: false } : {}),
    });
    await applySettingsToUI(settings);
    const status = await checkConnection();
    updateConnectionUI(status?.ready === true);
    updateLocalModelList(settings, status);
    updateLlamaModelUI(settings, status);
  });
});

autoEngineCheckbox?.addEventListener("change", async () => {
  const settings = await getSettings();
  autoEngineCheckbox.checked &&= !isRemoteProvider(settings.provider);
  await saveSettings({ autoEngine: autoEngineCheckbox.checked });
});

autoSummarizeCheckbox?.addEventListener("change", async () => {
  if (autoSummarizeCheckbox.checked) {
    // Must run before any other await so the browser still sees the click.
    autoSummarizeCheckbox.checked = await requestHostPermissions(["*://*/*"]);
  }
  await saveSettings({ autoSummarize: autoSummarizeCheckbox.checked });
});

formatRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    await saveSettings({ responseFormat: radio.value });
  });
});

function updateCustomInstructionsCount() {
  updateCappedInputCount(
    customInstructionsInput,
    customInstructionsCount,
    CUSTOM_INSTRUCTIONS_MAX_CHARS,
  );
}

wireCappedSettingsInput(
  customInstructionsInput,
  customInstructionsCount,
  CUSTOM_INSTRUCTIONS_MAX_CHARS,
  "customInstructions",
  saveSettings,
);

function updatePrivateHostsCount() {
  updateCappedInputCount(
    privateHostsInput,
    privateHostsCount,
    PRIVATE_HOSTS_MAX_CHARS,
  );
}

wireCappedSettingsInput(
  privateHostsInput,
  privateHostsCount,
  PRIVATE_HOSTS_MAX_CHARS,
  "privateHosts",
  saveSettings,
);

summaryLanguageSelect?.addEventListener("change", async () => {
  const settings = await saveSettings({
    summaryLanguage: summaryLanguageSelect.value,
  });
  await updateResummarizeHint(settings);
});

transcriptionModelSelect?.addEventListener("change", async () => {
  const settings = await saveSettings({
    transcriptionModel: transcriptionModelSelect.value,
  });
  announce(t("transcriptionModelSet", [settings.transcriptionModel]));
});

transcriptionRuntimeSelect?.addEventListener("change", async () => {
  const settings = await saveSettings({
    transcriptionRuntime: transcriptionRuntimeSelect.value,
  });
  announce(t("transcriptionRuntimeSet", [settings.transcriptionRuntime]));
});

translationEngineRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    const settings = await saveSettings({ translationEngine: radio.value });
    await updateResummarizeHint(settings);
  });
});

themeRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    const settings = await saveSettings({ theme: radio.value });
    applyTheme(settings.theme);
  });
});

async function toggleTheme() {
  const nextTheme = document.documentElement.classList.contains("theme-dark")
    ? "light"
    : "dark";
  const settings = await saveSettings({ theme: nextTheme });
  const themeRadio = document.querySelector(
    `input[name="theme"][value="${settings.theme}"]`,
  );
  if (themeRadio) themeRadio.checked = true;
  applyTheme(settings.theme);
}

themeToggleBtns.forEach((button) => {
  button.addEventListener("click", toggleTheme);
});

function hideHistoryWipeConfirm() {
  historyWipeConfirm?.classList.add("hidden");
}

function showHistoryWipeConfirm(summaryCount) {
  if (!historyWipeConfirm) return;
  const message =
    summaryCount === 1
      ? t("deleteOneSavedSummary")
      : summaryCount > 0
        ? t("deleteSavedSummaries", [String(summaryCount)])
        : t("deleteSavedPageData");
  if (historyWipeText) historyWipeText.textContent = message;
  historyWipeConfirm.classList.remove("hidden");
  // Focus stays on the radio the user is still arrowing through. Pulling it onto a delete button would put a destructive action one stray Space away.
  announce(message);
}

function checkSaveHistoryRadio(on) {
  saveHistoryRadios.forEach((radio) => {
    radio.checked = radio.value === (on ? "on" : "off");
  });
}

saveHistoryRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    if (radio.value === "on") {
      hideHistoryWipeConfirm();
      await saveSettings({ saveHistory: true });
      return;
    }
    // Turning history off deletes what is already saved, which is the whole point of the toggle and also not undoable. Nothing is written or removed until the second, deliberate click.
    const stored = await storedHistoryStats();
    if (!stored.any) {
      await saveSettings({ saveHistory: false });
      return;
    }
    showHistoryWipeConfirm(stored.summaries);
  });
});

historyWipeCancelBtn?.addEventListener("click", async () => {
  hideHistoryWipeConfirm();
  const settings = await getSettings();
  checkSaveHistoryRadio(settings.saveHistory !== false);
});

historyWipeDeleteBtn?.addEventListener("click", async () => {
  historyWipeDeleteBtn.disabled = true;
  try {
    // The setting goes first: a summary still generating re-checks it when it finishes, so from here on nothing new can land behind the wipe.
    await saveSettings({ saveHistory: false });
    await clearCachedData();
    hideHistoryWipeConfirm();
    showClearDataStatus(t("historyDeleted"));
  } catch (err) {
    renderStatusError(clearDataStatus, t("clearHistoryFailed", [err.message]));
  } finally {
    historyWipeDeleteBtn.disabled = false;
  }
});

sponsorBlockRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    await saveSettings({ useSponsorBlock: radio.value === "on" });
  });
});

keylessFallbackRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    const enable = radio.value === "on";
    if (enable) {
      const granted = await requestHostPermissions([
        KEYLESS_FALLBACK_HOST_PATTERN,
      ]);
      if (!granted) {
        keylessFallbackRadios.forEach((r) => {
          r.checked = r.value === "off";
        });
        await saveSettings({ allowKeylessFallback: false });
        return;
      }
    }
    await saveSettings({ allowKeylessFallback: enable });
  });
});

identifySpeakersRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    await saveSettings({ identifySpeakers: radio.value === "on" });
  });
});

localJsRenderingRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    await saveSettings({ allowLocalJsRendering: radio.value === "on" });
  });
});

speakerAnchorsInput?.addEventListener("change", async () => {
  await saveSettings({
    speakerAnchors: speakerAnchorsInput.value.slice(0, 1000),
  });
});

speakerProfilesInput?.addEventListener("change", async () => {
  const saved = await saveSpeakerProfiles(speakerProfilesInput.value);
  speakerProfilesInput.value = saved.join(", ");
});

function syncDebugLogsRadios(on) {
  debugLogsRadios.forEach((radio) => {
    radio.checked = radio.value === (on ? "on" : "off");
  });
  copyDiagnosticsBtn?.classList.toggle("hidden", !on);
}

debugLogsRadios.forEach((radio) => {
  radio.addEventListener("change", async () => {
    const on = radio.value === "on";
    await saveSettings({ debugLogs: on });
    copyDiagnosticsBtn?.classList.toggle("hidden", !on);
  });
});

// Each clear uses a Web Lock shared with the worker, so a write landing at the same moment can't leave an order index pointing at a deleted key.
async function clearCachedData() {
  pastSummariesController.invalidate({ clearCache: true });
  const pages = await clearCachedPages();
  const viewStates = await clearAllViewStates();
  const auditLogs = await clearActivityAuditLog();
  await clearSpeakerMappings();
  currentSummaryText = "";
  currentSummaryLanguage = null;
  currentTranslationEngine = null;
  updateResummarizeHint();
  await loadPastSummaries();
  await updatePrivacyAuditUI();
  return pages + viewStates + auditLogs;
}

// What is on disk right now, for telling the user what a wipe would cost.
async function storedHistoryStats() {
  const summaries = await sweepExpiredSummaries();
  // Index reads only — never a full-store `get(null)` scan. `any` uses the
  // stored index: data a failed sweep left behind still needs the wipe.
  const stored = await chrome.storage.local.get([
    "cacheOrder",
    "contentCacheOrder",
    "viewStateOrder",
  ]);
  const hasPages =
    (stored.cacheOrder || []).length > 0 ||
    (stored.contentCacheOrder || []).length > 0 ||
    (stored.viewStateOrder || []).length > 0;
  return { any: hasPages, summaries: summaries.length };
}

function showClearDataStatus(message) {
  if (clearDataStatus) {
    clearDataStatus.removeAttribute("role");
    clearDataStatus.textContent = message;
  }
  announce(message);
}

clearDataBtn?.addEventListener("click", async () => {
  clearDataBtn.disabled = true;
  try {
    await clearCachedData();
    showClearDataStatus(t("cacheCleared"));
  } catch (err) {
    renderStatusError(clearDataStatus, t("clearCacheFailed", [err.message]));
  } finally {
    clearDataBtn.disabled = false;
  }
});

backendUrlInput?.addEventListener("change", async () => {
  let val = (backendUrlInput.value || DEFAULT_OLLAMA_HOST).trim();
  if (val && !/^https?:\/\//i.test(val)) {
    val = `http://${val}`;
  }
  try {
    val = validateOllamaHost(val);
  } catch {
    // Never silently swap an invalid host for the default: that hides the
    // real address Ollama listens on. Keep the saved value and say why the
    // typed one cannot be used.
    const settings = await getSettings();
    backendUrlInput.value = settings.ollamaHost;
    renderStatusError(
      localModelStatus,
      t("invalidOllamaHost", [DEFAULT_OLLAMA_HOST]),
    );
    const status = await checkConnection();
    updateConnectionUI(status?.ready === true);
    return;
  }
  backendUrlInput.value = val;
  const settings = await saveSettings({ ollamaHost: val });
  await applySettingsToUI(settings);
  const status = await checkConnection();
  updateConnectionUI(status?.ready === true);
  updateLocalModelList(settings, status);
  updateLlamaModelUI(settings, status);
});

async function refreshLlamaConnection() {
  const settings = await getSettings();
  const status = await checkConnection();
  updateConnectionUI(status?.ready === true);
  updateLlamaModelUI(settings, status);
}

llamaHostInput?.addEventListener("change", async () => {
  let val = (llamaHostInput.value || DEFAULT_LLAMACPP_HOST).trim();
  if (val && !/^https?:\/\//i.test(val)) {
    val = `http://${val}`;
  }
  try {
    // Same shared validator the service worker enforces at request time, with
    // the llama.cpp default port. An invalid host is reported, not persisted:
    // silently falling back to the default hides the address the server
    // actually listens on.
    let llamaDefaultPort = "8080";
    try {
      llamaDefaultPort = new URL(DEFAULT_LLAMACPP_HOST).port || "8080";
    } catch {
      // Built-in constant always parses; keep the default.
    }
    val = validateLoopbackUrl(val, {
      label: "llama.cpp",
      defaultPort: llamaDefaultPort,
    });
  } catch {
    const settings = await getSettings();
    llamaHostInput.value = settings.llamaHost;
    renderStatusError(
      llamaModelStatus,
      t("invalidLlamaUrl", [DEFAULT_LLAMACPP_HOST]),
    );
    await refreshLlamaConnection();
    return;
  }
  llamaHostInput.value = val;
  await saveSettings({ llamaHost: val });
  await refreshLlamaConnection();
});

llamaApiKeyInput?.addEventListener("change", async () => {
  await saveSettings({ llamaApiKey: llamaApiKeyInput.value.trim() });
  // The key gates the model lookup, so a corrected one should re-detect.
  await refreshLlamaConnection();
});

llamaModelInput?.addEventListener("change", async () => {
  const raw = llamaModelInput.value.trim();
  // Detected names are server-provided, not pasted text. Keep one that is
  // longer than the manual cap so selecting it cannot silently rename it.
  const value = llamaModelPicker?.isDetected(raw)
    ? raw
    : raw.slice(0, MODEL_NAME_MAX_CHARS);
  llamaModelInput.value = value;
  llamaModelPicker?.syncToField();
  await saveSettings({ llamaModel: value });
});

promptsCloseBtn?.addEventListener("click", () => {
  promptsSection.classList.add("hidden");
  togglePromptsBtn.style.display = "flex";
});

togglePromptsBtn?.addEventListener("click", () => {
  promptsSection.classList.remove("hidden");
  togglePromptsBtn.setAttribute("aria-expanded", "true");
  togglePromptsBtn.style.display = "none";
});

downloadConfigBtn?.addEventListener("click", async () => {
  try {
    const settings = await getSettings();
    downloadTextFile({
      filename: "apogee-config.json",
      text: formatEffectiveConfigJSON(settings, {
        version: chrome.runtime.getManifest().version,
        browser: navigator.userAgent,
        webgpu: "gpu" in navigator ? "available" : "unavailable",
      }),
    });
  } catch (err) {
    console.error("Download configuration error:", err);
  }
});

getInTouchBtn?.addEventListener("click", () => {
  showOnlyView("contactView");
  saveViewState(activeTabId, { view: "contactView" });
});

document.querySelectorAll(".brand").forEach((brand) => {
  brand.addEventListener("click", () => {
    showOnlyView("homeView");
    saveViewState(activeTabId, { view: "homeView" });
    loadPastSummaries();
  });
});

document.getElementById("contributeBtn")?.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://github.com/darshi1337/apogee" });
});
document.getElementById("bugBtn")?.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://github.com/darshi1337/apogee/issues" });
});
document.getElementById("featureBtn")?.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://github.com/darshi1337/apogee/issues" });
});

settingsBackBtn?.addEventListener("click", () => {
  showOnlyView(settingsEntryView);
  saveViewState(activeTabId, { view: settingsEntryView });
  if (settingsEntryView === "summaryView") updateResummarizeHint();
});

contactBackBtn?.addEventListener("click", () => {
  showOnlyView("settingsView");
  saveViewState(activeTabId, { view: "settingsView" });
});

document
  .getElementById("questionContainer")
  ?.addEventListener("click", (event) => {
    const card = event.target.closest(".prompt-card");
    if (!card || card.disabled) return;
    submitQuestion(card.textContent);
  });

const HIGHLIGHT_SUPPORTED = process.env.TARGET_BROWSER !== "firefox";

const HIGHLIGHT_MIN_SCORE = 0.35;

function showLocateFailure(target) {
  target.classList.add("apogee-locate-failed");
  const note = document.createElement("span");
  note.className = "apogee-locate-note";
  note.textContent = t("passageNotFound");
  target.appendChild(note);
  setTimeout(() => {
    target.classList.remove("apogee-locate-failed");
    note.remove();
  }, 2500);
}

async function locateAndHighlight(target) {
  if (target.classList.contains("apogee-locating")) return;
  const query = target.textContent.trim();
  if (!query) return;

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!tab) return;

  target.classList.add("apogee-locating");
  try {
    if (!currentPageData?.content) {
      await getPageData(tab);
    }
    const content = currentPageData?.content;
    if (!content) {
      showLocateFailure(target);
      return;
    }

    const response = await chrome.runtime.sendMessage({
      target: "service-worker",
      action: "find-passage",
      payload: { content, query },
    });
    const passage = response?.passage;
    if (!passage || passage.score < HIGHLIGHT_MIN_SCORE) {
      showLocateFailure(target);
      return;
    }

    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      css: `::highlight(apogee-grounding) { background-color: rgba(255, 205, 0, 0.55); color: #1a1a1a; }`,
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["/content/highlight.js"],
    });
    const result = await chrome.tabs.sendMessage(tab.id, {
      action: "apogee-highlight",
      chunkText: passage.chunk,
    });
    if (!result?.found) {
      showLocateFailure(target);
      return;
    }

    if (tab.windowId != null) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    await chrome.tabs.update(tab.id, { active: true });
    closeTransientSurface();
  } catch (err) {
    console.error("Highlight-in-page failed:", err);
    showLocateFailure(target);
  } finally {
    target.classList.remove("apogee-locating");
  }
}

function makeSummaryPassagesFocusable() {
  if (!HIGHLIGHT_SUPPORTED) return;
  summaryText?.querySelectorAll("li, p").forEach((el) => {
    el.setAttribute("tabindex", "0");
    el.setAttribute("title", t("locatePassage"));
  });
}

summaryText?.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || !summaryText.contains(link)) return;
  event.preventDefault();
  event.stopImmediatePropagation();

  const url = resolveNavigableHttpUrl(
    link.getAttribute("href"),
    window.location.href,
  );
  if (!url) return;

  const tabId = activeTabId;
  if (tabId != null) {
    chrome.tabs.update(tabId, { url, active: true });
    closeTransientSurface();
  } else {
    chrome.tabs.create({ url });
  }
});

if (HIGHLIGHT_SUPPORTED) {
  summaryText?.classList.add("apogee-groundable");
  summaryText?.addEventListener("click", (event) => {
    const target = event.target.closest("li, p");
    if (!target || !summaryText.contains(target)) return;
    locateAndHighlight(target);
  });
  summaryText?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target.closest("li, p");
    if (!target || !summaryText.contains(target)) return;
    event.preventDefault();
    locateAndHighlight(target);
  });
}

chrome.runtime.connect({ name: "popup-lifecycle" });

async function diagnosticHeader() {
  const settings = await getSettings();
  return formatDiagnosticSettings(settings, {
    version: chrome.runtime.getManifest().version,
    browser: navigator.userAgent,
    webgpu: "gpu" in navigator ? "available" : "unavailable",
  });
}

async function updateDebugLogsUI() {
  if (!debugLogsCard || debugLogsCard.classList.contains("hidden")) return;
  try {
    const res = await chrome.runtime.sendMessage({
      target: "service-worker",
      action: "get-offscreen-logs",
    });
    if (res && Array.isArray(res.logs)) {
      const body = res.logs.join("\n") || t("noLogsYet");
      debugLogsContent.removeAttribute("role");
      debugLogsContent.textContent = `${await diagnosticHeader()}\n${body}`;
      debugLogsCard.scrollTop = debugLogsCard.scrollHeight;
    }
  } catch (err) {
    renderStatusError(debugLogsContent, t("fetchLogsFailed", [err.message]));
  }
}

toggleDebugLogsBtn?.addEventListener("click", async () => {
  const label =
    toggleDebugLogsBtn.querySelector(".logs-toggle-label") ||
    toggleDebugLogsBtn;
  const isHidden = debugLogsCard.classList.contains("hidden");
  if (isHidden) {
    debugLogsCard.classList.remove("hidden");
    label.textContent = t("hideLogs");
    toggleDebugLogsBtn.setAttribute("aria-expanded", "true");
    await saveSettings({ debugLogs: true });
    syncDebugLogsRadios(true);
    await updateDebugLogsUI();
  } else {
    debugLogsCard.classList.add("hidden");
    label.textContent = t("showLogs");
    toggleDebugLogsBtn.setAttribute("aria-expanded", "false");
    await saveSettings({ debugLogs: false });
    syncDebugLogsRadios(false);
  }
});

clearDebugLogsBtn?.addEventListener("click", async () => {
  try {
    await chrome.runtime.sendMessage({
      target: "service-worker",
      action: "clear-offscreen-logs",
    });
    debugLogsContent.removeAttribute("role");
    debugLogsContent.textContent = `${await diagnosticHeader()}\n${t("noLogsYet")}`;
  } catch (err) {
    renderStatusError(debugLogsContent, t("clearLogsFailed", [err.message]));
  }
});

copyDiagnosticsBtn?.addEventListener("click", async () => {
  const original = copyDiagnosticsBtn.textContent;
  try {
    let logs = [];
    try {
      const res = await chrome.runtime.sendMessage({
        target: "service-worker",
        action: "get-offscreen-logs",
      });
      if (res && Array.isArray(res.logs)) logs = res.logs;
    } catch {
      logs = ["(engine logs unavailable: the service worker did not respond)"];
    }
    const settings = await getSettings();
    await navigator.clipboard.writeText(
      formatDiagnosticsMarkdown(
        settings,
        {
          version: chrome.runtime.getManifest().version,
          browser: navigator.userAgent,
          webgpu: "gpu" in navigator ? "available" : "unavailable",
        },
        logs,
      ),
    );
    copyDiagnosticsBtn.textContent = t("copied");
  } catch {
    copyDiagnosticsBtn.textContent = t("copyFailed");
  }
  setTimeout(() => {
    copyDiagnosticsBtn.textContent = original;
  }, 1500);
});
