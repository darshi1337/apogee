import { registerHooks } from "node:module";
import { MAX_PDF_TEXT_CHARS } from "../../lib/extract/fileLimits.js";
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";
import { UserFacingError } from "../../lib/util/userError.js";
import {
  COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
  NOTHING_TO_SUMMARIZE_ERROR_MSG,
  COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG,
  MEDIA_TAB_PANEL_GUIDANCE_MSG,
} from "../../lib/util/messages.js";
import { MIN_SELECTION_LENGTH } from "../../lib/extract/selection.js";

test("runBackgroundSummarize only calls startLocalHttpStream once for Local Ollama (#151)", async () => {
  const swCode = fs.readFileSync(
    new URL("../../background/service-worker.js", import.meta.url),
    "utf-8",
  );

  // Extract runBackgroundSummarize function body
  const fnMatch = swCode.match(
    /async function runBackgroundSummarize[\s\S]*?\n\}/,
  );
  assert.ok(fnMatch, "runBackgroundSummarize function found");
  const fnBody = fnMatch[0];

  // Count occurrences of startLocalHttpStream calls inside runBackgroundSummarize
  const callMatches = fnBody.match(/startLocalHttpStream\(/g) || [];
  // There should be exactly 2 startLocalHttpStream calls: one for PROVIDERS.LOCAL and one for PROVIDERS.LLAMACPP
  assert.strictEqual(
    callMatches.length,
    2,
    "runBackgroundSummarize should have exactly 2 startLocalHttpStream calls (one for LOCAL, one for LLAMACPP)",
  );

  // In the streamId initialization block, there should be NO startLocalHttpStream call
  const initBlockMatch = fnBody.match(
    /let streamId;[\s\S]*?registerStreamJob\(streamId/,
  );
  assert.ok(initBlockMatch, "streamId initialization block found");
  assert.ok(
    !initBlockMatch[0].includes("startLocalHttpStream("),
    "streamId init block should not call startLocalHttpStream before registerStreamJob",
  );
});

// --- #253: the empty-content branches must throw, not silently return ---
//
// runBackgroundSummarize used to guard its "nothing to summarize" notifications
// behind `if (notifyOnFinish)` and then `return` with no value. If a caller ever
// passed `notifyOnFinish: false`, the job would resolve to `undefined` and
// whatever awaited it would hang forever with no error and no notification.
// Each branch now throws a UserFacingError so the call site's
// `.catch(notifyJobFailed)` presents it.

// `node --test` runs each test file in its own process, so this module-scope
// `globalThis.chrome` cannot leak into other files (same pattern as
// sponsorBlockGate.test.js). It is not torn down between tests here because
// runBackgroundSummarize kicks off fire-and-forget work (audit logging,
// follow-up question generation) that would throw if `chrome` disappeared.
const { chrome } = createExtensionApiMock({ settings: {} });
chrome.scripting = {
  executeScript: async ({ func }) => {
    // The extractor-version probe must match getManifest().version so no
    // content scripts are injected; the PDF-download script returns a base64
    // blob so extractPdfContent proceeds to the extract-pdf message.
    if (String(func).includes("__apogeeExtractorVersion")) {
      return [{ result: chrome.runtime.getManifest().version }];
    }
    return [{ result: "JVBERi0xLjQK" }]; // "%PDF-1.4\n" base64
  },
};
globalThis.chrome = chrome;
globalThis.mockPdfText = "";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== "pdfjs-dist/build/pdf.mjs") {
      return next(specifier, context);
    }

    const stub = `
      export const GlobalWorkerOptions = {};
      export const VerbosityLevel = { ERRORS: 0 };

      export function getDocument() {
        const page = {
          getTextContent: () => ({
            items: [{ str: globalThis.mockPdfText }]
          })
        };

        return {
          promise: Promise.resolve({
            numPages: 1,
            getPage: () => page
          }),
          destroy() {}
        };
      }
    `;

    return {
      shortCircuit: true,
      url: "data:text/javascript," + encodeURIComponent(stub),
    };
  },
});
const { runBackgroundSummarize } =
  await import("../../background/service-worker.js");

const TAB = {
  id: 101,
  url: "https://example.com/article",
  title: "Example Article",
  windowId: 1,
};

async function rejectsUserFacing(fn, expectedMessage, label) {
  let thrown;
  try {
    await fn();
  } catch (err) {
    thrown = err;
  }
  assert.ok(
    thrown !== undefined,
    `${label}: expected a throw, but the call resolved (the silent-return hazard)`,
  );
  assert.ok(
    thrown instanceof UserFacingError,
    `${label}: expected a UserFacingError, got ${thrown && thrown.constructor.name}`,
  );
  if (expectedMessage) {
    assert.strictEqual(thrown.message, expectedMessage, `${label}: message`);
  }
}

test("runBackgroundSummarize throws on a too-short selection instead of returning undefined (#253)", async () => {
  await rejectsUserFacing(
    () =>
      runBackgroundSummarize(TAB, {
        notifyOnFinish: false,
        selectionText: "too short",
      }),
    `Select at least ${MIN_SELECTION_LENGTH} characters to summarize.`,
    "too-short selection",
  );
});

test("runBackgroundSummarize guides direct media tabs to the panel", async () => {
  await rejectsUserFacing(
    () =>
      runBackgroundSummarize(
        { ...TAB, url: "https://cdn.example.test/interview.mp3" },
        { notifyOnFinish: false },
      ),
    MEDIA_TAB_PANEL_GUIDANCE_MSG,
    "direct media tab",
  );
});

test("runBackgroundSummarize throws when the active tab yields no page data (#253)", async () => {
  const original = chrome.tabs.sendMessage;
  chrome.tabs.sendMessage = async () => null;
  try {
    await rejectsUserFacing(
      () => runBackgroundSummarize(TAB, { notifyOnFinish: false }),
      COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
      "no page data",
    );
  } finally {
    chrome.tabs.sendMessage = original;
  }
});

test("runBackgroundSummarize throws when the page has no extractable content (#253)", async () => {
  const original = chrome.tabs.sendMessage;
  chrome.tabs.sendMessage = async () => ({ isPdf: false, content: "" });
  try {
    await rejectsUserFacing(
      () => runBackgroundSummarize(TAB, { notifyOnFinish: false }),
      NOTHING_TO_SUMMARIZE_ERROR_MSG,
      "empty page content",
    );
  } finally {
    chrome.tabs.sendMessage = original;
  }
});
test("runBackgroundSummarize throws when a PDF is too large to process (#253)", async () => {
  const originalSend = chrome.tabs.sendMessage;
  const originalExec = chrome.scripting.executeScript;

  const tab = {
    ...TAB,
    url: "https://example.com/oversized.pdf",
  };

  chrome.tabs.sendMessage = async () => ({
    isPdf: true,
    content: "",
    title: "Big PDF",
    url: tab.url,
  });

  chrome.scripting.executeScript = async (args) => {
    if (String(args.func).includes("__apogeeExtractorVersion")) {
      return originalExec(args);
    }

    throw new Error("PDF_TOO_LARGE: PDF exceeds the allowed size.");
  };

  try {
    await rejectsUserFacing(
      () => runBackgroundSummarize(tab, { notifyOnFinish: false }),
      "This PDF is too large to process inside the extension. Try a shorter document.",
      "PDF too large",
    );
  } finally {
    chrome.tabs.sendMessage = originalSend;
    chrome.scripting.executeScript = originalExec;
  }
});
test("runBackgroundSummarize throws when a PDF exceeds the text ceiling (#253)", async () => {
  const originalSend = chrome.tabs.sendMessage;

  chrome.tabs.sendMessage = async () => ({
    isPdf: true,
    content: "",
    title: "Big PDF",
    url: TAB.url,
  });

  globalThis.mockPdfText = "x".repeat(MAX_PDF_TEXT_CHARS + 1);

  try {
    await assert.rejects(
      () => runBackgroundSummarize(TAB, { notifyOnFinish: false }),
      (err) => {
        assert.ok(err instanceof UserFacingError);
        assert.match(err.message, /too much text/i);
        return true;
      },
    );
  } finally {
    chrome.tabs.sendMessage = originalSend;
    globalThis.mockPdfText = "";
  }
});

test("runBackgroundSummarize throws when no text can be extracted from a PDF (#253)", async () => {
  const originalSend = chrome.tabs.sendMessage;

  chrome.tabs.sendMessage = async () => ({
    isPdf: true,
    content: "",
    title: "Scanned PDF",
    url: TAB.url,
  });

  globalThis.mockPdfText = "";

  try {
    await rejectsUserFacing(
      () => runBackgroundSummarize(TAB, { notifyOnFinish: false }),
      COULD_NOT_EXTRACT_TEXT_FROM_PDF_ERROR_MSG,
      "empty PDF text",
    );
  } finally {
    chrome.tabs.sendMessage = originalSend;
    globalThis.mockPdfText = "";
  }
});

test("the orphaned notifyNothingToSummarize helper is gone (#253)", () => {
  const swCode = fs.readFileSync(
    new URL("../../background/service-worker.js", import.meta.url),
    "utf-8",
  );
  assert.ok(
    !swCode.includes("notifyNothingToSummarize"),
    "notifyNothingToSummarize should be removed entirely now that every empty-content branch throws",
  );
});

// --- #177: re-summarizing in another format must reuse cached content ---
//
// Switching formats only changes the model prompt, so the extraction half is
// avoidable when the page content is already cached.
test("runBackgroundSummarize rejects cached-but-empty content instead of modelling it (#177)", async () => {
  const { persistContent, getContentCacheKey } =
    await import("../../lib/storage/pageCache.js");
  await persistContent(TAB.url, {
    title: "Example Article",
    content: "",
    type: "article",
    isPdf: false,
  });
  const contentKey = await getContentCacheKey(TAB.url);
  try {
    await rejectsUserFacing(
      () => runBackgroundSummarize(TAB, { notifyOnFinish: false }),
      NOTHING_TO_SUMMARIZE_ERROR_MSG,
      "cached empty content",
    );
  } finally {
    await chrome.storage.local.remove([contentKey, "contentCacheOrder"]);
  }
});

// Seed the content cache, break extraction entirely, and prove the run
// still sails past it.
test("runBackgroundSummarize reuses cached content instead of re-extracting (#177)", async () => {
  const { persistContent, getContentCacheKey } =
    await import("../../lib/storage/pageCache.js");
  await persistContent(TAB.url, {
    title: "Example Article",
    content: "Cached extracted article text, long enough to summarize.",
    type: "article",
    isPdf: false,
  });
  const contentKey = await getContentCacheKey(TAB.url);

  let extractAttempts = 0;
  const originalSend = chrome.tabs.sendMessage;
  const originalExec = chrome.scripting.executeScript;
  chrome.tabs.sendMessage = async () => {
    extractAttempts++;
    return null;
  };
  chrome.scripting.executeScript = async () => {
    extractAttempts++;
    return [{ result: null }];
  };
  try {
    let thrown;
    try {
      await runBackgroundSummarize(TAB, { notifyOnFinish: false });
    } catch (err) {
      thrown = err;
    }
    assert.strictEqual(
      extractAttempts,
      0,
      "cached content must avoid re-extraction",
    );
    if (thrown) {
      assert.notStrictEqual(
        thrown.message,
        COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
        "must reach the model stage, not fail at extraction",
      );
    }
  } finally {
    chrome.tabs.sendMessage = originalSend;
    chrome.scripting.executeScript = originalExec;
    await chrome.storage.local.remove([contentKey, "contentCacheOrder"]);
  }
});

// Full issue scenario: first run extracts and caches, second run under a
// different format reuses the cache and only re-runs the model (#177).
test("runBackgroundSummarize extracts once across a format switch (#177)", async () => {
  const { getCachedContent, getContentCacheKey } =
    await import("../../lib/storage/pageCache.js");
  const contentKey = await getContentCacheKey(TAB.url);

  let extractAttempts = 0;
  const originalSend = chrome.tabs.sendMessage;
  const originalExec = chrome.scripting.executeScript;
  chrome.tabs.sendMessage = async () => {
    extractAttempts++;
    return {
      title: "Example Article",
      url: TAB.url,
      content: "Full extracted article text, long enough to summarize.",
      type: "article",
      isPdf: false,
    };
  };
  chrome.scripting.executeScript = async ({ func }) => {
    extractAttempts++;
    if (String(func).includes("__apogeeExtractorVersion")) {
      return [{ result: chrome.runtime.getManifest().version }];
    }
    return [{ result: null }];
  };
  try {
    try {
      await runBackgroundSummarize(TAB, { notifyOnFinish: false });
    } catch {
      // Expected: default provider needs the offscreen API, absent here.
      // What matters is the run got past extraction to the model stage.
    }
    assert.ok(extractAttempts > 0, "first run must extract");
    const cached = await getCachedContent(TAB.url);
    assert.ok(
      cached && cached.content.includes("Full extracted article text"),
      "first run must leave extracted content in the cache",
    );

    // Switch formats and break extraction: the second run must reuse.
    await chrome.storage.local.set({
      settings: { responseFormat: "paragraphs" },
    });
    extractAttempts = 0;
    chrome.tabs.sendMessage = async () => {
      extractAttempts++;
      return null;
    };
    let thrown;
    try {
      await runBackgroundSummarize(TAB, { notifyOnFinish: false });
    } catch (err) {
      thrown = err;
    }
    assert.strictEqual(
      extractAttempts,
      0,
      "second run under a new format must not re-extract",
    );
    if (thrown) {
      assert.notStrictEqual(
        thrown.message,
        COULD_NOT_READ_THIS_PAGE_ERROR_MSG,
        "second run must reach the model stage, not fail at extraction",
      );
    }
  } finally {
    chrome.tabs.sendMessage = originalSend;
    chrome.scripting.executeScript = originalExec;
    await chrome.storage.local.remove([
      contentKey,
      "contentCacheOrder",
      "settings",
    ]);
  }
});

// --- #495: a full storage quota must not cost the user their summary ---
//
// runBackgroundSummarize awaited persistContent before the model ran, so a
// quota error from the content cache rejected the whole run and the user got
// no summary at all. The cache write is best effort: the run continues even
// when the write fails.
test("runBackgroundSummarize continues when the content cache write fails (#495)", async () => {
  const { getContentCacheKey } = await import("../../lib/storage/pageCache.js");
  const contentKey = await getContentCacheKey(TAB.url);

  const originalSet = chrome.storage.local.set;
  const originalSend = chrome.tabs.sendMessage;
  let cacheWriteAttempted = false;

  chrome.tabs.sendMessage = async () => ({
    title: "Example Article",
    url: TAB.url,
    content: "Extracted article text, long enough to summarize.",
    type: "article",
    isPdf: false,
  });
  chrome.storage.local.set = async (items) => {
    // Fail only the content-cache write; every other write goes through.
    if (items && Object.prototype.hasOwnProperty.call(items, contentKey)) {
      cacheWriteAttempted = true;
      const err = new Error("QUOTA_BYTES quota exceeded");
      err.name = "QuotaExceededError";
      throw err;
    }
    return originalSet(items);
  };

  try {
    let thrown;
    try {
      await runBackgroundSummarize(TAB, { notifyOnFinish: false });
    } catch (err) {
      thrown = err;
    }
    assert.ok(cacheWriteAttempted, "the content cache write must be attempted");
    assert.ok(
      thrown,
      "this mock has no model backend, so the run still fails later",
    );
    assert.notStrictEqual(
      thrown.name,
      "StorageQuotaError",
      "a quota failure in the content cache must not abort the run",
    );
    assert.match(
      thrown.message,
      /offscreen API/,
      "the run must reach the model stage instead of dying in the cache write",
    );
  } finally {
    chrome.storage.local.set = originalSet;
    chrome.tabs.sendMessage = originalSend;
    await chrome.storage.local.remove([contentKey, "contentCacheOrder"]);
  }
});
