// Accessibility regression tests for live regions, progress bar state, and
// error alert text (#751). Companion to dialogA11y.test.js (which covers
// modal dialog focus trapping and the createAnnouncer helper).

import test from "node:test";
import assert from "node:assert";
import { runInNewContext } from "node:vm";
import { parseHTML } from "linkedom";
import { createAnnouncer } from "../../lib/util/a11y.js";
import { readSource } from "../helpers/readSource.js";

const appHtml = readSource("../../ui/app.html", import.meta.url);
const appCode = readSource("../../ui/app.js", import.meta.url);

function appDocument() {
  return parseHTML(appHtml).document;
}

function extractBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notStrictEqual(start, -1, `Expected marker in app.js: ${startMarker}`);
  const end = source.indexOf(endMarker, start);
  assert.notStrictEqual(end, -1, `Expected end marker in app.js: ${endMarker}`);
  return source.slice(start, end);
}

test("app.html keeps polite live regions on announcer, progress, and remote status", () => {
  const doc = appDocument();

  const announcer = doc.getElementById("a11yAnnouncer");
  assert.ok(announcer, "#a11yAnnouncer must exist");
  assert.strictEqual(announcer.getAttribute("role"), "status");
  assert.strictEqual(announcer.getAttribute("aria-live"), "polite");
  assert.ok(announcer.classList.contains("sr-only"));

  const modelProgress = doc.getElementById("modelProgress");
  assert.ok(modelProgress, "#modelProgress must exist");
  assert.strictEqual(modelProgress.getAttribute("role"), "status");
  assert.strictEqual(modelProgress.getAttribute("aria-live"), "polite");

  const remoteStatuses = [...doc.querySelectorAll(".remote-status")];
  assert.ok(remoteStatuses.length > 0, ".remote-status elements must exist");
  for (const el of remoteStatuses) {
    assert.strictEqual(el.getAttribute("role"), "status");
    assert.strictEqual(el.getAttribute("aria-live"), "polite");
  }
});

function recordTextContentWrites(element) {
  const writes = [];
  let proto = Object.getPrototypeOf(element);
  let textDesc;
  while (proto && !textDesc) {
    textDesc = Object.getOwnPropertyDescriptor(proto, "textContent");
    proto = Object.getPrototypeOf(proto);
  }
  assert.ok(
    textDesc?.set,
    "textContent setter must exist on element prototype",
  );

  Object.defineProperty(element, "textContent", {
    get() {
      return textDesc.get.call(this);
    },
    set(value) {
      writes.push(value);
      textDesc.set.call(this, value);
    },
  });
  return writes;
}

test("app.js announce clears then sets #a11yAnnouncer textContent", () => {
  const doc = appDocument();
  const announcer = doc.getElementById("a11yAnnouncer");
  const writes = recordTextContentWrites(announcer);

  const block = extractBlock(
    appCode,
    "const throttledAnnounce = createAnnouncer(",
    "// Markdown rendering",
  );

  const sandbox = {
    a11yAnnouncer: announcer,
    createAnnouncer,
    setTimeout,
    clearTimeout,
  };
  runInNewContext(
    `${block}\nthis.__test = { throttledAnnounce, announce };`,
    sandbox,
  );

  sandbox.__test.announce("Summary ready.");
  sandbox.__test.throttledAnnounce.flush();

  assert.deepStrictEqual(writes, ["", "Summary ready."]);
  assert.strictEqual(announcer.textContent, "Summary ready.");
});

test("app.html progress bar carries role, range, label, and hidden percent", () => {
  const doc = appDocument();
  const bar = doc.querySelector(".model-progress-bar");
  assert.ok(bar, ".model-progress-bar must exist");
  assert.strictEqual(bar.getAttribute("role"), "progressbar");
  assert.strictEqual(bar.getAttribute("aria-valuemin"), "0");
  assert.strictEqual(bar.getAttribute("aria-valuemax"), "100");
  assert.ok(
    bar.getAttribute("aria-label")?.trim(),
    ".model-progress-bar must have a non-empty aria-label",
  );

  const percent = doc.getElementById("modelProgressPercent");
  assert.ok(percent, "#modelProgressPercent must exist");
  assert.strictEqual(percent.getAttribute("aria-hidden"), "true");
});

test("app.js model-progress download handler un-hides container and updates aria-valuenow", () => {
  const doc = appDocument();
  const modelProgress = doc.getElementById("modelProgress");
  const modelProgressText = doc.getElementById("modelProgressText");
  const modelProgressPercent = doc.getElementById("modelProgressPercent");
  const modelProgressFill = doc.getElementById("modelProgressFill");
  const progressBar = modelProgressFill.parentElement;

  assert.ok(
    modelProgress.classList.contains("hidden"),
    "#modelProgress should start hidden",
  );

  const block = extractBlock(
    appCode,
    "let modelProgressHideTimer = null;",
    "const SUMMARIZE_VERB_KEYS =",
  );

  let messageListener = null;
  const sandbox = {
    document: doc,
    window: { location: { reload: () => {} } },
    isSidePanelSurface: false,
    modelProgress,
    modelProgressText,
    modelProgressPercent,
    modelProgressFill,
    debugLogsContent: null,
    debugLogsCard: null,
    t: (key) => key,
    setTimeout: () => 1,
    clearTimeout: () => {},
    chrome: {
      runtime: {
        id: "ext-id",
        onMessage: {
          addListener: (fn) => {
            messageListener = fn;
          },
        },
      },
    },
  };
  runInNewContext(block, sandbox);
  assert.strictEqual(typeof messageListener, "function");

  messageListener(
    {
      type: "model-progress",
      progress: { kind: "download", progress: 0.426, text: "Downloading..." },
    },
    { id: "ext-id" },
  );
  assert.strictEqual(modelProgress.classList.contains("hidden"), false);
  assert.strictEqual(progressBar.getAttribute("aria-valuenow"), "43");

  messageListener(
    {
      type: "model-progress",
      progress: { kind: "download", progress: 1, text: "Loaded" },
    },
    { id: "ext-id" },
  );
  assert.strictEqual(progressBar.getAttribute("aria-valuenow"), "100");

  messageListener(
    {
      type: "model-progress",
      progress: { kind: "stage", text: "Summarizing..." },
    },
    { id: "ext-id" },
  );
  assert.strictEqual(modelProgress.classList.contains("hidden"), true);
});

test("app.js attachErrorAlert, renderError, and renderStatusError set role=alert and message text", () => {
  const doc = appDocument();

  const block = extractBlock(
    appCode,
    "function helpLink(message) {",
    "function renderSummaryError(error) {",
  );

  const sandbox = {
    document: doc,
    errorHelpUrl: () => "https://example.com/ERROR.md",
    t: (key) => key,
  };
  runInNewContext(
    `${block}\nthis.__test = { attachErrorAlert, renderError, renderStatusError };`,
    sandbox,
  );

  const directTarget = doc.createElement("div");
  sandbox.__test.attachErrorAlert(directTarget, "Direct error");
  assert.strictEqual(directTarget.getAttribute("role"), "alert");

  const errorContainer = doc.createElement("div");
  sandbox.__test.renderError(errorContainer, "Model failed to load");
  const p = errorContainer.querySelector("p.error-message");
  assert.ok(p, "renderError must append p.error-message");
  assert.strictEqual(p.getAttribute("role"), "alert");
  assert.ok(
    p.textContent.includes("Model failed to load"),
    "renderError must include the error message",
  );

  const statusSpan = doc.createElement("span");
  sandbox.__test.renderStatusError(statusSpan, "Invalid token");
  assert.strictEqual(statusSpan.getAttribute("role"), "alert");
  assert.ok(
    statusSpan.textContent.includes("Invalid token"),
    "renderStatusError must keep the message in target.textContent",
  );
});

test("app.js clearDataBtn announces once on success and uses role=alert once on error (#809)", async () => {
  const doc = appDocument();
  const clearDataBtn = doc.getElementById("clearDataBtn");
  const clearDataStatus = doc.getElementById("clearDataStatus");
  const announcer = doc.getElementById("a11yAnnouncer");

  assert.ok(clearDataBtn, "#clearDataBtn must exist");
  assert.ok(clearDataStatus, "#clearDataStatus must exist");
  assert.strictEqual(
    clearDataStatus.getAttribute("role"),
    null,
    "#clearDataStatus must not start with a role attribute",
  );
  assert.strictEqual(
    clearDataStatus.getAttribute("aria-live"),
    null,
    "#clearDataStatus must not carry aria-live (success uses #a11yAnnouncer, error uses role=alert)",
  );

  const announcerWrites = recordTextContentWrites(announcer);

  const announcerBlock = extractBlock(
    appCode,
    "const throttledAnnounce = createAnnouncer(",
    "// Markdown rendering",
  );
  const errorBlock = extractBlock(
    appCode,
    "function helpLink(message) {",
    "function renderSummaryError(error) {",
  );
  const clearDataBlock = extractBlock(
    appCode,
    "function showClearDataStatus(",
    "backendUrlInput?.addEventListener",
  );

  let clickHandler = null;
  clearDataBtn.addEventListener = (type, fn) => {
    if (type === "click") clickHandler = fn;
  };

  let shouldFail = true;
  const announceCalls = [];
  const sandbox = {
    document: doc,
    a11yAnnouncer: announcer,
    clearDataBtn,
    clearDataStatus,
    announceCalls,
    createAnnouncer,
    errorHelpUrl: () => "https://example.com/ERROR.md",
    t: (key, subs) => (subs?.length ? `${key}:${subs.join(",")}` : key),
    clearCachedData: async () => {
      if (shouldFail) throw new Error("disk full");
    },
    setTimeout,
    clearTimeout,
  };

  runInNewContext(
    `${announcerBlock}\n${errorBlock}\nconst _origAnnounce = announce;\nannounce = (msg) => { announceCalls.push(msg); _origAnnounce(msg); };\n${clearDataBlock}\nthis.__test = { throttledAnnounce };`,
    sandbox,
  );
  assert.strictEqual(typeof clickHandler, "function");

  await clickHandler();
  sandbox.__test.throttledAnnounce.flush();
  assert.strictEqual(clearDataBtn.disabled, false);
  assert.strictEqual(clearDataStatus.getAttribute("role"), "alert");
  assert.ok(clearDataStatus.textContent.includes("clearCacheFailed:disk full"));
  assert.deepStrictEqual(announceCalls, []);
  assert.deepStrictEqual(announcerWrites, []);

  shouldFail = false;
  await clickHandler();
  sandbox.__test.throttledAnnounce.flush();
  assert.strictEqual(clearDataBtn.disabled, false);
  assert.strictEqual(clearDataStatus.getAttribute("role"), null);
  assert.strictEqual(clearDataStatus.textContent, "cacheCleared");
  assert.deepStrictEqual(announceCalls, ["cacheCleared"]);
  assert.deepStrictEqual(announcerWrites, ["", "cacheCleared"]);
  assert.strictEqual(announcer.textContent, "cacheCleared");
});
