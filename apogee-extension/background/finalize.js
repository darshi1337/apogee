import {
  toUserMessage,
  UserFacingError,
  formatNotificationMessage,
} from "../lib/util/userError.js";
import { t } from "../lib/util/i18n.js";
import { errorHelpUrl } from "../lib/util/errorHelp.js";
import { getSettings } from "../lib/storage/settings.js";
import { NotificationTargetManager } from "../lib/util/notificationTargets.js";
import {
  asFocusKeyword,
  getPromptsCacheKeyForSettings,
  getSummaryCacheKeyForSettings,
  hashUrl,
  persistSummaryIfAllowed,
  shouldPersist,
  isPrivateUrl,
} from "../lib/storage/pageCache.js";
import { saveViewStateIfJobMatches } from "../lib/storage/viewState.js";
import {
  getProviderType,
  getModelForSettings,
} from "../lib/engines/providers.js";
import { MAX_FINALIZE_TEXT_CHARS } from "../lib/extract/fileLimits.js";
import { cleanModelOutput } from "../lib/util/markdown.js";
import { isRemoteProvider } from "../lib/engines/remoteModels.js";
import { broadcastToStream } from "../lib/util/streamBroadcast.js";
import { activeStreams, registerStreamJob } from "./streams.js";
import { runSuggestQuestionsJob } from "./suggestQuestions.js";

// Finalize path: trust-boundary rebuild of job metadata, persistence of
// finished summaries, completion/failure notification, and the preserved
// text retry store. The service worker keeps routing and engine-running;
// stream registry comes from streams.js, follow-up questions from
// suggestQuestions.js. No imports from the worker.

// Summaries that finished generating but could not be persisted (e.g. storage
// quota). Kept in memory so the text survives for a retry even when every
// storage write is rejecting. Bounded by count and age via
// NotificationTargetManager so a quota-stuck browser cannot grow it without
// limit; expiry is lazy on preserve/take.
const MAX_PENDING_FINALIZE_RETRIES = 10;
const MAX_PENDING_FINALIZE_AGE_MS = 5 * 60 * 1000;
export const pendingFinalizeRetries = new NotificationTargetManager({
  ttlMs: MAX_PENDING_FINALIZE_AGE_MS,
  maxCapacity: MAX_PENDING_FINALIZE_RETRIES,
});

export function preservePendingFinalize(
  { finalize, model, title, url, text },
  now = Date.now(),
) {
  const jobId = finalize?.jobId || finalize?.cacheKey || `${now}`;
  pendingFinalizeRetries.set(jobId, { finalize, model, title, url, text }, now);
  return jobId;
}

export function takePendingFinalize(jobId, now = Date.now()) {
  return pendingFinalizeRetries.take(jobId, now);
}

export const FINALIZE_FAILED_MESSAGE =
  "Couldn't save this summary (storage unavailable). The text above is preserved — try summarizing again.";

export const notificationTargets = new NotificationTargetManager();

export function notifyJobFailed(err) {
  console.error("Background summarize failed:", err);
  if (typeof chrome.notifications === "undefined") return;
  const message = toUserMessage(err);
  const notificationId = `apogee-summary-error-${crypto.randomUUID()}`;
  // A notification body cannot hold a link, so clicking it opens the explanation instead of focusing the tab.
  notificationTargets.set(notificationId, { helpUrl: errorHelpUrl(message) });
  chrome.notifications.create(notificationId, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("assets/icon-96.png"),
    title: "Summarize failed",
    message: formatNotificationMessage(
      message,
      " Click to see what this means.",
    ),
  });
}

export function notifyFinalizeFailure({ finalize, error, streamId }) {
  console.error("Failed to finalize summary:", error);
  const jobId = finalize?.jobId || null;
  const promptsCacheKey = finalize?.promptsCacheKey || null;
  const stream = streamId ? activeStreams.get(streamId) : null;
  if (stream) {
    try {
      broadcastToStream(stream, {
        type: "error",
        error: FINALIZE_FAILED_MESSAGE,
        userFacing: true,
        finalizeFailed: true,
        jobId,
        promptsCacheKey,
      });
    } catch {
      // intent: best-effort, ignore if already closed/unavailable
    }
  }
  try {
    chrome.runtime
      .sendMessage({
        type: "finalize-failed",
        jobId,
        promptsCacheKey,
        error: FINALIZE_FAILED_MESSAGE,
      })
      .catch(() => {});
  } catch {
    // intent: best-effort, ignore if already closed/unavailable
  }
  if (finalize?.notifyOnFinish) {
    try {
      notifyJobFailed(new UserFacingError(FINALIZE_FAILED_MESSAGE));
    } catch {
      // intent: best-effort, ignore if already closed/unavailable
    }
  } else if (!stream) {
    // No popup stream to show the banner and no completion notification
    // requested: the notification is the only user-visible surface left.
    // Background-initiated summaries always set notifyOnFinish, so this only
    // fires for popup flows whose stream already went away.
    try {
      chrome.runtime
        .sendMessage({
          type: "model-progress",
          progress: { progress: 0, text: FINALIZE_FAILED_MESSAGE },
        })
        .catch(() => {});
    } catch {
      // intent: best-effort, ignore if already closed/unavailable
    }
  }
}

function notifyJobComplete({ title, tabId, windowId }) {
  if (typeof chrome.notifications === "undefined") return;
  const notificationId = `apogee-summary-${crypto.randomUUID()}`;
  notificationTargets.set(notificationId, { tabId, windowId });
  const rawMsg = title ? `"${title}" is ready to view.` : "Click to view it.";
  chrome.notifications.create(notificationId, {
    type: "basic",
    iconUrl: chrome.runtime.getURL("assets/icon-96.png"),
    title: "Summary ready",
    message: formatNotificationMessage(rawMsg, ""),
  });
}

export async function buildTrustedFinalize(payload, executionSettings = null) {
  if (!payload || typeof payload !== "object") return null;

  const rawFinalize = payload.finalize || {};
  const customContent = rawFinalize.customContent === true;
  const rawUrl =
    typeof payload.url === "string"
      ? payload.url
      : typeof rawFinalize.persistUrl === "string"
        ? rawFinalize.persistUrl
        : "";
  if (!rawUrl && !customContent) return null;

  const settings = executionSettings || (await getSettings());
  const providerType = getProviderType(settings);
  const useSettingsModel =
    Boolean(executionSettings) || isRemoteProvider(providerType);
  const model = useSettingsModel
    ? getModelForSettings(settings)
    : payload.model || getModelForSettings(settings);
  const isSelection = Boolean(rawFinalize.isSelection);
  // The summary key keeps the selection fragment (unchanged behavior). The
  // prompts key uses the plain page identity: the page type and the selected
  // text hash already isolate selections. The UI supplies that key to the
  // suggest-questions handler, which treats it as authoritative (#497).
  const identityUrl = rawUrl || `local:${await hashUrl(payload.content || "")}`;
  const cacheUrl = isSelection ? `${rawUrl}#apogee-selection` : identityUrl;
  const pageType = isSelection
    ? "selection"
    : typeof rawFinalize.pageType === "string"
      ? rawFinalize.pageType
      : typeof payload.type === "string"
        ? payload.type
        : "";
  const selectionText =
    isSelection && typeof rawFinalize.selectionText === "string"
      ? rawFinalize.selectionText
      : "";

  const cacheKey = await getSummaryCacheKeyForSettings(
    cacheUrl,
    settings,
    model,
    asFocusKeyword(payload.focusKeyword),
  );
  const promptsCacheKey = await getPromptsCacheKeyForSettings(
    identityUrl,
    settings,
    model,
    asFocusKeyword(payload.focusKeyword),
    {
      providerType,
      pageType,
      selectionText,
    },
  );

  const persist = isSelection ? false : await shouldPersist(rawUrl);

  const jobId =
    typeof rawFinalize.jobId === "string" && rawFinalize.jobId
      ? rawFinalize.jobId
      : `summary-${crypto.randomUUID()}`;

  const tabId =
    typeof rawFinalize.tabId === "number" ? rawFinalize.tabId : null;
  const windowId =
    typeof rawFinalize.windowId === "number" ? rawFinalize.windowId : null;
  const notifyOnFinish = Boolean(rawFinalize.notifyOnFinish);
  const sensitive = await isPrivateUrl(rawUrl, settings);

  return {
    cacheKey,
    promptsCacheKey,
    persist,
    persistUrl: rawUrl,
    isSelection,
    customContent,
    providerType,
    ...(isRemoteProvider(providerType)
      ? {
          execution: {
            provider: providerType,
            model,
            revision: settings[`${providerType}GenerationRevision`],
          },
        }
      : {}),
    model,
    pageType,
    selectionText,
    // Only the loopback Ollama path needs a host. Remote jobs never reach
    // the suggest-questions local path, and the key must not appear as
    // host: undefined in the trusted payload.
    ...(isRemoteProvider(providerType) ? {} : { host: settings.ollamaHost }),
    notifyOnFinish,
    sensitive,
    tabId,
    jobId,
    windowId,
    language: settings.summaryLanguage,
    translationEngine: settings.translationEngine,
    customInstructions: settings.customInstructions || "",
    focusKeyword: asFocusKeyword(payload.focusKeyword),
  };
}

export async function recordPopupSummaryStream(
  payload,
  streamId,
  { assertAuthorized } = {},
) {
  const finalize = payload?.finalize;
  if (!finalize?.jobId || finalize.tabId == null) return;
  await assertAuthorized?.();
  registerStreamJob(streamId, {
    finalize,
    model: finalize.model || payload.model,
    title: payload.title,
    url: payload.url,
  });
  await saveViewStateIfJobMatches(
    finalize.tabId,
    finalize.jobId,
    {
      streamId,
      // Normal/selection summaries can repeat the tab URL so the write also
      // honors sensitive/private-host scrubbing. Pasted content has no tab
      // identity; sending its source URL would change urlHash and break the
      // restore match, so it relies on the global history-off scrub.
      url: finalize.customContent
        ? undefined
        : finalize.persistUrl || payload.url,
      promptsCacheKey: finalize.promptsCacheKey,
      providerType: finalize.providerType,
      model: finalize.model || payload.model,
      pageType: typeof finalize.pageType === "string" ? finalize.pageType : "",
      focusKeyword: asFocusKeyword(finalize.focusKeyword),
      // A normal summary merges into the previous job's state, so clear the
      // selection fields explicitly instead of inheriting another summary's.
      isSelection: finalize.isSelection === true,
      selectionText:
        finalize.isSelection === true &&
        typeof finalize.selectionText === "string"
          ? finalize.selectionText
          : "",
      summaryLanguage: finalize.language,
      translationEngine: finalize.translationEngine,
    },
    "summarizing",
    { assertAuthorized },
  );
}

export async function finalizeSummaryJob(
  { finalize, model, title, url, text, streamId = null },
  { ensureOffscreenDocument, assertAuthorized } = {},
) {
  if (!finalize) return { ok: true, persisted: false };
  await assertAuthorized?.();
  model = finalize.model || model;
  // Clean before bounding so an oversized leading <think> block does not
  // push the closing tag and final answer past the truncation cutoff.
  if (typeof text === "string") text = cleanModelOutput(text);
  // stream-finished text arrives via extension messaging and fans out into
  // cache/history/view-state: bound it at the trust boundary before use.
  if (typeof text === "string" && text.length > MAX_FINALIZE_TEXT_CHARS) {
    text =
      `${text.slice(0, MAX_FINALIZE_TEXT_CHARS).trim()}\n\n` +
      `[...summary truncated to the first ${MAX_FINALIZE_TEXT_CHARS} characters...]`;
  }
  const {
    cacheKey,
    promptsCacheKey,
    persist,
    persistUrl,
    isSelection,
    providerType,
    pageType = "",
    selectionText = "",
    host,
    notifyOnFinish,
    sensitive,
    tabId,
    jobId,
    windowId,
    language,
    translationEngine,
    customInstructions,
    focusKeyword = "",
    contentHash,
    createdAt,
  } = finalize;

  let authorizationFailed = false;
  const assertCommitAuthorized = assertAuthorized
    ? async () => {
        try {
          await assertAuthorized();
        } catch (err) {
          authorizationFailed = true;
          throw err;
        }
      }
    : undefined;
  try {
    const saveSummaryViewState = () =>
      saveViewStateIfJobMatches(
        tabId,
        jobId,
        {
          view: "summaryView",
          subview: "summary",
          url: persistUrl || url,
          streamId: null,
          summaryText: text,
          promptsCacheKey,
          providerType,
          model,
          pageType: typeof pageType === "string" ? pageType : "",
          focusKeyword: asFocusKeyword(focusKeyword),
          // Explicitly normalise, so a normal summary never inherits a prior
          // selection's flag or text through the view-state merge.
          isSelection: isSelection === true,
          selectionText:
            isSelection === true && typeof selectionText === "string"
              ? selectionText
              : "",
          summaryLanguage: language,
          translationEngine,
        },
        "summarizing",
        { assertAuthorized: assertCommitAuthorized },
      );

    if (typeof text !== "string" || !text.trim()) {
      if (persist || isSelection) {
        await saveSummaryViewState();
      } else {
        await assertCommitAuthorized?.();
      }
      if (notifyOnFinish) {
        notifyJobFailed(new UserFacingError(t("emptySummary")));
      }
      return { ok: true, persisted: false };
    }

    // `persist` is what was true when the job started. The write only happens if it is still true now, so turning history off mid-generation also excludes the summary that is running.
    // Keep the view-state commit inside the cache write so a revocation between
    // the two writes rolls both back instead of leaving a cached summary.
    const persisted =
      persist &&
      (await persistSummaryIfAllowed(
        persistUrl || url,
        cacheKey,
        promptsCacheKey,
        text,
        title,
        null,
        {
          assertAuthorized: assertCommitAuthorized,
          afterCommit: saveSummaryViewState,
          contentHash,
          createdAt,
          pageType,
        },
      ));

    if (!persisted && isSelection) {
      await saveSummaryViewState();
    }
    // Offer a review only after a summary has actually been saved.
    // Failure to record review eligibility must not fail summary saving.
    if (persisted) {
      try {
        const { reviewAskState } =
          await chrome.storage.local.get("reviewAskState");

        if (reviewAskState !== "dismissed") {
          await chrome.storage.local.set({
            reviewAskState: "pending",
          });
        }
      } catch {
        // Review prompting is optional; ignore local storage failures.
      }
    }
    runSuggestQuestionsJob(
      {
        promptsCacheKey,
        persist: persisted,
        persistUrl: persistUrl || url,
        providerType,
        host,
        title,
        url,
        summary: text,
        execution: finalize.execution,
        model,
        language,
        translationEngine,
        customInstructions,
        focusKeyword,
      },
      { ensureOffscreenDocument },
    ).catch((err) => console.error("Suggest-questions job failed:", err));
    if (notifyOnFinish) {
      notifyJobComplete({ title: sensitive ? "" : title, tabId, windowId });
    }
    return { ok: true, persisted: !!persisted };
  } catch (err) {
    if (authorizationFailed) throw err;
    // Re-verify before preserving a retry so a revoked job cannot be
    // resurrected. Fail closed on a user-facing revocation; a transient
    // failure (e.g. storage unavailable) while re-checking must not mask
    // the original error, so preserve the retry and return it instead.
    try {
      await assertCommitAuthorized?.();
    } catch (recheckErr) {
      if (
        recheckErr?.isUserFacing ||
        /Revoked|authorization changed/i.test(recheckErr?.message || "")
      )
        throw recheckErr;
      console.warn(
        "Could not re-verify remote authorization before preserving retry.",
        recheckErr,
      );
    }
    preservePendingFinalize({ finalize, model, title, url, text });
    notifyFinalizeFailure({ finalize, title, error: err, streamId });
    return { ok: false, error: err };
  }
}
