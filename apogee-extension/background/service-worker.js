import { attachTranscriptionPort } from "./transcriptionWorker.js";

import {
  getTranscriptionSettings,
  saveTranscriptionSettings,
} from "./transcriptionSettings.js";
import { summarizeText } from "../lib/summarize/ollamaSummarize.js";
import { resolveEffectiveLanguage } from "../lib/language/detectLanguage.js";
import { streamInTargetLanguage } from "../lib/language/languageOutput.js";
import { opusTranslateFnFor } from "../lib/language/opusTranslateEngine.js";
import { chatStream, checkHealth } from "../lib/engines/ollamaClient.js";
import {
  chatStream as llamaChatStream,
  checkHealth as llamaCheckHealth,
} from "../lib/engines/llamaCppClient.js";
import { getMaxChunkChars, getMaxChunks } from "../lib/engines/modelLimits.js";
import {
  createStreamState,
  emitChunkToState,
  finishStateWithStats,
  isStreamTerminal,
  replayStreamToPort,
} from "../lib/util/streamState.js";
import { chunkBySections } from "../lib/summarize/sections.js";
import { UserFacingError } from "../lib/util/userError.js";
import { t } from "../lib/util/i18n.js";
import {
  getOptionalOriginsForUrl,
  hasHostPermissions,
  requestHostPermissions,
  siteOriginsForUrl,
} from "../lib/util/permissions.js";
import { disconnectIfUnknownPort } from "../lib/util/streamBroadcast.js";
import { ensureLoopbackCorsRule } from "../lib/util/loopbackCors.js";
import {
  buildAnswerPrompt,
  buildMultiTabSummaryPrompt,
  buildExtractNotesPrompt,
  buildSynthesisPrompt,
  withCustomInstructions,
} from "../lib/summarize/prompts.js";
import { truncateForPrompt } from "../lib/summarize/chunk.js";
import { cleanText } from "../lib/summarize/cleaner.js";
import { createSummarizeProgressTracker } from "../lib/summarize/progress.js";
import { mapReduceStream } from "../lib/summarize/mapReduce.js";
import { extractPdfText } from "../lib/extract/pdfExtract.js";
import {
  MAX_FEED_BYTES,
  resolveFeedRequest,
} from "../lib/extract/feedExtract.js";
import {
  MAX_BILIBILI_SUBTITLE_CHARS,
  MAX_BILIBILI_SUBTITLE_SEGMENTS,
  MAX_PASTED_CHARS,
  MAX_UPLOAD_FILE_BYTES,
  isDirectMediaUrl,
  truncateWithNote,
} from "../lib/extract/fileLimits.js";
import {
  recordPageAccessEvent,
  getActivityAuditSummary,
} from "../lib/storage/activityAudit.js";
import {
  retrieveRelevantContent,
  findBestPassage,
} from "../lib/retrieval/rag.js";
import {
  withTransformersEngine,
  getTransformersStatus,
  transformersChatStream,
} from "../lib/engines/transformersEngine.js";
import { getSettings } from "../lib/storage/settings.js";
import {
  getRemoteSettings,
  saveRemoteSettings,
  refreshRemoteModels,
} from "../lib/storage/remoteSettings.js";
import { initDebugLogging, sanitizeLogMessage } from "../lib/util/log.js";
import {
  hashUrl,
  asFocusKeyword,
  getPromptsCacheKeyForSettings,
  getSummaryCacheKeyForSettings,
  getSummaryContentHash,
  findReusableSummary,
  persistContent,
  getCachedContent,
  shouldPersist,
  isPrivateUrl,
  CACHEABLE_PAGE_TYPES,
} from "../lib/storage/pageCache.js";
import {
  extractFromActiveTab,
  extractPdfContent,
} from "../lib/extract/pageExtraction.js";
import {
  normalizeSelectedText,
  isSummarizableSelection,
  MIN_SELECTION_LENGTH,
} from "../lib/extract/selection.js";
import {
  getProviderType,
  getModelForSettings,
} from "../lib/engines/providers.js";
import { PROVIDERS } from "../lib/constants.js";
import {
  OFFSCREEN_READY_TIMEOUT_MS,
  OFFSCREEN_WORK_TIMEOUT_MS,
  OFFSCREEN_PROBE_TIMEOUT_MS,
  OFFSCREEN_UNRESPONSIVE_ERROR_CODE,
  LLM_HEALTH_CHECK_TIMEOUT_MS,
  SPONSORBLOCK_FETCH_TIMEOUT_MS,
  BILIBILI_FETCH_TIMEOUT_MS,
} from "../lib/constants.js";
import {
  broadcastToStream,
  disconnectStreamPorts,
  safeDisconnect,
  safePost,
} from "../lib/util/streamBroadcast.js";
import { tryParseUrl } from "../lib/util/url.js";
import { cleanModelOutput } from "../lib/util/markdown.js";
import { withTimeout } from "../lib/util/withTimeout.js";
import {
  loadViewState,
  saveViewState,
  saveViewStateIfJobMatches,
  removeViewState,
  cleanupOrphanedViewStates,
} from "../lib/storage/viewState.js";
import {
  COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
  NOTHING_TO_SUMMARIZE_ERROR_MSG,
  COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG,
  PDF_TOO_LARGE_ERROR_MSG,
  MEDIA_TAB_PANEL_GUIDANCE_MSG,
} from "../lib/util/messages.js";
import {
  hasOffscreenAPI,
  nextStreamId,
  activeStreams,
  registeredStreamJobs,
  takeExpiredStreamJob,
  registerStreamJob,
  scheduleStreamCleanup,
  handleStreamCleanupAlarm,
  STREAM_CLEANUP_PREFIX,
  EXPIRED_STREAM_ERROR,
  startKeepAlive,
  hasBackgroundJobsInflight,
  hasOffscreenWorkInflight,
  isOffscreenStream,
  forwardCancelToOffscreen,
  relayToOffscreenStream,
  clearOffscreenRelayRefs,
  claimStreamFinish,
  trackFinalizeJob,
  sendToOffscreen,
} from "./streams.js";
import {
  OLLAMA_PROVIDER,
  LLAMACPP_PROVIDER,
  validateLoopbackHost,
} from "./loopbackProviders.js";
import {
  buildTrustedFinalize,
  recordPopupSummaryStream,
  finalizeSummaryJob,
  preservePendingFinalize,
  notifyFinalizeFailure,
  notifyJobFailed,
  notificationTargets,
  FINALIZE_FAILED_MESSAGE,
} from "./finalize.js";
import {
  runSuggestQuestionsJob,
  SKIP_LOOKUP_STATUS,
} from "./suggestQuestions.js";
import {
  createRemoteJobContext,
  generateRemote,
  isRemoteProvider,
  remoteChatStream,
  awaitRemoteStep,
  validateRemoteGenerationPayload,
} from "./remoteGeneration.js";
import { hasRemoteGenerationPermissions } from "../lib/engines/remoteCredentials.js";

// Names background tests import from this module. Implementations live in
// finalize.js and streams.js; the re-exports keep existing import paths
// working while the worker stays a thin router.
export {
  finalizeSummaryJob,
  preservePendingFinalize,
  takePendingFinalize,
  pendingFinalizeRetries,
  FINALIZE_FAILED_MESSAGE,
} from "./finalize.js";
export {
  offscreenRelayInflight,
  trackOffscreenRelay,
  untrackOffscreenRelay,
  hasWorkInFlight,
} from "./streams.js";

initDebugLogging();

let offscreenReady = false;
const offscreenLogs = [];

let popupConnections = 0;
// Multiple popup contexts can be open at once (e.g. two windows), so track
// them by count: one disconnect must not mark the others as gone.
const isPopupConnected = () => popupConnections > 0;

let _offscreenScriptReadyResolve = null;
let offscreenScriptReadyPromise = new Promise((resolve) => {
  _offscreenScriptReadyResolve = resolve;
});

let ensureOffscreenPromise = null;
let offscreenLifecycleVersion = 0;
let offscreenLastStartAt = 0;
let offscreenClosePromise = null;

function ensureOffscreenDocument() {
  // A close already passed its last idle check. Let it finish, then create a
  // fresh document for this run instead of handing it one that is shutting.
  if (offscreenClosePromise) {
    const closing = offscreenClosePromise;
    return closing.then(() => {
      if (offscreenClosePromise === closing) offscreenClosePromise = null;
      return ensureOffscreenDocument();
    });
  }
  offscreenLifecycleVersion += 1;
  offscreenLastStartAt = Date.now();
  if (!ensureOffscreenPromise) {
    ensureOffscreenPromise = ensureOffscreenDocumentOnce().finally(() => {
      ensureOffscreenPromise = null;
    });
  }
  return ensureOffscreenPromise;
}

async function offscreenDocumentExists() {
  if (!hasOffscreenAPI) return false;
  if (typeof chrome.runtime.getContexts === "function") {
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL("offscreen/offscreen.html")],
    });
    return existingContexts.length > 0;
  }
  return offscreenReady;
}

async function ensureOffscreenDocumentOnce() {
  if (!hasOffscreenAPI) {
    throw new Error(
      "In-browser AI (WebLLM) needs Chrome's offscreen API, which this " +
        "browser doesn't support. Use the In-Browser (Transformers.js) or " +
        "Local Ollama provider in Settings instead.",
    );
  }

  if (await offscreenDocumentExists()) {
    offscreenReady = true;
    if (!isPopupConnected()) scheduleOffscreenIdleClose();
    return;
  }

  offscreenReady = false;
  offscreenScriptReadyPromise = new Promise((resolve) => {
    _offscreenScriptReadyResolve = resolve;
  });

  chrome.runtime
    .sendMessage({
      type: "model-progress",
      progress: { text: "Reconnecting to local model...", progress: 0 },
    })
    .catch(() => {});

  await chrome.offscreen.createDocument({
    url: "offscreen/offscreen.html",
    reasons: ["WORKERS"],
    justification: "WebGPU-based LLM inference via @mlc-ai/web-llm",
  });

  offscreenReady = false;

  await withTimeout(offscreenScriptReadyPromise, OFFSCREEN_READY_TIMEOUT_MS, {
    onTimeout: () => {
      throw new Error(
        "Offscreen document did not signal ready within 8 seconds. " +
          "Reload the extension and retry.",
      );
    },
  });

  offscreenReady = true;

  if (!isPopupConnected()) scheduleOffscreenIdleClose();
}

// Tag a job with its content hash and return the text of a matching summary,
// or null to generate. `provider` is the engine about to run, which engine
// fallback can make differ from settings. Jobs that may not be saved
// (sensitive pages, history off, selections) never touch the cache. Reuse is
// a shortcut, so a failed lookup falls through to generation.
async function findReusedText(payload, provider, settings) {
  const { finalize, content } = payload;
  if (!finalize?.persist || typeof content !== "string" || !content.trim())
    return null;
  try {
    finalize.contentHash = await getSummaryContentHash(content, settings, {
      provider,
      model: payload.model,
      focusKeyword: finalize.focusKeyword,
      pageType: finalize.pageType,
    });
    const reused = await findReusableSummary(
      finalize.cacheKey,
      finalize.contentHash,
    );
    if (!reused) return null;
    finalize.createdAt = reused.createdAt;
    return reused.text;
  } catch (err) {
    console.warn("Summary reuse lookup failed, generating instead:", err);
    return null;
  }
}

// Emit saved text as one chunk, without a made-up generation speed.
function emitReusedText({ stream, emitChunk }, text) {
  emitChunk(text);
  Object.assign(stream, {
    tokenCount: 0,
    startTime: null,
    firstTokenTime: null,
  });
}

// Serve saved text through a normal buffered stream, so the popup, view state,
// and finalize path behave exactly as they do for a generated summary.
function startReusedStream(streamId, payload, text) {
  const buffered = createBufferedStream(streamId, payload);
  emitReusedText(buffered, text);
  buffered.finish({ type: "done" });
}

// Shared head for the ollama/llamacpp/transformers stream actions: rebuild
// the finalize worker-side (so callers cannot forge cache keys), merge it
// into the payload with any caller extras, and register the popup
// view-state. When `reused` is true the stream is already served. The webllm
// summarize/ask case keeps its own gate on message.action, so it stays out.
async function prepareStreamPayload(
  kind,
  provider,
  settings,
  rawPayload,
  extra = {},
) {
  const trustedFinalize =
    rawPayload?.action === "summarize" || rawPayload?.finalize
      ? await buildTrustedFinalize(rawPayload)
      : null;
  const payload = {
    ...rawPayload,
    ...(trustedFinalize ? { finalize: trustedFinalize } : {}),
    ...extra,
  };
  const reusedText =
    payload.action === "summarize"
      ? await findReusedText(payload, provider, settings)
      : null;
  const streamId = nextStreamId(reusedText ? "cached" : kind);
  await recordPopupSummaryStream(payload, streamId);
  if (reusedText) startReusedStream(streamId, payload, reusedText);
  return { streamId, payload, reused: Boolean(reusedText) };
}

async function getRelevantAskContent(content, question) {
  if (!hasOffscreenAPI) {
    try {
      return await retrieveRelevantContent({ content, question });
    } catch (err) {
      console.error(
        "Relevant-content retrieval in background failed, falling back to truncation:",
        err,
      );
      return truncateForPrompt(content);
    }
  }
  try {
    await ensureOffscreenDocument();
    const resp = await sendToOffscreen(
      {
        target: "offscreen",
        action: "retrieve-context",
        payload: { content, question },
      },
      OFFSCREEN_WORK_TIMEOUT_MS,
    );
    if (resp?.error) throw new Error(resp.error);
    return resp.content;
  } catch (err) {
    console.error(
      "Relevant-content retrieval via offscreen failed, falling back to truncation:",
      err,
    );
    return truncateForPrompt(content);
  }
}

export function createBufferedStream(
  streamId,
  {
    finalize,
    model,
    title,
    url,
    autoFinalize = true,
    controller = new AbortController(),
  },
) {
  const stream = createStreamState({
    errorUserFacing: false,
    controller,
  });
  activeStreams.set(streamId, stream);
  // Deadline from creation, not first chunk: a local HTTP request that hangs
  // before its first token would otherwise stay in activeStreams forever and
  // keep the worker awake. Progress re-slides this same window below.
  scheduleStreamCleanup(streamId);
  startKeepAlive();

  const finish = (msg) => {
    // A stream reaches its terminal state once. Cleanup marks a reclaimed
    // stream done, so a late or duplicate finish must not broadcast another
    // done or save the same job twice (#628).
    if (isStreamTerminal(stream)) return;
    if (msg.type === "done") {
      msg = finishStateWithStats(stream, msg);
    }
    if (msg.type === "error") {
      stream.error = msg.error;
      stream.errorUserFacing = !!msg.userFacing;
      stream.done = true;
    }
    broadcastToStream(stream, msg);
    scheduleStreamCleanup(streamId);
    if (msg.type === "done" && autoFinalize && finalize) {
      // The stream is already done, so the save itself must hold the
      // keep-alive until the write settles.
      const releaseFinalize = trackFinalizeJob(streamId);
      finalizeSummaryJob(
        {
          finalize,
          model,
          title,
          url,
          text: stream.text,
          streamId,
        },
        { ensureOffscreenDocument },
      )
        .catch((err) => console.error("Failed to finalize summary:", err))
        .finally(() => releaseFinalize?.());
    }
  };

  const emitChunk = (text) =>
    emitChunkToState(stream, text, () => scheduleStreamCleanup(streamId));

  return { stream, finish, emitChunk };
}

function prepareRemoteStream(streamId, payload, context) {
  return createBufferedStream(streamId, {
    ...payload,
    model: context.model,
    controller: context.controller,
    autoFinalize: false,
  });
}

async function discardPreparedRemoteStream(streamId, prepared, finalize) {
  registeredStreamJobs.delete(streamId);
  if (prepared) {
    prepared.stream.controller.abort();
    prepared.finish({
      type: "error",
      error: "Remote generation could not start. Review Settings and retry.",
      userFacing: true,
    });
    disconnectStreamPorts(prepared.stream);
    activeStreams.delete(streamId);
    await chrome.alarms.clear(`${STREAM_CLEANUP_PREFIX}${streamId}`);
  }
  if (finalize?.tabId != null && finalize.jobId) {
    try {
      await saveViewStateIfJobMatches(
        finalize.tabId,
        finalize.jobId,
        { streamId: null },
        "summarizing",
      );
    } catch {
      // Storage may be the startup failure; cleanup must preserve that error.
    }
  }
}

async function startRemoteStream(streamId, payload, context, prepared) {
  const { stream, finish, emitChunk } = prepared;
  // Reasoning, keep-alives and map-stage tokens may precede visible output.
  // Keep the worker deadline aligned with the transport's activity checks.
  context.onActivity = () => {
    if (!stream.done && !stream.cancelled && !context.signal.aborted)
      scheduleStreamCleanup(streamId);
  };
  const tracker = createSummarizeProgressTracker((text) => {
    chrome.runtime
      .sendMessage({
        type: "model-progress",
        progress: { progress: 0, text },
        modelId: context.model,
      })
      .catch(() => {});
  });
  try {
    const reusedText =
      payload.action === "summarize"
        ? await findReusedText(payload, context.provider, context.settings)
        : null;
    if (reusedText) {
      await context.assertActive();
      emitReusedText(prepared, reusedText);
    } else {
      for await (const token of generateRemote(context, payload, {
        getRelevantContent: getRelevantAskContent,
        onProgress: tracker.onProgress,
      }))
        emitChunk(token);
    }
    await context.assertActive();
    if (payload.finalize) {
      const result = await finalizeSummaryJob(
        {
          finalize: payload.finalize,
          model: context.model,
          title: payload.title,
          url: payload.url,
          text: stream.text,
          streamId,
        },
        { assertAuthorized: context.assertActive },
      );
      if (!result.ok) {
        finish({
          type: "error",
          error: FINALIZE_FAILED_MESSAGE,
          userFacing: true,
        });
        return;
      }
    }
    await context.assertActive();
    finish({ type: "done" });
  } catch (error) {
    finish({
      type: "error",
      error: error?.isUserFacing
        ? error.message
        : "Remote generation failed. Review Settings and retry.",
      userFacing: true,
    });
  } finally {
    context.onActivity = null;
    registeredStreamJobs.delete(streamId);
    context.dispose();
  }
}

async function startLocalHttpStream(
  streamId,
  {
    action,
    host,
    model,
    title,
    url,
    content,
    mode,
    type,
    question,
    finalize,
    language,
    translationEngine,
    isSelection,
    focusKeyword,
    domSnapshot,
    apiKey,
  },
  client = OLLAMA_PROVIDER,
) {
  const { stream, finish, emitChunk } = createBufferedStream(streamId, {
    finalize,
    model,
    title,
    url,
  });

  // Ingress bound removed: long pages flow to the chunker, which bounds
  // model calls via MAX_ABSOLUTE_MAP_CHUNKS.
  let validHost;
  try {
    validHost = validateLoopbackHost(host, client.label);
  } catch (err) {
    finish({
      type: "error",
      error: err.message,
      userFacing: !!err?.isUserFacing,
    });
    return;
  }

  // Populated once the final chunk carries the backend's own token count and duration (Ollama's eval_count/eval_duration, llama.cpp's timings). It is more accurate than our own count since it excludes network transit.
  let serverStats = null;

  // Ollama's client ignores the extra option; llama.cpp's uses it when the server was started with --api-key.
  const chatStreamFn = (h, m, p, opts) =>
    client.chatStream(h, m, p, {
      ...opts,
      apiKey,
      onFinalStats: (s) => {
        serverStats = s;
      },
    });

  // Only a provider that can report its own window gets an explicit chunk size; everyone else keeps the model-name inference in getMaxChunkChars.
  let chunkTextFn;
  let maxChunkChars;
  if (client.getContextTokens) {
    try {
      const contextTokens = await client.getContextTokens(
        validHost,
        apiKey,
        model,
      );
      maxChunkChars = getMaxChunkChars(model, contextTokens);
      chunkTextFn = (text, limit) =>
        chunkBySections(text, Math.min(maxChunkChars, limit || maxChunkChars));
    } catch (err) {
      // A window we could not read is not worth failing the job over: fall through to the name-based estimate the other providers use.
      console.error("llama.cpp context-window lookup failed:", err);
    }
  }

  const reportProgress = (text, kind) => {
    chrome.runtime
      .sendMessage({
        type: "model-progress",
        progress: { progress: 0, text, ...(kind ? { kind } : {}) },
        modelId: model,
      })
      .catch(() => {});
  };
  const tracker = createSummarizeProgressTracker((text) =>
    reportProgress(text),
  );

  const translateFn = opusTranslateFnFor(translationEngine, (p) =>
    reportProgress(p.text, p.kind),
  );

  try {
    // Settings load inside the run (#466): a storage failure must end the
    // stream with an error, not reject after registration with no word.
    const { customInstructions } = await getSettings();
    let generator;
    if (action === "summarize") {
      generator = summarizeText(
        {
          text: content,
          title,
          url,
          mode,
          type,
          model,
          language: await resolveEffectiveLanguage(content, language),
          customInstructions,
          isSelection,
          focusKeyword,
          domSnapshot,
          ...(maxChunkChars ? { maxChunkChars } : {}),
          host: validHost,
          signal: stream.controller.signal,
        },
        {
          chatStreamFn,
          ...(chunkTextFn ? { chunkTextFn } : {}),
          translateFn,
          onProgress: tracker.onProgress,
        },
      );
    } else if (action === "ask") {
      const relevantContent = await getRelevantAskContent(content, question);
      const prompt = withCustomInstructions(
        buildAnswerPrompt(title, url, relevantContent, question),
        customInstructions,
      );
      const chat = (p, opts) => chatStreamFn(validHost, model, p, opts);
      generator = streamInTargetLanguage(
        chat,
        prompt,
        await resolveEffectiveLanguage(content, language),
        { signal: stream.controller.signal, translateFn },
      );
    } else {
      throw new Error(`Unknown ${client.streamKind} action: ${action}`);
    }

    for await (const token of generator) {
      emitChunk(token);
    }
    finish({ type: "done", serverStats });
  } catch (err) {
    finish({
      type: "error",
      error: err.message,
      userFacing: !!err?.isUserFacing,
    });
  }
}

async function startTransformersStream(
  streamId,
  {
    action,
    model,
    title,
    url,
    content,
    mode,
    type,
    question,
    finalize,
    language,
    translationEngine,
    isSelection,
    focusKeyword,
    domSnapshot,
  },
) {
  const { stream, finish, emitChunk } = createBufferedStream(streamId, {
    finalize,
    model,
    title,
    url,
  });

  const onProgress = (progress) => {
    chrome.runtime
      .sendMessage({ type: "model-progress", progress, modelId: model })
      .catch(() => {});
  };

  const translateFn = opusTranslateFnFor(translationEngine, onProgress);

  const tracker = createSummarizeProgressTracker((text) =>
    onProgress({ progress: 0, text }),
  );

  try {
    // Settings load inside the run (#466): a storage failure must end the
    // stream with an error, not reject after registration with no word.
    const { customInstructions } = await getSettings();
    await withTransformersEngine(
      model,
      (progress) => onProgress({ ...progress, kind: "download" }),
      async (eng) => {
        if (action === "summarize") {
          const effectiveLanguage = await resolveEffectiveLanguage(
            content,
            language,
          );
          const generator = summarizeText(
            {
              text: content,
              title,
              url,
              mode,
              type,
              model,
              language: effectiveLanguage,
              customInstructions,
              isSelection,
              focusKeyword,
              domSnapshot,
              signal: stream.controller.signal,
            },
            {
              translateFn,
              chatStreamFn: async function* (_host, _model, prompt, opts) {
                let count = 0;
                for await (const token of transformersChatStream(eng, prompt, {
                  system: opts?.system,
                })) {
                  if (stream.cancelled) return;
                  count++;
                  tracker.trackWord(count);
                  yield token;
                }
              },
              onProgress: tracker.onProgress,
            },
          );
          for await (const token of generator) {
            emitChunk(token);
          }
        } else if (action === "ask") {
          const relevantContent = await getRelevantAskContent(
            content,
            question,
          );
          const prompt = withCustomInstructions(
            buildAnswerPrompt(title, url, relevantContent, question),
            customInstructions,
          );
          const chat = (p, opts) =>
            transformersChatStream(eng, p, { system: opts?.system });
          const askLanguage = await resolveEffectiveLanguage(content, language);
          for await (const token of streamInTargetLanguage(
            chat,
            prompt,
            askLanguage,
            {
              signal: stream.controller.signal,
              translateFn,
            },
          )) {
            if (stream.cancelled) break;
            emitChunk(token);
          }
        } else {
          throw new Error(`Unknown transformers-stream action: ${action}`);
        }
      },
      { signal: stream.controller.signal },
    );
    finish({ type: "done" });
  } catch (err) {
    finish({
      type: "error",
      error: err?.message || String(err),
      userFacing: !!err?.isUserFacing,
    });
  }
}

// Shared tail for the local suggestion generators: prompt, language,
// translator, generate, parse. Callers differ only in how they talk to their
// engine (the `chat` closure).
// Shared by runBackgroundSummarize and runExtractOnly (#414): wrap selected
// text as page data so the generic extraction path is skipped.
function buildSelectionPageData(tab, selection) {
  return {
    title: tab.title || t("selectedText"),
    url: tab.url,
    content: selection,
    type: "generic",
    isPdf: false,
  };
}

// Shared by runBackgroundSummarize and runExtractOnly (#414): pull text from
// a PDF tab, mapping oversized/unreadable PDFs to user-facing errors.
async function extractPdfWithFallback(pdfBase64) {
  const maxLength = Math.ceil((MAX_UPLOAD_FILE_BYTES * 4) / 3);

  if (typeof pdfBase64 !== "string" || pdfBase64.length > maxLength) {
    throw new UserFacingError(
      "PDF input missing or exceeds maximum allowed size.",
    );
  }

  if (hasOffscreenAPI) {
    await ensureOffscreenDocument();

    const response = await sendToOffscreen(
      {
        target: "offscreen",
        action: "extract-pdf-ocr",
        payload: { pdfBase64 },
      },
      OFFSCREEN_WORK_TIMEOUT_MS,
    );

    if (response?.error) {
      throw new UserFacingError(response.error);
    }

    return response?.text || "";
  }

  if (typeof document !== "undefined") {
    const { extractPdfWithOcr } = await import("../lib/extract/ocrExtract.js");

    return await extractPdfWithOcr(pdfBase64);
  }

  return await extractPdfText(pdfBase64);
}
async function extractPdfTextOrThrow(tab) {
  let content;
  try {
    content = await extractPdfContent(tab, extractPdfWithFallback);
  } catch (err) {
    const msg = err?.message || String(err);
    if (msg.startsWith("PDF_TOO_LARGE:")) {
      throw new UserFacingError(PDF_TOO_LARGE_ERROR_MSG);
    }
    throw err;
  }
  if (!content?.trim()) {
    throw new UserFacingError(COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG);
  }
  return content;
}

export async function runBackgroundSummarize(
  tab,
  { notifyOnFinish, selectionText, expected, localOnly = false } = {},
) {
  const initialSettings = await getSettings();
  if (localOnly && isRemoteProvider(initialSettings.provider))
    throw new UserFacingError(
      "Start selection capture again after changing providers.",
    );
  const remote = isRemoteProvider(initialSettings.provider)
    ? await createRemoteJobContext({ purpose: "background", expected })
    : null;
  const settings = remote?.settings || initialSettings;
  const providerType = getProviderType(settings);
  const model = getModelForSettings(settings);
  let handedOff = false;
  let preparedRemote;
  let remoteStreamId;
  let remoteFinalize;
  try {
    // Selected text arrives whole from the capture script and the context menu,
    // then fans out to view state, the finalize payload, and the prompt, so cap
    // it before any of them (#471).
    const selection = truncateWithNote(
      normalizeSelectedText(selectionText),
      MAX_PASTED_CHARS,
      "selected",
    ).text;
    if (selection && !isSummarizableSelection(selection)) {
      throw new UserFacingError(
        `Select at least ${MIN_SELECTION_LENGTH} characters to summarize.`,
      );
    }
    const isSelection = selection.length > 0;

    let pageData;
    if (isSelection) {
      pageData = buildSelectionPageData(tab, selection);
    } else {
      // Direct media tabs carry no page text; the panel transcribes them
      // after a click-time host grant, which background entry points cannot
      // reproduce (no user gesture, no AudioContext in the worker).
      if (isDirectMediaUrl(tab.url)) {
        throw new UserFacingError(MEDIA_TAB_PANEL_GUIDANCE_MSG);
      }
      // Reuse already-extracted content when available, so a re-summarize in
      // another format only re-runs the model (#177).
      const cached = remote
        ? await awaitRemoteStep(getCachedContent(tab.url), remote.signal)
        : await getCachedContent(tab.url);
      if (cached && CACHEABLE_PAGE_TYPES.has(cached.type)) {
        pageData = cached;
      } else {
        pageData = remote
          ? await awaitRemoteStep(extractFromActiveTab(tab), remote.signal)
          : await extractFromActiveTab(tab);
      }
      if (!pageData) {
        throw new UserFacingError(COULD_NOT_READ_THIS_PAGE_ERROR_MSG);
      }
      if (pageData.requiresDownloadAndTranscribe) {
        throw new UserFacingError(MEDIA_TAB_PANEL_GUIDANCE_MSG);
      }
      if (!pageData.isPdf && !pageData.content) {
        throw new UserFacingError(NOTHING_TO_SUMMARIZE_ERROR_MSG);
      }
    }

    if (remote) {
      const content =
        pageData.isPdf && !pageData.content
          ? await awaitRemoteStep(extractPdfTextOrThrow(tab), remote.signal)
          : pageData.content;
      await remote.assertActive();
      const streamId = nextStreamId("remote");
      const payload = {
        action: "summarize",
        title: pageData.title,
        url: tab.url,
        content,
        mode: settings.responseFormat,
        model,
        type: pageData.type,
        isSelection,
        ...(!isSelection &&
        typeof pageData.domSnapshot === "string" &&
        pageData.domSnapshot
          ? { domSnapshot: pageData.domSnapshot }
          : {}),
        finalize: {
          jobId: `summary-${crypto.randomUUID()}`,
          tabId: tab.id,
          windowId: tab.windowId,
          notifyOnFinish: !!notifyOnFinish,
          isSelection,
          selectionText: isSelection ? selection : "",
          pageType: pageData.type,
        },
      };
      payload.finalize = await buildTrustedFinalize(payload, settings);
      await remote.assertActive();
      remoteStreamId = streamId;
      remoteFinalize = payload.finalize;
      preparedRemote = prepareRemoteStream(streamId, payload, remote);
      await saveViewState(
        tab.id,
        {
          view: "summaryView",
          subview: "summarizing",
          url: tab.url,
          streamId,
          jobId: payload.finalize.jobId,
          summaryText: "",
          promptsCacheKey: payload.finalize.promptsCacheKey,
          pageType: payload.finalize.pageType,
          providerType,
          model,
          isSelection,
          selectionText: isSelection ? selection : "",
          focusKeyword: "",
          summaryLanguage: settings.summaryLanguage,
          translationEngine: settings.translationEngine,
        },
        { assertAuthorized: remote.assertActive },
      );
      await remote.assertActive();
      registerStreamJob(streamId, {
        finalize: payload.finalize,
        model,
        title: payload.title,
        url: payload.url,
      });
      handedOff = true;
      void startRemoteStream(streamId, payload, remote, preparedRemote);
      return;
    }
    const persist = isSelection ? false : await shouldPersist(tab.url);
    // The summary key keeps its selection fragment. The prompts key uses the
    // plain URL, matching the UI and the suggest-questions handler; page type
    // plus the selected-text hash isolate selections (#497).
    const cacheUrl = isSelection ? `${tab.url}#apogee-selection` : tab.url;
    const pageType = isSelection ? "selection" : pageData.type || "";

    if (!isSelection && CACHEABLE_PAGE_TYPES.has(pageData.type) && persist) {
      // Caching the page is a convenience, not a precondition for the summary:
      // a full storage quota must not cost the user their summary (#495).
      try {
        await persistContent(tab.url, pageData);
      } catch (err) {
        console.warn("Content cache write failed, continuing without it:", err);
      }
    }

    // The audit log lives in on-disk storage alongside the cache, so it
    // follows the same persistence decision: sensitive pages and "Don't save"
    // sessions (persist === false) leave no title+URL trace behind.
    if (persist) {
      recordPageAccessEvent({
        title: pageData.title,
        url: pageData.url,
        contentLength: (pageData.content || "").length,
        type: pageData.type,
      }).catch(() => {});
    }

    let content = pageData.content;
    if (pageData.isPdf && !content) {
      content = await extractPdfTextOrThrow(tab);
    }

    const jobId = `summary-${crypto.randomUUID()}`;
    const finalize = {
      cacheKey: await getSummaryCacheKeyForSettings(cacheUrl, settings, model),
      promptsCacheKey: await getPromptsCacheKeyForSettings(
        tab.url,
        settings,
        model,
        "",
        {
          providerType,
          pageType,
          selectionText: isSelection ? selection : "",
        },
      ),
      pageType,
      persist,
      persistUrl: tab.url,
      isSelection,
      providerType,
      host: settings.ollamaHost,
      notifyOnFinish,
      language: settings.summaryLanguage,
      translationEngine: settings.translationEngine,
      sensitive: await isPrivateUrl(tab.url, settings),
      tabId: tab.id,
      jobId,
      windowId: tab.windowId,
      customInstructions: settings.customInstructions || "",
      ...(isSelection ? { selectionText: selection } : {}),
    };

    const common = {
      action: "summarize",
      title: pageData.title,
      url: pageData.url,
      content,
      mode: settings.responseFormat,
      type: pageData.type,
      model,
      language: settings.summaryLanguage,
      translationEngine: settings.translationEngine,
      customInstructions: settings.customInstructions,
      isSelection,
      ...(!isSelection &&
      typeof pageData.domSnapshot === "string" &&
      pageData.domSnapshot
        ? { domSnapshot: pageData.domSnapshot }
        : {}),
      finalize,
    };

    const reusedText = await findReusedText(common, providerType, settings);
    let streamId;
    if (reusedText) {
      streamId = nextStreamId("cached");
    } else if (providerType === PROVIDERS.LOCAL) {
      streamId = nextStreamId("ollama");
    } else if (providerType === PROVIDERS.LLAMACPP) {
      streamId = nextStreamId("llamacpp");
    } else if (providerType === PROVIDERS.TRANSFORMERS) {
      streamId = nextStreamId("transformers");
    } else {
      await ensureOffscreenDocument();
      streamId = nextStreamId("webllm");
    }

    registerStreamJob(streamId, {
      finalize,
      model,
      title: pageData.title,
      url: pageData.url,
    });

    await saveViewState(tab.id, {
      view: "summaryView",
      subview: "summarizing",
      url: tab.url,
      streamId,
      jobId,
      summaryText: "",
      timeSaved: null,
      promptsCacheKey: finalize.promptsCacheKey,
      pageType: finalize.pageType,
      // Background summaries have no focus input; clear any value left by a
      // popup job in this tab. Selection fields are explicit for the same
      // reason: the view-state write merges into the previous job's entry.
      focusKeyword: "",
      isSelection,
      selectionText: isSelection ? selection : "",
      summaryLanguage: settings.summaryLanguage,
      translationEngine: settings.translationEngine,
    });

    if (reusedText) {
      startReusedStream(streamId, common, reusedText);
    } else if (providerType === PROVIDERS.LOCAL) {
      startLocalHttpStream(streamId, { ...common, host: settings.ollamaHost });
    } else if (providerType === PROVIDERS.LLAMACPP) {
      startLocalHttpStream(
        streamId,
        {
          ...common,
          host: settings.llamaHost,
          apiKey: settings.llamaApiKey,
        },
        LLAMACPP_PROVIDER,
      );
    } else if (providerType === PROVIDERS.TRANSFORMERS) {
      startTransformersStream(streamId, common);
    } else {
      const resp = await sendToOffscreen({
        target: "offscreen",
        action: "summarize",
        streamId,
        payload: common,
      });
      if (resp?.error) throw new Error(resp.error);
    }
  } finally {
    if (remote && !handedOff) {
      remote.dispose();
      await discardPreparedRemoteStream(
        remoteStreamId,
        preparedRemote,
        remoteFinalize,
      );
    }
  }
}

// #414: extract-only — run the full extraction pipeline (including PDF text)
// without touching any model, stream, or finalize path.
export async function runExtractOnly(tab) {
  let targetTab = tab;
  if (!targetTab && typeof chrome !== "undefined" && chrome.tabs?.query) {
    const [active] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    targetTab = active;
  }
  if (!targetTab) {
    throw new UserFacingError(COULD_NOT_READ_THIS_PAGE_ERROR_MSG);
  }

  const selection = normalizeSelectedText();
  const isSelection = selection.length > 0;

  let pageData;
  if (isSelection) {
    pageData = buildSelectionPageData(targetTab, selection);
  } else {
    if (isDirectMediaUrl(targetTab.url)) {
      throw new UserFacingError(MEDIA_TAB_PANEL_GUIDANCE_MSG);
    }
    pageData = await extractFromActiveTab(targetTab);
    if (!pageData) {
      throw new UserFacingError(COULD_NOT_READ_THIS_PAGE_ERROR_MSG);
    }
    if (pageData.requiresDownloadAndTranscribe) {
      throw new UserFacingError(MEDIA_TAB_PANEL_GUIDANCE_MSG);
    }
    if (!pageData.isPdf && !pageData.content) {
      throw new UserFacingError(NOTHING_TO_SUMMARIZE_ERROR_MSG);
    }
  }

  let content = pageData.content;
  if (pageData.isPdf && !content) {
    content = await extractPdfTextOrThrow(targetTab);
  }

  const cleaned = cleanText(content || "");
  if (!cleaned) {
    throw new UserFacingError(NOTHING_TO_SUMMARIZE_ERROR_MSG);
  }

  return {
    content: cleaned,
    title: pageData.title,
    url: pageData.url,
    type: pageData.type,
    isPdf: pageData.isPdf,
  };
}

// Register the runtime session rule that strips Origin from this extension's own non-tab loopback requests; loopback clients await the same helper before fetching, so this is only a fast track. Never rejects.
ensureLoopbackCorsRule().catch(() => {});

if (typeof chrome !== "undefined" && chrome.commands?.onCommand?.addListener) {
  chrome.commands.onCommand.addListener(async (command) => {
    if (command !== "summarize-page") return;
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab) return;
    runBackgroundSummarize(tab, { notifyOnFinish: true }).catch((err) =>
      notifyJobFailed(err),
    );
  });
}

if (typeof chrome !== "undefined" && chrome.tabs?.onRemoved?.addListener) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    removeViewState(tabId).catch(() => {});
    // Opportunistically purge legacy URL-keyed view states that predate the
    // numeric-tab-id guard; they are never removed by removeViewState alone.
    cleanupOrphanedViewStates().catch(() => {});
  });
}

// Tell open side panels to re-render for the newly active tab. The panel
// document re-queries its own window's active tab on receipt, so the
// broadcast is safe across windows.
function notifySidePanelsOfTabSwitch() {
  for (const port of sidePanelPorts.values()) {
    safePost(port, { type: "side-panel-active-tab-changed" });
  }
}

if (typeof chrome !== "undefined" && chrome.tabs?.onActivated?.addListener) {
  chrome.tabs.onActivated.addListener(() => {
    notifySidePanelsOfTabSwitch();
  });
}

// One-time purge of legacy URL-keyed view states on install/startup.
if (typeof chrome !== "undefined" && chrome.runtime?.onStartup?.addListener) {
  chrome.runtime.onStartup.addListener(() => {
    cleanupOrphanedViewStates().catch(() => {});
  });
}
if (typeof chrome !== "undefined" && chrome.runtime?.onInstalled?.addListener) {
  chrome.runtime.onInstalled.addListener(() => {
    cleanupOrphanedViewStates().catch(() => {});
  });
}

const SPONSORBLOCK_CATEGORIES = ["sponsor", "selfpromo", "interaction"];

// Distinguishable outcomes for skip-segment / subtitle lookups (#306):
// callers previously saw [] for denied permission, network failure, and
// genuinely-empty alike. Each lookup below reports which one happened via
// its status field so denied/off, network errors, and empty stay distinct.
// Shared fetch/HTTP/JSON core for the lookup trio below: same timeout
// fetch, same non-ok check, same JSON parse, only the label differs.
// Returns { data } on success or { status: NETWORK } with a telemetry-safe
// log (label + HTTP code / error name, never video ids or page content).
async function fetchJsonWithStatus(url, options, label) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    console.warn(`${label} failed: network error.`, err?.name || "");
    return { status: SKIP_LOOKUP_STATUS.NETWORK };
  }
  if (!res.ok) {
    console.warn(`${label} failed: HTTP ${res.status}.`);
    return { status: SKIP_LOOKUP_STATUS.NETWORK };
  }
  try {
    return { data: await res.json() };
  } catch {
    console.warn(`${label} failed: invalid JSON response.`);
    return { status: SKIP_LOOKUP_STATUS.NETWORK };
  }
}

export async function fetchSponsorBlockSegmentsWithStatus(videoId) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId || "")) {
    return { segments: [], status: SKIP_LOOKUP_STATUS.INVALID };
  }

  // "Stay fully local" means no SponsorBlock lookup at all; the uploader falls back to its local phrase heuristic.
  const { useSponsorBlock } = await getSettings();
  if (useSponsorBlock === false || useSponsorBlock === "off") {
    console.info("SponsorBlock lookup skipped: Stay-fully-local is on.");
    return { segments: [], status: SKIP_LOOKUP_STATUS.OFF };
  }

  const hasPerm = await hasHostPermissions([
    "*://*.youtube.com/*",
    "https://sponsor.ajay.app/*",
  ]);
  if (!hasPerm) {
    console.warn("SponsorBlock lookup skipped: host permission denied.");
    return { segments: [], status: SKIP_LOOKUP_STATUS.DENIED };
  }

  const bytes = new TextEncoder().encode(videoId);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hashHex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const prefix = hashHex.slice(0, 4);

  const categories = encodeURIComponent(
    JSON.stringify(SPONSORBLOCK_CATEGORIES),
  );
  const url = `https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${categories}`;

  const { data, status } = await fetchJsonWithStatus(
    url,
    { signal: AbortSignal.timeout(SPONSORBLOCK_FETCH_TIMEOUT_MS) },
    "SponsorBlock lookup",
  );
  if (status) return { segments: [], status };

  const entry = Array.isArray(data)
    ? data.find((d) => d.videoID === videoId || d.hash === hashHex)
    : null;
  if (!entry || !Array.isArray(entry.segments)) {
    return { segments: [], status: SKIP_LOOKUP_STATUS.EMPTY };
  }

  const segments = entry.segments
    .filter(
      (s) =>
        SPONSORBLOCK_CATEGORIES.includes(s.category) &&
        Array.isArray(s.segment) &&
        s.segment.length === 2,
    )
    .map((s) => [s.segment[0], s.segment[1]]);
  if (segments.length === 0) {
    return { segments, status: SKIP_LOOKUP_STATUS.EMPTY };
  }
  return { segments, status: SKIP_LOOKUP_STATUS.OK };
}

export async function fetchBilibiliSubtitlesWithStatus({
  aid,
  bvid,
  cid,
  preferredLang,
}) {
  if (!cid || (!aid && !bvid))
    return { segments: [], status: SKIP_LOOKUP_STATUS.INVALID };
  const cidStr = String(cid);
  if (!/^\d+$/.test(cidStr))
    return { segments: [], status: SKIP_LOOKUP_STATUS.INVALID };
  const params = new URLSearchParams({ cid: cidStr });
  if (bvid && /^BV[0-9A-Za-z]{10}$/.test(bvid)) params.set("bvid", bvid);
  else if (aid && /^\d+$/.test(String(aid))) params.set("aid", String(aid));
  const hasPerm = await hasHostPermissions([
    "*://*.bilibili.com/*",
    "*://*.hdslb.com/*",
  ]);
  if (!hasPerm) {
    console.warn("Bilibili subtitles skipped: host permission denied.");
    return { segments: [], status: SKIP_LOOKUP_STATUS.DENIED };
  }

  // Omit session cookies from the Bilibili metadata request so only public video IDs are sent.
  const { data: listData, status: listStatus } = await fetchJsonWithStatus(
    `https://api.bilibili.com/x/player/v2?${params.toString()}`,
    {
      credentials: "omit",
      signal: AbortSignal.timeout(BILIBILI_FETCH_TIMEOUT_MS),
    },
    "Bilibili subtitles",
  );
  if (listStatus) return { segments: [], status: listStatus };

  const normalizeTrackUrl = (raw) => {
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const url = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
    const host = tryParseUrl(url)?.hostname.toLowerCase();
    if (!host || (host !== "hdslb.com" && !host.endsWith(".hdslb.com"))) {
      return null;
    }
    return url;
  };

  const subtitleMeta = listData?.data?.subtitle;
  const rawSubtitles = [
    ...(Array.isArray(subtitleMeta?.subtitles) ? subtitleMeta.subtitles : []),
    ...(Array.isArray(subtitleMeta?.ai_subtitles)
      ? subtitleMeta.ai_subtitles
      : []),
  ];
  const subtitles = rawSubtitles
    .map((s) => {
      const subtitleUrl = normalizeTrackUrl(s?.subtitle_url);
      return subtitleUrl ? { ...s, subtitle_url: subtitleUrl } : null;
    })
    .filter(Boolean);
  if (subtitles.length === 0)
    return { segments: [], status: SKIP_LOOKUP_STATUS.EMPTY };

  const isAiTrack = (s) =>
    (s.lan || "").toLowerCase().startsWith("ai-") ||
    s.type === 1 ||
    Number(s.ai_type) > 0;
  const langMatches = (s, prefix) =>
    Boolean(prefix) &&
    (s.lan || "").toLowerCase().replace(/^ai-/, "").startsWith(prefix);

  const langPrefix = (preferredLang || "").split("-")[0].toLowerCase();
  const chosen =
    subtitles.find((s) => !isAiTrack(s) && langMatches(s, langPrefix)) ||
    subtitles.find((s) => langMatches(s, langPrefix)) ||
    subtitles.find((s) => !isAiTrack(s)) ||
    subtitles.find((s) => langMatches(s, "zh")) ||
    subtitles[0];

  const subUrl = chosen?.subtitle_url;
  if (!subUrl) return { segments: [], status: SKIP_LOOKUP_STATUS.EMPTY };

  // Subtitle track content on the hdslb.com CDN does not require session authentication, so credentials are explicitly omitted to restrict cookie scope.
  const { data: subData, status: subStatus } = await fetchJsonWithStatus(
    subUrl,
    {
      credentials: "omit",
      signal: AbortSignal.timeout(BILIBILI_FETCH_TIMEOUT_MS),
    },
    "Bilibili subtitle track",
  );
  if (subStatus) return { segments: [], status: subStatus };

  const body = subData?.body;
  if (!Array.isArray(body))
    return { segments: [], status: SKIP_LOOKUP_STATUS.EMPTY };
  // Bounded accumulation: stop at the segment cap and past the char budget
  // so a malformed track cannot bloat service-worker memory. Segments past
  // the budget are dropped, never partially kept, to keep start/text pairs
  // intact.
  const segments = [];
  let totalChars = 0;
  for (const seg of body) {
    if (segments.length >= MAX_BILIBILI_SUBTITLE_SEGMENTS) break;
    const text = String(seg?.content || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    if (totalChars + text.length > MAX_BILIBILI_SUBTITLE_CHARS) break;
    segments.push({ start: Number(seg?.from) || 0, text });
    totalChars += text.length;
  }
  if (segments.length === 0) {
    return { segments, status: SKIP_LOOKUP_STATUS.EMPTY };
  }
  return { segments, status: SKIP_LOOKUP_STATUS.OK };
}

const FEED_FETCH_TIMEOUT_MS = 15000;

// Text loader for feed resolution. Every fetch (feed XML and transcript
// files) requires a host grant for that URL's own host; a denied or failed
// load returns "" so resolution falls through to show notes. Credentials
// stay out of feed and CDN requests.
function createFeedTextLoader() {
  return async (url) => {
    const parsed = tryParseUrl(url);
    if (
      !parsed ||
      (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    ) {
      return "";
    }
    const origins = siteOriginsForUrl(url);
    if (origins.length > 0 && !(await hasHostPermissions(origins))) {
      return "";
    }
    try {
      const res = await fetch(url, {
        credentials: "omit",
        signal: AbortSignal.timeout(FEED_FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return "";
      const text = await res.text();
      return text.length > MAX_FEED_BYTES
        ? text.slice(0, MAX_FEED_BYTES)
        : text;
    } catch {
      return "";
    }
  };
}

async function resolveFeedTranscriptRequest(payload) {
  const feedUrl = typeof payload?.feedUrl === "string" ? payload.feedUrl : "";
  if (!feedUrl) return { status: "invalid" };
  const result = await resolveFeedRequest(
    {
      feedUrl,
      episodeTitle:
        typeof payload?.episodeTitle === "string"
          ? payload.episodeTitle.slice(0, 500)
          : "",
      episodeUrl:
        typeof payload?.episodeUrl === "string" ? payload.episodeUrl : "",
    },
    { loadText: createFeedTextLoader() },
  );
  if (!result) return { status: "unavailable" };
  return { status: "ok", result };
}

if (typeof chrome.notifications !== "undefined") {
  chrome.notifications.onClicked.addListener(async (notificationId) => {
    const target = notificationTargets.get(notificationId);
    notificationTargets.delete(notificationId);
    chrome.notifications.clear(notificationId);
    if (!target) return;

    if (target.helpUrl) {
      await chrome.tabs.create({ url: target.helpUrl });
      return;
    }

    try {
      if (target.windowId != null) {
        await chrome.windows.update(target.windowId, { focused: true });
      }
      if (target.tabId != null) {
        await chrome.tabs.update(target.tabId, { active: true });
      }
    } catch {
      // intent: best-effort, ignore notification-click races
    }

    if (typeof chrome.action?.openPopup === "function") {
      try {
        await chrome.action.openPopup();
      } catch {
        // intent: best-effort, ignore notification-click races
      }
    }
  });

  if (typeof chrome.notifications.onClosed !== "undefined") {
    chrome.notifications.onClosed.addListener((notificationId) => {
      notificationTargets.delete(notificationId);
    });
  }
}

const OFFSCREEN_IDLE_ALARM = "offscreen-idle-close";
const OFFSCREEN_IDLE_MINUTES = 5;
// A run claims the document in ensureOffscreenDocument(), then may do some
// async setup before its first message reaches the document. Keep the idle
// close away for that window even if an alarm event was already queued.
// Offscreen calls that outlive it are tracked by sendToOffscreen().
const OFFSCREEN_START_GRACE_MS = 30 * 1000;

function cancelOffscreenIdleClose() {
  chrome.alarms.clear(OFFSCREEN_IDLE_ALARM);
}

function scheduleOffscreenIdleClose() {
  chrome.alarms.create(OFFSCREEN_IDLE_ALARM, {
    delayInMinutes: OFFSCREEN_IDLE_MINUTES,
  });
}

// Exported for tests: the idle alarm listener is the only production caller.
export async function closeOffscreenIfIdle() {
  // Both cheap guards come first so a queued alarm costs no round trips.
  if (offscreenClosePromise) {
    // A close is already running. Reschedule instead of racing it: if
    // closeDocument() failed the document may still be alive, and a run that
    // starts now arms its own close when it (re)creates the document.
    scheduleOffscreenIdleClose();
    return;
  }
  if (isPopupConnected()) {
    // The popup's connect handler clears this alarm; a queued one can still
    // arrive. Keep the safety net, but skip the document lookups.
    scheduleOffscreenIdleClose();
    return;
  }

  const versionAtStart = offscreenLifecycleVersion;
  const isBusy = () =>
    hasBackgroundJobsInflight() ||
    hasOffscreenWorkInflight() ||
    ensureOffscreenPromise !== null ||
    offscreenLifecycleVersion !== versionAtStart ||
    Date.now() - offscreenLastStartAt < OFFSCREEN_START_GRACE_MS;

  let streamsActive = isBusy();
  if (!streamsActive && (await offscreenDocumentExists())) {
    try {
      const resp = await sendToOffscreen({
        target: "offscreen",
        action: "has-active-streams",
      });
      streamsActive = !!resp?.active;
    } catch (err) {
      // A silent document may still be loading a model. Assume it is busy
      // and reschedule rather than close the document under a running job.
      if (err?.code === OFFSCREEN_UNRESPONSIVE_ERROR_CODE) {
        streamsActive = true;
      }
      // Otherwise it is already closed/unavailable: fall through to close.
    }
  }
  // A run or a popup can arrive at any await above, so re-check the live
  // guards here before closing. `streamsActive` is a snapshot from before the
  // awaits; one that went stale only defers the close.
  if (streamsActive || isPopupConnected() || isBusy()) {
    scheduleOffscreenIdleClose();
    return;
  }

  // Set the closing promise before the await so a start that lands now waits
  // for the close and then creates a fresh document.
  const closePromise = (async () => {
    try {
      if (typeof chrome !== "undefined" && chrome.offscreen) {
        await chrome.offscreen.closeDocument();
      }
    } catch {
      // intent: best-effort, ignore if already closed/unavailable
    } finally {
      offscreenReady = false;
    }
  })();
  offscreenClosePromise = closePromise;
  try {
    await closePromise;
  } finally {
    if (offscreenClosePromise === closePromise) offscreenClosePromise = null;
  }
}

if (typeof chrome !== "undefined" && chrome.alarms?.onAlarm?.addListener) {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === OFFSCREEN_IDLE_ALARM) {
      // getContexts can reject, so keep the alarm path free of unhandled
      // rejections; the next alarm retries.
      closeOffscreenIfIdle().catch((err) =>
        console.error("Idle close failed:", err),
      );
      return;
    }
    if (alarm.name.startsWith(STREAM_CLEANUP_PREFIX)) {
      const streamId = alarm.name.slice(STREAM_CLEANUP_PREFIX.length);
      handleStreamCleanupAlarm(streamId);
    }
  });
}

const activeSidePanelTabs = new Set();
// Retained port handles so the worker can push tab-switch signals to open
// side panels (the panel document itself does not reliably observe
// tabs.onActivated, so it cannot refresh on its own).
const sidePanelPorts = new Map();

if (typeof chrome !== "undefined" && chrome.runtime?.onConnect?.addListener) {
  chrome.runtime.onConnect.addListener((port) => {
    // Ports are same-extension by construction, but validate the sender like
    // the onMessage handlers do; unknown-name ports are disconnected below.
    if (port.sender?.id !== chrome.runtime.id) {
      safeDisconnect(port);
      return;
    }
    // All port families here (popup-lifecycle, side-panel-tab-*, popup-stream-*)
    // are opened by extension pages, never by tab-hosted contexts — the tab id
    // for side-panel ports travels in the port name instead.
    const extensionPage =
      typeof port.sender?.url === "string" &&
      port.sender.url.split(/[?#]/, 1)[0] ===
        chrome.runtime.getURL("ui/app.html");
    if (port.sender?.tab && !extensionPage) {
      safeDisconnect(port);
      return;
    }
    if (port.name && port.name.startsWith("side-panel-tab-")) {
      const tabId = parseInt(port.name.replace("side-panel-tab-", ""), 10);
      if (!isNaN(tabId)) {
        activeSidePanelTabs.add(tabId);
        sidePanelPorts.set(tabId, port);
        port.onDisconnect.addListener(() => {
          activeSidePanelTabs.delete(tabId);
          if (sidePanelPorts.get(tabId) === port) {
            sidePanelPorts.delete(tabId);
          }
        });
      }
      return;
    }

    if (port.name === "popup-lifecycle") {
      popupConnections += 1;
      cancelOffscreenIdleClose();
      port.onDisconnect.addListener(() => {
        popupConnections -= 1;
        // Another popup may still be open; only the last one to leave arms
        // the idle close.
        if (!isPopupConnected()) scheduleOffscreenIdleClose();
      });
      return;
    }

    if (port.name === "cloud-transcription") {
      if (!extensionPage) {
        safeDisconnect(port);
        return;
      }

      attachTranscriptionPort(port);
      return;
    }

    if (disconnectIfUnknownPort(port)) return;
    const popupPort = port;

    const streamId = popupPort.name.replace("popup-stream-", "");

    if (isOffscreenStream(streamId)) {
      relayToOffscreenStream(popupPort, streamId);
      return;
    }

    const stream = activeStreams.get(streamId);

    if (!stream) {
      safePost(popupPort, {
        type: "error",
        error: EXPIRED_STREAM_ERROR,
        userFacing: true,
      });
      safeDisconnect(popupPort);
      return;
    }

    stream.subscribers.add(popupPort);
    replayStreamToPort(stream, popupPort, {
      userFacing: stream.errorUserFacing,
    });

    popupPort.onDisconnect.addListener(() => {
      stream.subscribers.delete(popupPort);
    });
  });
}

// The worker can stop between arming a selection capture and the user's
// selection. Keep the single-use grant in session storage so it survives that
// restart for the rest of the browser session without touching disk. The map
// is only a fallback for browsers without storage.session.
const SELECTION_GRANT_PREFIX = "remoteSelectionGrant:";
const memorySelectionGrants = new Map();
const selectionGrantKey = (tabId) => `${SELECTION_GRANT_PREFIX}${tabId}`;

async function writeRemoteSelectionGrant(tabId, grant) {
  if (chrome.storage?.session) {
    await chrome.storage.session.set({ [selectionGrantKey(tabId)]: grant });
    return;
  }
  if (memorySelectionGrants.size >= 32)
    memorySelectionGrants.delete(memorySelectionGrants.keys().next().value);
  memorySelectionGrants.set(tabId, grant);
}

async function takeRemoteSelectionGrant(tabId) {
  if (chrome.storage?.session) {
    const key = selectionGrantKey(tabId);
    const stored = await chrome.storage.session.get(key);
    if (stored[key] === undefined) return null;
    await chrome.storage.session.remove(key);
    return stored[key];
  }
  const grant = memorySelectionGrants.get(tabId);
  memorySelectionGrants.delete(tabId);
  return grant ?? null;
}

async function clearRemoteSelectionGrant(tabId) {
  if (chrome.storage?.session) {
    await chrome.storage.session.remove(selectionGrantKey(tabId));
    return;
  }
  memorySelectionGrants.delete(tabId);
}

chrome.tabs?.onUpdated?.addListener((tabId, change) => {
  if (change.status === "loading" || change.url)
    void clearRemoteSelectionGrant(tabId);
});
chrome.tabs?.onRemoved?.addListener(
  (tabId) => void clearRemoteSelectionGrant(tabId),
);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target !== "service-worker") return false;

  if (sender?.id !== chrome.runtime.id) return false;

  const remoteSetupAction = new Set([
    "transcription-settings-get",
    "transcription-settings-save",
    "remote-settings-get",
    "remote-settings-save",
    "remote-models-refresh",
  ]).has(message.action);
  // Extension tabs have sender.tab too. Authenticate Apogee's own UI document
  // by its extension URL rather than confusing it with a webpage content script.
  const extensionPage =
    typeof sender.url === "string" &&
    sender.url.split(/[?#]/, 1)[0] === chrome.runtime.getURL("ui/app.html");
  if (
    (remoteSetupAction ||
      [
        "remote-stream",
        "arm-remote-selection",
        "remote-suggest-questions",
      ].includes(message.action)) &&
    !extensionPage
  )
    return false;

  const ALLOWED_CONTENT_SCRIPT_ACTIONS = new Set([
    "sponsorblock-segments",
    "bilibili-subtitles",
    "summarize-selection",
    "feed-resolve",
  ]);
  if (
    sender.tab &&
    !extensionPage &&
    (!message.action || !ALLOWED_CONTENT_SCRIPT_ACTIONS.has(message.action))
  ) {
    return false;
  }

  if (message.type === "offscreen-ready") {
    _offscreenScriptReadyResolve();
    return false;
  }

  if (message.type === "check-side-panel-open") {
    sendResponse({ isOpen: activeSidePanelTabs.has(message.tabId) });
    return true;
  }

  if (message.type === "check-host-permissions") {
    hasHostPermissions(message.origins || []).then((hasPermissions) => {
      sendResponse({ hasPermissions });
    });
    return true;
  }

  if (message.type === "model-progress") {
    chrome.runtime
      .sendMessage({
        type: "model-progress",
        progress: message.progress,
        modelId: message.modelId,
      })
      .catch(() => {});
    return false;
  }

  if (message.action === "summarize-selection" && sender.tab) {
    (async () => {
      const settings = await getSettings();
      let expected;
      if (isRemoteProvider(settings.provider)) {
        const grant = await takeRemoteSelectionGrant(sender.tab.id);
        if (
          !grant ||
          grant.token !== message.payload?.grant ||
          grant.expires < Date.now() ||
          grant.url !== sender.tab.url
        )
          throw new UserFacingError(
            "Start selection capture from the Apogee panel before selecting text.",
          );
        const context = await createRemoteJobContext({
          purpose: "background",
          expected: grant.expected,
        });
        context.dispose();
        expected = grant.expected;
      }
      return runBackgroundSummarize(sender.tab, {
        notifyOnFinish: true,
        selectionText: message.payload?.selectionText,
        expected,
        localOnly: !expected,
      });
    })()
      .then(() =>
        chrome.runtime
          .sendMessage({ type: "selection-summary-started" })
          .catch(() => {}),
      )
      .catch((err) => notifyJobFailed(err));
    return false;
  }

  if (message.type === "offscreen-log") {
    const timestamp = new Date().toLocaleTimeString();
    const level = String(message.level || "log").toUpperCase();
    const sanitized = sanitizeLogMessage(message.message);
    const line = `[${timestamp}] [${level}] ${sanitized}`;
    offscreenLogs.push(line);
    if (offscreenLogs.length > 50) {
      offscreenLogs.shift();
    }
    chrome.runtime
      .sendMessage({
        type: "live-offscreen-log",
        log: line,
      })
      .catch(() => {});
    return false;
  }

  if (message.type === "stream-finished") {
    if (String(message.streamId || "").startsWith("remote-")) return false;
    // Safety net for the relay tracking above: a finished job is never work
    // in flight, even if its relay ports vanished without firing their
    // disconnect handlers.
    clearOffscreenRelayRefs(message.streamId);
    if (message.error) return false;
    // One job, one finish: a duplicate late message must not rebuild the
    // payload from current settings and save the same summary again (#628).
    if (!claimStreamFinish(message.streamId)) return false;
    let releaseFinalize = null;
    (async () => {
      const streamId = message.streamId;
      const fallbackTitle = message.title;
      const fallbackUrl = message.url;
      const fallbackText = message.text;
      try {
        // Check the live job before the retained one: a retried stream with
        // the same id would otherwise inherit the expired run's keys.
        const registeredJob = streamId
          ? (registeredStreamJobs.get(streamId) ??
            takeExpiredStreamJob(streamId))
          : null;
        // No save work means no keep-alive: a bare finish has nothing to
        // write. Otherwise, the relay refs are gone but the save has not run
        // yet, so hold the keep-alive through the trusted rebuild and write.
        if (registeredJob?.finalize || message.finalize) {
          releaseFinalize = trackFinalizeJob(streamId);
        }
        if (
          isRemoteProvider(registeredJob?.finalize?.providerType) ||
          (!registeredJob && isRemoteProvider((await getSettings()).provider))
        )
          return;
        if (streamId) {
          registeredStreamJobs.delete(streamId);
        }

        const trustedFinalize =
          registeredJob?.finalize ||
          (message.finalize
            ? await buildTrustedFinalize({
                url: message.url,
                title: message.title,
                model: message.model,
                finalize: message.finalize,
              })
            : null);
        const model = registeredJob?.model || message.model;
        const title = registeredJob?.title || message.title;
        const url = registeredJob?.url || message.url;

        await finalizeSummaryJob(
          {
            finalize: trustedFinalize,
            model,
            title,
            url,
            text: message.text,
            streamId,
          },
          { ensureOffscreenDocument },
        );
      } catch (err) {
        // buildTrustedFinalize can throw (e.g. storage read failure) before
        // finalizeSummaryJob ever runs; preserve the text here so the same
        // quota failure does not silently drop the finished summary.
        try {
          preservePendingFinalize({
            finalize: message.finalize || null,
            model: message.model,
            title: fallbackTitle,
            url: fallbackUrl,
            text: fallbackText,
          });
        } catch {
          // intent: best-effort, ignore if already closed/unavailable
        }
        notifyFinalizeFailure({
          finalize: message.finalize || null,
          title: fallbackTitle,
          error: err,
          streamId,
        });
      }
    })()
      .catch((err) => console.error("stream-finished handler failed:", err))
      .finally(() => releaseFinalize?.());
    return false;
  }

  const handler = async () => {
    try {
      switch (message.action) {
        case "transcription-settings-get": {
          sendResponse(await getTranscriptionSettings());
          break;
        }
        case "transcription-settings-save": {
          sendResponse(await saveTranscriptionSettings(message.payload));
          break;
        }
        case "remote-settings-get": {
          sendResponse(await getRemoteSettings());
          break;
        }
        case "remote-settings-save": {
          if (
            (message.payload?.generationConsent === true ||
              message.payload?.backgroundConsent === true ||
              message.payload?.suggestionsConsent === true) &&
            !(await hasRemoteGenerationPermissions())
          )
            throw new UserFacingError(
              "Allow Firefox content transmission permissions before enabling remote generation.",
            );
          sendResponse(await saveRemoteSettings(message.payload));
          break;
        }
        case "arm-remote-selection": {
          const settings = await getSettings();
          if (!isRemoteProvider(settings.provider)) {
            sendResponse({ grant: null });
            break;
          }
          const context = await createRemoteJobContext({
            purpose: "background",
          });
          try {
            const tab = await chrome.tabs.get(message.payload?.tabId);
            await context.assertActive();
            const token = crypto.randomUUID();
            await writeRemoteSelectionGrant(tab.id, {
              token,
              url: tab.url,
              expires: Date.now() + 60000,
              expected: {
                provider: context.provider,
                model: context.model,
                revision: context.revision,
              },
            });
            sendResponse({ grant: token });
          } finally {
            context.dispose();
          }
          break;
        }
        case "remote-suggest-questions": {
          const raw = message.payload;
          if (
            !raw ||
            Object.keys(raw).some(
              (key) =>
                ![
                  "summary",
                  "title",
                  "url",
                  "pageType",
                  "selectionText",
                  "focusKeyword",
                  "tabId",
                ].includes(key),
            )
          )
            throw new UserFacingError("Invalid suggestion request.");
          const clean = validateRemoteGenerationPayload({
            action: "summarize",
            content: raw.summary,
            title: raw.title,
            url: raw.url,
            type: raw.pageType,
            focusKeyword: raw.focusKeyword,
            finalize: {
              pageType: raw.pageType,
              isSelection: raw.pageType === "selection",
              selectionText: raw.selectionText,
            },
          });
          const context = await createRemoteJobContext({
            purpose: "suggestions",
          });
          try {
            let finalize;
            if (raw.pageType === "multi-tab") {
              const state = await loadViewState(raw.tabId);
              if (
                !state ||
                state.pageType !== "multi-tab" ||
                state.summaryText !== raw.summary ||
                state.providerType !== context.provider ||
                state.model !== context.model ||
                !state.promptsCacheKey ||
                !Array.isArray(state.sourceUrls) ||
                !state.sourceUrls.length
              )
                throw new UserFacingError(
                  "Restore this selected-tab summary before generating follow-up questions.",
                );
              finalize = {
                providerType: context.provider,
                model: context.model,
                promptsCacheKey: state.promptsCacheKey,
                sourceUrls: state.sourceUrls,
                persist: true,
                persistUrl: state.sourceUrls[0],
                language: state.summaryLanguage,
                translationEngine: state.translationEngine,
                customInstructions: context.settings.customInstructions || "",
              };
            } else
              finalize = await buildTrustedFinalize(clean, context.settings);
            await context.assertActive();
            void runSuggestQuestionsJob({
              ...finalize,
              title: clean.title,
              url: clean.url,
              summary: clean.content,
              execution: {
                provider: context.provider,
                model: context.model,
                revision: context.revision,
              },
            });
            sendResponse({
              started: true,
              promptsCacheKey: finalize.promptsCacheKey,
            });
          } finally {
            context.dispose();
          }
          break;
        }
        case "remote-stream": {
          const clean = validateRemoteGenerationPayload(message.payload);
          const context = await createRemoteJobContext();
          const streamId = nextStreamId("remote");
          let prepared;
          let finalize;
          try {
            finalize =
              clean.action === "summarize"
                ? await buildTrustedFinalize(clean, context.settings)
                : null;
            const payload = {
              ...clean,
              mode: context.settings.responseFormat,
              model: context.model,
              finalize,
            };
            await context.assertActive();
            prepared = prepareRemoteStream(streamId, payload, context);
            await recordPopupSummaryStream(payload, streamId, {
              assertAuthorized: context.assertActive,
            });
            await context.assertActive();
            startRemoteStream(streamId, payload, context, prepared).catch(
              (error) => console.error("Remote stream failed:", error),
            );
            sendResponse({
              streamId,
              execution: {
                providerType: context.provider,
                model: context.model,
                language: context.settings.summaryLanguage,
                translationEngine: context.settings.translationEngine,
                cacheKey: finalize?.cacheKey || null,
                promptsCacheKey: finalize?.promptsCacheKey || null,
              },
            });
          } catch (error) {
            context.dispose();
            await discardPreparedRemoteStream(streamId, prepared, finalize);
            throw error;
          }
          break;
        }
        case "remote-models-refresh": {
          // The provider is the sole accepted selector. Keys and URLs always
          // come from the trusted store and fixed preset definitions.
          if (
            !message.payload ||
            Object.keys(message.payload).some((key) => key !== "provider")
          )
            throw new Error("Invalid remote catalog request.");
          sendResponse(await refreshRemoteModels(message.payload.provider));
          break;
        }
        case "summarize":
        case "ask": {
          const settings = await getSettings();
          const trustedFinalize =
            message.action === "summarize"
              ? await buildTrustedFinalize(message.payload)
              : null;
          const payload = {
            ...message.payload,
            ...(trustedFinalize ? { finalize: trustedFinalize } : {}),
          };
          const reusedText = trustedFinalize
            ? await findReusedText(payload, PROVIDERS.WEBLLM, settings)
            : null;
          if (reusedText) {
            const streamId = nextStreamId("cached");
            await recordPopupSummaryStream(payload, streamId);
            startReusedStream(streamId, payload, reusedText);
            sendResponse({ streamId });
            break;
          }

          await ensureOffscreenDocument();
          const streamId = nextStreamId("webllm");
          await recordPopupSummaryStream(payload, streamId);

          const { customInstructions } = settings;
          const resp = await sendToOffscreen({
            target: "offscreen",
            action: message.action,
            streamId,
            payload: { ...payload, customInstructions },
          });
          if (resp?.error) throw new Error(resp.error);

          sendResponse({ streamId });
          break;
        }

        case "ollama-stream": {
          const settings = await getSettings();
          const { streamId, payload, reused } = await prepareStreamPayload(
            "ollama",
            PROVIDERS.LOCAL,
            settings,
            message.payload,
            {
              host: settings.ollamaHost,
            },
          );
          if (!reused) startLocalHttpStream(streamId, payload);
          sendResponse({ streamId });
          break;
        }

        case "llamacpp-stream": {
          const settings = await getSettings();
          const { streamId, payload, reused } = await prepareStreamPayload(
            "llamacpp",
            PROVIDERS.LLAMACPP,
            settings,
            message.payload,
            {
              host: settings.llamaHost,
              apiKey: settings.llamaApiKey,
            },
          );
          if (!reused)
            startLocalHttpStream(streamId, payload, LLAMACPP_PROVIDER);
          sendResponse({ streamId });
          break;
        }

        case "llamacpp-status": {
          const { llamaHost, llamaApiKey } = await getSettings();
          let validHost;
          try {
            validHost = validateLoopbackHost(
              llamaHost,
              LLAMACPP_PROVIDER.label,
            );
          } catch {
            sendResponse({
              connected: false,
              models: [],
              contextTokens: null,
            });
            break;
          }
          const response = await llamaCheckHealth(
            validHost,
            LLM_HEALTH_CHECK_TIMEOUT_MS,
            llamaApiKey,
          );
          sendResponse(response);
          break;
        }

        case "cancel-stream": {
          const { streamId } = message.payload;
          if (isOffscreenStream(streamId)) {
            forwardCancelToOffscreen(streamId);
          } else {
            const stream = activeStreams.get(streamId);
            if (stream && !stream.done) {
              stream.cancelled = true;
              stream.done = true;
              broadcastToStream(stream, { type: "cancelled" });
              scheduleStreamCleanup(streamId);
              try {
                stream.controller?.abort();
              } catch {
                // intent: best-effort, ignore if already closed/unavailable
              }
            }
          }
          sendResponse({ ok: true });
          break;
        }

        case "ollama-status": {
          let validHost;
          try {
            validHost = validateLoopbackHost(message.payload.host);
          } catch {
            sendResponse({ connected: false, models: [] });
            break;
          }
          const response = await checkHealth(validHost);
          sendResponse(response);
          break;
        }

        case "transformers-stream": {
          const settings = await getSettings();
          const { streamId, payload, reused } = await prepareStreamPayload(
            "transformers",
            PROVIDERS.TRANSFORMERS,
            settings,
            message.payload,
          );
          if (reused) {
            sendResponse({ streamId });
            break;
          }
          if (hasOffscreenAPI) {
            await ensureOffscreenDocument();
            const { action, ...jobPayload } = payload;
            const resp = await sendToOffscreen({
              target: "offscreen",
              action,
              streamId,
              payload: {
                ...jobPayload,
                provider: "transformers",
                customInstructions: settings.customInstructions,
              },
            });
            if (resp?.error) throw new Error(resp.error);
          } else {
            startTransformersStream(streamId, payload);
          }
          sendResponse({ streamId });
          break;
        }

        case "transformers-status": {
          if (hasOffscreenAPI) {
            await ensureOffscreenDocument();
            const response = await sendToOffscreen({
              target: "offscreen",
              action: "transformers-status",
            });
            sendResponse(response);
            break;
          }
          const { currentModelId, loadingModelId } = getTransformersStatus();
          sendResponse({
            ready: typeof WebAssembly !== "undefined",
            currentModel: currentModelId,
            loading: loadingModelId,
          });
          break;
        }

        case "extract-pdf": {
          const text = await extractPdfWithFallback(message.payload?.pdfBase64);
          sendResponse({ text });
          break;
        }

        case "sponsorblock-segments": {
          const { segments, status } = message.payload?.videoId
            ? await fetchSponsorBlockSegmentsWithStatus(message.payload.videoId)
            : { segments: [], status: SKIP_LOOKUP_STATUS.INVALID };
          sendResponse({ segments, status });
          break;
        }

        case "bilibili-subtitles": {
          const { segments, status } = await fetchBilibiliSubtitlesWithStatus(
            message.payload || {},
          );
          sendResponse({ segments, status });
          break;
        }

        case "feed-resolve": {
          sendResponse(await resolveFeedTranscriptRequest(message.payload));
          break;
        }

        case "suggest-questions-bg": {
          const settings = await getSettings();
          if (
            isRemoteProvider(settings.provider) ||
            isRemoteProvider(message.payload?.providerType) ||
            /:p(?:openrouter|opencode)(?=:|$)/.test(
              message.payload?.promptsCacheKey || "",
            )
          ) {
            sendResponse({ started: false, unsupported: true });
            break;
          }
          const rawUrl =
            typeof message.payload?.url === "string" ? message.payload.url : "";
          const model = message.payload?.model || getModelForSettings(settings);
          const pageType =
            typeof message.payload?.pageType === "string"
              ? message.payload.pageType
              : "";
          const selectionText =
            typeof message.payload?.selectionText === "string"
              ? message.payload.selectionText
              : "";
          // A caller-supplied key is authoritative: custom content, legacy
          // restores, and multi-tab rebuilds can compute a key this handler
          // cannot reconstruct from the URL. Recompute only as a fallback.
          const suppliedPromptsCacheKey =
            typeof message.payload?.promptsCacheKey === "string"
              ? message.payload.promptsCacheKey
              : "";
          const promptsCacheKey =
            suppliedPromptsCacheKey ||
            (rawUrl
              ? await getPromptsCacheKeyForSettings(
                  rawUrl,
                  settings,
                  model,
                  asFocusKeyword(message.payload?.focusKeyword),
                  {
                    providerType: getProviderType(settings),
                    pageType,
                    // Only a selection carries selected text; a stray value
                    // must not fragment a normal page's key.
                    selectionText:
                      pageType === "selection" ? selectionText : "",
                  },
                )
              : "");
          runSuggestQuestionsJob(
            {
              ...message.payload,
              ...(promptsCacheKey ? { promptsCacheKey } : {}),
              // The questions follow the reader's own instructions and focus
              // keyword, the same way the summary does (#498).
              customInstructions: settings.customInstructions || "",
              focusKeyword: asFocusKeyword(message.payload?.focusKeyword),
              providerType: getProviderType(settings),
              host: settings.ollamaHost,
            },
            { ensureOffscreenDocument },
          ).catch((err) => console.error("Suggest-questions job failed:", err));
          sendResponse({ started: true });
          break;
        }

        case "status": {
          await ensureOffscreenDocument();

          const response = await sendToOffscreen({
            target: "offscreen",
            action: "status",
          });

          sendResponse(response);
          break;
        }

        case "find-passage": {
          if (!hasOffscreenAPI) {
            try {
              const { content, query } = message.payload || {};
              const passage = await findBestPassage({ content, query });
              sendResponse({ passage });
            } catch (err) {
              sendResponse({ error: err.message });
            }
            break;
          }
          await ensureOffscreenDocument();
          const response = await sendToOffscreen(
            {
              target: "offscreen",
              action: "find-passage",
              payload: message.payload,
            },
            OFFSCREEN_WORK_TIMEOUT_MS,
          );
          sendResponse(response);
          break;
        }

        case "retrieve-context": {
          if (!hasOffscreenAPI) {
            try {
              const { content, question } = message.payload || {};
              const relevantContent = await retrieveRelevantContent({
                content,
                question,
              });
              sendResponse({ content: relevantContent });
            } catch (err) {
              sendResponse({ error: err.message });
            }
            break;
          }
          await ensureOffscreenDocument();
          const response = await sendToOffscreen(
            {
              target: "offscreen",
              action: "retrieve-context",
              payload: message.payload,
            },
            OFFSCREEN_WORK_TIMEOUT_MS,
          );
          sendResponse(response);
          break;
        }

        case "get-activity-audit": {
          const auditSummary = await getActivityAuditSummary();
          sendResponse(auditSummary);
          break;
        }

        case "check-webgpu": {
          if (!hasOffscreenAPI) {
            sendResponse({
              supported: false,
              reason: "offscreen API unavailable (Firefox)",
            });
            break;
          }

          await ensureOffscreenDocument();
          let wgpuResponse = null;
          const delays = [0, 200, 500, 1000, 2000];
          for (const delay of delays) {
            if (delay > 0) await new Promise((r) => setTimeout(r, delay));
            try {
              wgpuResponse = await sendToOffscreen(
                {
                  target: "offscreen",
                  action: "check-webgpu",
                },
                OFFSCREEN_PROBE_TIMEOUT_MS,
              );
            } catch {
              wgpuResponse = null;
            }
            if (wgpuResponse && typeof wgpuResponse.supported === "boolean") {
              break;
            }
          }

          sendResponse(
            wgpuResponse || {
              supported: false,
              reason: "offscreen document did not respond",
            },
          );
          break;
        }

        case "get-offscreen-logs": {
          sendResponse({ logs: offscreenLogs });
          break;
        }

        case "clear-offscreen-logs": {
          offscreenLogs.length = 0;
          sendResponse({ success: true });
          break;
        }

        case "summarize-multi-tab": {
          let targetTabs = [];
          if (typeof chrome.tabs?.query === "function") {
            targetTabs = await chrome.tabs.query({
              highlighted: true,
              currentWindow: true,
            });
          }
          const res = await summarizeMultiTab(targetTabs || []);
          sendResponse(res || { error: "Could not summarize selected tabs." });
          break;
        }

        case "extract-only": {
          const res = await runExtractOnly(message.payload?.tab);
          sendResponse(res);
          break;
        }

        default:
          sendResponse({ error: `Unknown action: ${message.action}` });
      }
    } catch (err) {
      sendResponse({
        error: err?.message || String(err),
        ...(err?.isUserFacing ? { userFacing: true } : {}),
        ...(err?.code ? { code: err.code } : {}),
      });
    }
  };

  handler();
  return true;
});

const SUMMARIZE_CONTEXT_MENU_ID = "apogee-summarize";
const SUMMARIZE_SELECTION_CONTEXT_MENU_ID = "apogee-summarize-selection";
const SUMMARIZE_TABS_CONTEXT_MENU_ID = "apogee-summarize-tabs";
export const SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID =
  "apogee-summarize-link-or-media";

export function setupContextMenus() {
  if (typeof chrome === "undefined" || !chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: SUMMARIZE_CONTEXT_MENU_ID,
      title: "Summarize this page",
      contexts: ["page"],
    });
    chrome.contextMenus.create({
      id: SUMMARIZE_SELECTION_CONTEXT_MENU_ID,
      title: "Summarize selection",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID,
      title: "Summarize link or media with Apogee",
      contexts: ["link", "image", "audio", "video"],
    });
    chrome.contextMenus.create({
      id: SUMMARIZE_TABS_CONTEXT_MENU_ID,
      title: "Summarize with Apogee",
      contexts: ["page", "selection", "tab", "action"],
    });
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onInstalled?.addListener) {
  chrome.runtime.onInstalled.addListener(() => {
    setupContextMenus();
  });
}
if (typeof chrome !== "undefined" && chrome.runtime?.onStartup?.addListener) {
  chrome.runtime.onStartup.addListener(() => {
    setupContextMenus();
  });
}
// Service workers wake without onInstalled/onStartup firing, and the Firefox
// background page reloads on browser restart, so register eagerly too.
// removeAll makes this idempotent.
setupContextMenus();

// Selected-tab summaries read tabs other than the one activeTab covers.
// Ask for the optional all-sites grant in the same synchronous turn as the
// context-menu click: Chrome drops the gesture once the listener awaits,
// and the highlighted tabs cannot be queried without awaiting. The grant
// stays optional and covers every selected tab at once. Already-granted
// access resolves without a prompt on both browsers.
export function requestSelectedTabAccess() {
  return requestHostPermissions(["*://*/*"]);
}

export async function summarizeMultiTab(tabsToSummarize, opts = {}) {
  let signal = opts?.signal;
  if (signal?.aborted) return null;

  const initialSettings = await getSettings();
  const remote = isRemoteProvider(initialSettings.provider)
    ? await createRemoteJobContext({ purpose: "multi-tab", signal })
    : null;
  signal = remote?.signal || signal;
  const settings = remote?.settings || initialSettings;
  const providerType = getProviderType(settings);
  const model = getModelForSettings(settings);
  try {
    if (remote && (tabsToSummarize || []).length > 32)
      throw new UserFacingError("Select at most 32 tabs for a remote summary.");

    // Bound the total input to the model's chunk budget so N tabs x M chars
    // cannot build an unbounded prompt. Each tab gets an equal share of the
    // map-reduce budget (maxChunks * maxChunkChars).
    const maxChunkChars = remote?.chunkChars || getMaxChunkChars(model);
    const maxChunks = getMaxChunks(model);
    const totalBudget = Math.max(maxChunks * maxChunkChars, 1000);
    const tabCount = Math.max(1, (tabsToSummarize || []).length);
    const perTabBudget = Math.max(
      remote ? 128 : 1000,
      Math.floor(totalBudget / Math.min(tabCount, 32)) - (remote ? 512 : 0),
    );

    const extractedResults = [];
    for (const tab of tabsToSummarize || []) {
      if (signal?.aborted) return null;
      try {
        if (!tab?.url) continue;
        // Media tabs have no page text to extract; the panel transcribes them.
        if (isDirectMediaUrl(tab.url)) continue;
        let pageData = remote
          ? await awaitRemoteStep(extractFromActiveTab(tab), signal)
          : await extractFromActiveTab(tab);
        // Social video pages need the panel's run-source choice and
        // permission gesture, so they stay out of multi-tab extraction.
        if (pageData?.requiresDownloadAndTranscribe) continue;
        if (pageData?.isPdf) {
          pageData.content = remote
            ? await awaitRemoteStep(
                extractPdfContent(tab, extractPdfWithFallback),
                signal,
              )
            : await extractPdfContent(tab, extractPdfWithFallback);
        }
        const raw = (pageData?.content || "").trim();
        if (pageData && raw) {
          const content =
            raw.length > perTabBudget
              ? `${raw.slice(0, perTabBudget).trim()}\n\n[...content truncated...]`
              : raw;
          extractedResults.push({
            title: pageData.title || tab.title || "Untitled Tab",
            url: tab.url,
            content,
            type: pageData.type || "article",
          });
        }
      } catch {
        await remote?.assertActive();
        // Gracefully ignore unscriptable tabs
      }
    }

    const ownerTab = (tabsToSummarize || []).find((t) =>
      Number.isInteger(t?.id),
    );
    const ownerTabId = ownerTab?.id;
    const ownerTarget = { tabId: ownerTabId, windowId: ownerTab?.windowId };

    if (extractedResults.length === 0 || signal?.aborted) {
      // #468: empty multi-tab input is "nothing to summarize", not a ready/done
      // completion. Use the shared message and skip the Ready notification below.
      // An abort is the user's own choice, so it stays silent.
      if (extractedResults.length === 0 && !signal?.aborted) {
        if (typeof chrome !== "undefined" && chrome.notifications) {
          notificationTargets.set("apogee-multitab-error", ownerTarget);
          chrome.notifications.create("apogee-multitab-error", {
            type: "basic",
            iconUrl: chrome.runtime.getURL("assets/icon.png"),
            title: "Apogee",
            message: NOTHING_TO_SUMMARIZE_ERROR_MSG,
          });
        }
      }
      return null;
    }

    const notificationId = `apogee-multitab-${Date.now()}`;
    if (typeof chrome !== "undefined" && chrome.notifications) {
      notificationTargets.set(notificationId, ownerTarget);
      chrome.notifications.create(notificationId, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("assets/icon.png"),
        title: "Apogee Multi-Tab Summary",
        message: `Extracting and summarizing ${extractedResults.length} selected tab(s)...`,
      });
    }

    const title = `Multi-Tab Summary (${extractedResults.length} tabs)`;
    const url = tabsToSummarize[0]?.url || extractedResults[0].url;

    // Persist gate: a multi-tab synthesis mixes every tab's content into one
    // stored summary, so one private tab (or "Don't save") poisons the whole
    // result. Skip view-state persistence unless every URL is persistable.
    // saveViewState() would additionally scrub on the owner URL, but that alone
    // cannot see the other tabs' hosts.
    let persistAllowed = settings.saveHistory !== false;
    if (persistAllowed) {
      const urlsToCheck = [url, ...extractedResults.map((r) => r.url)];
      for (const u of urlsToCheck) {
        if (signal?.aborted) return null;
        if (await isPrivateUrl(u, settings)) {
          persistAllowed = false;
          break;
        }
      }
    }

    const prompt = withCustomInstructions(
      buildMultiTabSummaryPrompt(extractedResults, settings.responseFormat),
      settings.customInstructions,
    );

    // Language detection only needs a bounded sample; the previous join() held
    // every tab's full text in a second copy.
    const langSample = extractedResults
      .map((r) => (r.content || "").slice(0, 2000))
      .join("\n")
      .slice(0, 8000);
    const languageTask = resolveEffectiveLanguage(
      langSample,
      settings.summaryLanguage,
    );
    const qLanguage = remote
      ? await awaitRemoteStep(languageTask, signal)
      : await languageTask;
    const translateFn = opusTranslateFnFor(settings.translationEngine);

    // Combined document preserves tab attribution across chunk boundaries, so
    // the map-reduce path covers every tab instead of truncating to one prompt.
    const combinedText = extractedResults
      .map(
        (t, i) => `--- TAB ${i + 1}: ${t.title} (${t.url}) ---\n${t.content}`,
      )
      .join("\n\n");

    async function collectStream(generator) {
      let out = "";
      for await (const token of generator) {
        if (signal?.aborted) return out;
        out += token;
      }
      return out;
    }

    function multiTabBuilders() {
      return {
        buildSingle: () => prompt,
        buildMap: (chunk, i, total) =>
          buildExtractNotesPrompt(title, chunk, i, total),
        buildReduce: (partials) =>
          withCustomInstructions(
            buildSynthesisPrompt(
              title,
              url,
              partials.join("\n"),
              settings.responseFormat,
            ),
            settings.customInstructions,
          ),
      };
    }

    let summaryResult;
    if (remote) {
      await remote.assertActive();
      summaryResult = await collectStream(
        mapReduceStream(
          { text: combinedText, model, signal, language: qLanguage },
          {
            chunkTextFn: (text) => chunkBySections(text, remote.chunkChars),
            chatStreamFn: (_host, _model, promptArg, options) =>
              remoteChatStream(remote, promptArg, options),
            translateFn: translateFn
              ? (...args) => awaitRemoteStep(translateFn(...args), signal)
              : undefined,
          },
          multiTabBuilders(),
        ),
      );
      await remote.assertActive();
    } else if (providerType === PROVIDERS.LOCAL) {
      const validHost = validateLoopbackHost(
        settings.ollamaHost,
        OLLAMA_PROVIDER.label,
      );
      // mapReduceStream calls chatStreamFn(host, model, prompt, opts); pass
      // the raw client and merge the outer cancel signal so per-chunk calls
      // abort with the multi-tab job.
      const ollamaChat = (host, modelArg, promptArg, streamOpts) =>
        chatStream(host, modelArg, promptArg, {
          ...streamOpts,
          signal: streamOpts?.signal ?? signal,
        });
      summaryResult = await collectStream(
        mapReduceStream(
          {
            text: combinedText,
            model,
            host: validHost,
            signal,
            language: qLanguage,
          },
          {
            chunkTextFn: chunkBySections,
            chatStreamFn: ollamaChat,
            translateFn,
          },
          multiTabBuilders(),
        ),
      );
    } else if (providerType === PROVIDERS.LLAMACPP) {
      const validHost = validateLoopbackHost(
        settings.llamaHost,
        LLAMACPP_PROVIDER.label,
      );
      const llamaChat = (host, modelArg, promptArg, streamOpts) =>
        llamaChatStream(host, modelArg, promptArg, {
          ...streamOpts,
          signal: streamOpts?.signal ?? signal,
          apiKey: settings.llamaApiKey,
        });
      summaryResult = await collectStream(
        mapReduceStream(
          {
            text: combinedText,
            model,
            host: validHost,
            signal,
            language: qLanguage,
          },
          {
            chunkTextFn: chunkBySections,
            chatStreamFn: llamaChat,
            translateFn,
          },
          multiTabBuilders(),
        ),
      );
    } else if (providerType === PROVIDERS.TRANSFORMERS && !hasOffscreenAPI) {
      summaryResult = await withTransformersEngine(model, null, async (eng) => {
        const transformersChat = (_host, _model, promptArg, streamOpts) =>
          transformersChatStream(eng, promptArg, {
            system: streamOpts?.system,
          });
        return collectStream(
          mapReduceStream(
            {
              text: combinedText,
              model,
              host: null,
              signal,
              language: qLanguage,
            },
            {
              chunkTextFn: chunkBySections,
              chatStreamFn: transformersChat,
              translateFn,
            },
            multiTabBuilders(),
          ),
        );
      });
    } else {
      // WebLLM/Transformers run inside the offscreen document. Multi-tab uses
      // the single-shot "generate-text" route there (handled in
      // offscreen/offscreen.js) because there is one synthesized prompt rather
      // than a per-tab stream. The prompt above is already bounded to the
      // model budget via perTabBudget.
      if (signal?.aborted) return null;
      await ensureOffscreenDocument();
      if (signal?.aborted) return null;
      const response = await sendToOffscreen(
        {
          target: "offscreen",
          action: "generate-text",
          payload: {
            prompt,
            model,
            provider:
              providerType === PROVIDERS.TRANSFORMERS
                ? "transformers"
                : "webllm",
            language: settings.summaryLanguage,
            translationEngine: settings.translationEngine,
          },
        },
        OFFSCREEN_WORK_TIMEOUT_MS,
      );
      if (signal?.aborted) return null;
      if (response?.error) throw new Error(response.error);
      summaryResult = response?.text || "";
    }

    summaryResult = cleanModelOutput(summaryResult);

    if (signal?.aborted) return null;

    const hasSummary = Boolean(summaryResult.trim());

    const pageData = {
      type: "multi-tab",
      title,
      url,
      content: summaryResult,
      tabs: extractedResults.map((t) => ({ title: t.title, url: t.url })),
    };

    // The popup restores per-tab state via loadViewState(tabId), so the
    // multi-tab result must live under the owning tab's numeric id. Keying by
    // URL string used to create unreachable `popupViewState:https://...` keys
    // that leaked raw URLs into key names and were never cleaned on tab close.
    // Skipped entirely when any tab is private or history is off (see
    // persistAllowed above); viewState eviction (50 entries, FIFO) and
    // tabs.onRemoved reaping handle the rest.
    // Ready notification opens the popup, which restores via loadViewState.
    // When persistence is skipped (history off / private tab), that restore
    // finds nothing and shows home — so skip the ready ping too (#496).
    let canSurfaceResult =
      ownerTabId != null && persistAllowed && !signal?.aborted;
    const sourceUrls = [url, ...extractedResults.map((r) => r.url)];
    const assertPersistable = async () => {
      await remote?.assertActive();
      for (const source of sourceUrls) {
        if (!(await shouldPersist(source))) {
          const error = new Error("Multi-tab persistence policy changed.");
          error.persistenceSkipped = true;
          throw error;
        }
      }
    };
    const promptsCacheKey =
      hasSummary && remote
        ? await getPromptsCacheKeyForSettings(
            `multi-tab:${await hashUrl(JSON.stringify(extractedResults))}`,
            settings,
            model,
            "",
            { providerType, pageType: "multi-tab" },
          )
        : null;
    if (canSurfaceResult) {
      try {
        await assertPersistable();
        await saveViewState(
          ownerTabId,
          {
            view: "summaryView",
            subview: "summary",
            url,
            streamId: null,
            // Multi-tab writes no jobId, so retire an upload or paste flag here.
            customJobId: null,
            summaryText: summaryResult,
            // No per-tab prompts key exists for a multi-tab synthesis; null clears
            // any stale single-tab key the merge would otherwise inherit. The
            // synthesis has no page type, selection text, or focus keyword either,
            // so clear those rather than inherit the owner tab's previous job.
            promptsCacheKey,
            pageType: remote ? "multi-tab" : "",
            ...(remote ? { providerType, model, sourceUrls } : {}),
            focusKeyword: "",
            isSelection: false,
            selectionText: "",
            summaryLanguage: settings.summaryLanguage,
            translationEngine: settings.translationEngine,
          },
          { assertAuthorized: assertPersistable },
        );
      } catch (error) {
        if (!error.persistenceSkipped) throw error;
        canSurfaceResult = false;
      }
    }
    if (!hasSummary) {
      notifyJobFailed(new UserFacingError(t("emptySummary")));
      return null;
    }
    await remote?.assertActive();
    if (remote && canSurfaceResult) {
      void runSuggestQuestionsJob({
        promptsCacheKey,
        persist: true,
        persistUrl: url,
        sourceUrls,
        providerType,
        title,
        url,
        summary: summaryResult,
        model,
        language: settings.summaryLanguage,
        translationEngine: settings.translationEngine,
        customInstructions: settings.customInstructions || "",
        execution: {
          provider: remote.provider,
          model: remote.model,
          revision: remote.revision,
        },
      });
    }

    if (
      canSurfaceResult &&
      typeof chrome !== "undefined" &&
      chrome.notifications
    ) {
      notificationTargets.set(`${notificationId}-ready`, ownerTarget);
      chrome.notifications.create(`${notificationId}-ready`, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("assets/icon.png"),
        title: "Apogee Multi-Tab Summary Ready",
        message: `Synthesized summary for ${extractedResults.length} tabs. Click to view in Apogee!`,
      });
    }

    return { summary: summaryResult, pageData };
  } finally {
    remote?.dispose();
  }
}

// Wait until a newly opened background tab has finished loading and has a
// real URL, so extraction never races the initial navigation (#907).
async function waitForTabReady(tab, { timeoutMs = 15000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let current = tab;
  while (Date.now() < deadline) {
    if (
      current.url &&
      current.url !== "about:blank" &&
      current.status !== "loading"
    ) {
      return current;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    try {
      current = (await chrome.tabs?.get?.(tab.id)) || current;
    } catch {
      return current;
    }
  }
  return current;
}

async function closeTabQuietly(tabId) {
  try {
    await chrome.tabs?.remove?.(tabId);
  } catch {
    // The tab may already be closed; nothing to do.
  }
}

export async function handleContextMenuClick(
  info,
  tab,
  {
    runSummarizeFn = runBackgroundSummarize,
    requestPermFn = requestHostPermissions,
    openTabFn = (opts) => chrome.tabs?.create?.(opts),
    waitForTabFn = waitForTabReady,
    closeTabFn = closeTabQuietly,
    notifyFailedFn = notifyJobFailed,
  } = {},
) {
  if (info.menuItemId === SUMMARIZE_CONTEXT_MENU_ID) {
    if (!tab) return;
    runSummarizeFn(tab, { notifyOnFinish: true }).catch((err) =>
      notifyFailedFn(err),
    );
  } else if (info.menuItemId === SUMMARIZE_SELECTION_CONTEXT_MENU_ID) {
    if (!tab) return;
    runSummarizeFn(tab, {
      notifyOnFinish: true,
      selectionText: info.selectionText,
    }).catch((err) => notifyFailedFn(err));
  } else if (info.menuItemId === SUMMARIZE_LINK_OR_MEDIA_CONTEXT_MENU_ID) {
    try {
      // Image/audio/video clicks carry srcUrl without linkUrl. The background
      // flow can neither transcribe nor OCR them, so give explicit guidance
      // instead of opening a stray background tab (#907).
      if (!info.linkUrl && info.srcUrl) {
        throw new UserFacingError(MEDIA_TAB_PANEL_GUIDANCE_MSG);
      }
      const targetUrl = info.linkUrl || info.srcUrl || "";
      const parsed = tryParseUrl(targetUrl);
      if (
        !parsed ||
        (parsed.protocol !== "http:" && parsed.protocol !== "https:")
      ) {
        throw new UserFacingError(
          "Only HTTP(S) links and media URLs can be summarized from the context menu.",
        );
      }
      // Special sites also need their extractor origins (googlevideo,
      // hdslb, sponsor.ajay.app, ...), not just the page host (#907).
      const origins = [
        ...new Set([
          ...siteOriginsForUrl(targetUrl),
          ...getOptionalOriginsForUrl(targetUrl),
        ]),
      ];
      if (origins.length > 0) {
        const granted = await requestPermFn(origins);
        if (!granted) {
          throw new UserFacingError(
            "Apogee needs permission to access that link or media URL.",
          );
        }
      }
      const createdTab = await openTabFn({
        url: targetUrl,
        active: false,
      });
      // Never pair the clicked URL with the source tab's id: that would
      // overwrite the current tab's state and extract the wrong page (#907).
      if (!createdTab || createdTab.id == null) {
        throw new UserFacingError("Could not open a tab for that link.");
      }
      try {
        const readyTab = await waitForTabFn(createdTab);
        await runSummarizeFn(
          readyTab.url ? readyTab : { ...readyTab, url: targetUrl },
          { notifyOnFinish: true },
        );
      } finally {
        await closeTabFn(createdTab.id);
      }
    } catch (error) {
      notifyFailedFn(error);
    }
  } else if (info.menuItemId === SUMMARIZE_TABS_CONTEXT_MENU_ID) {
    try {
      // Must run before the first await so the click gesture is intact.
      const granted = await requestSelectedTabAccess();
      if (!granted) {
        throw new UserFacingError(
          "Apogee needs permission to read the selected tabs. Choose Allow when the browser asks, then try the multi-tab summary again.",
        );
      }
      let targetTabs = [tab];
      if (typeof chrome.tabs?.query === "function") {
        const highlighted = await chrome.tabs.query({
          highlighted: true,
          currentWindow: true,
        });
        if (highlighted && highlighted.length > 0) {
          targetTabs = highlighted;
        }
      }
      await summarizeMultiTab(targetTabs);
    } catch (error) {
      notifyFailedFn(error);
    }
  }
}

if (
  typeof chrome !== "undefined" &&
  chrome.contextMenus?.onClicked?.addListener
) {
  chrome.contextMenus.onClicked.addListener((info, tab) =>
    handleContextMenuClick(info, tab),
  );
}
