import test from "node:test";
import assert from "node:assert";
import { runInNewContext } from "node:vm";
import * as exportFormat from "../../lib/util/exportFormat.js";
import { readSource } from "../helpers/readSource.js";

const app = readSource("../../ui/app.js", import.meta.url);

function slice(from, to) {
  const start = app.indexOf(from);
  const end = app.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `app.js slice ${from} not found`);
  return app.slice(start, end);
}

const code = [
  slice("// Shared download step", "// One controller per stream slot"),
  slice("function buildSummaryCompletedState(", "// Single writer"),
  slice(
    "async function consumeSummaryStream(",
    "async function extractAndCopy",
  ),
  slice(
    "async function extractAndCopyPage()",
    "async function summarizeActivePage()",
  ),
  slice("async function extractAndCopyFile(", "let copyFileMode"),
  slice("async function summarizeCustomContent(", 'document.getElementById("p'),
  slice("    async function restoreTabView(", "    restoreTabViewFn = "),
].join("\n");

const TAB = { id: 1, url: "https://tab.example/a", title: "Active tab" };
const SETTINGS = { responseFormat: "short", summaryLanguage: "en" };

// The shipped functions and click handlers, with the browser stubbed out.
function harness() {
  const clicks = {};
  const out = {};
  const button = (name) => ({
    addEventListener: (_, handler) => (clicks[name] = handler),
    classList: { add: () => {} },
  });
  const noop = () => {};
  let viewState = {};
  const saveViewState = async (_, partial) => {
    viewState = { ...viewState, ...partial, urlHash: "h" };
  };
  const context = {
    ...exportFormat,
    currentPageData: null,
    currentSummaryText: "",
    currentSummarySource: { text: "", pageData: null },
    currentPromptsCacheKey: null,
    currentSummaryLanguage: "en",
    currentTranslationEngine: "off",
    activeTabId: 1,
    activePageUrl: TAB.url,
    activeTabUrl: TAB.url,
    tabViewEpoch: 0,
    activeSummarizeStreamId: null,
    activeSummaryJob: null,
    MAX_PASTED_CHARS: 100_000,
    exportSavedBtn: null,
    exportBtn: button("export"),
    // The dialog has its own tests; this one takes JSON straight away.
    createExportDialog: ({ deliver }) => ({
      async open({ load }) {
        const { items } = await load();
        out.item = items[0];
        const file = exportFormat.buildExport({ format: "json", items });
        deliver({ filename: "x.json", ...file });
      },
    }),
    transcriptRows: () => [],
    copyMarkdownBtn: button("md"),
    copyAnswerBtn: null,
    resummarizeBtn: null,
    chrome: {
      tabs: { query: async () => [TAB] },
      runtime: {
        sendMessage: async () => ({ type: "article", content: "# page text" }),
      },
      storage: { local: { get: async () => ({}) } },
    },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      body: { appendChild: noop },
      createElement: () => ({ click: noop, remove: noop }),
    },
    Blob: class {
      constructor(parts) {
        out.json = JSON.parse(parts.join(""));
      }
    },
    URL: { createObjectURL: () => "blob:x", revokeObjectURL: noop },
    crypto: { randomUUID: () => "uuid" },
    getSettings: async () => SETTINGS,
    getModelForSettings: () => "m",
    copyToClipboard: async (text) => (out.md = text),
    extractUploadedFile: async () => "# file text",
    summaryStartGate: { tryStart: () => ({}), release: noop },
    summaryCancel: { show: noop, hide: noop },
    truncateWithNote: (text) => ({ text }),
    customContentPromptsCacheKey: async () => "p",
    getProviderType: () => "local",
    summarizeJobRunner: async (_, args, opts) => {
      await opts.persistStream("s1");
      await context.consume(args.content, opts.pageContext);
    },
    renderSummaryStream: async (stream) => stream,
    timeSavedInputsFor: () => null,
    saveViewState,
    saveSummaryViewState: async (tabId, _, state) =>
      saveViewState(tabId, state),
    loadViewState: async () => viewState,
    hashUrl: async () => "h",
    cleanModelOutput: (text) => text,
    attachToStream: () => "Summary",
    getPageData: async () => (context.currentPageData = pageData),
    getTimeSavedInputsForTab: async () => null,
    getPromptsCacheKeyForSettings: async () => "p",
    savedSummaryRestorePlan: () => ({}),
    StreamCancelledError: class extends Error {},
    renderSummaryError: (error) => {
      throw error;
    },
    console,
    summaryText: {},
    tokensPerSecBadgeSummary: null,
    pageKey: (url) => url,
    clearFailedStreamState: async () => {},
  };
  for (const name of [
    "announce",
    "t",
    "cancelStream",
    "showOnlyView",
    "showSummarizingContext",
    "setLoadingIndicator",
    "randomSummarizeVerb",
    "statsHandlerFor",
    "setMarkdownHtml",
    "makeSummaryPassagesFocusable",
    "showSummaryContext",
    "setSummaryCopyButtonsVisible",
    "updateResummarizeHint",
    "updateTimeSavedBadge",
    "showTimeSavedFromInputs",
    "setSuggestedQuestionsLoading",
    "setSuggestedQuestions",
    "restoreSuggestedPrompts",
    "ensureTabUrl",
    "clearKeywordOnPageChange",
    "setLinkifyOriginFromUrl",
    "updateExtractorChip",
    "setTimeSavedBadgeLabel",
    "clearAskHistory",
  ]) {
    context[name] = noop;
  }
  let pageData = { type: "article", title: "Active tab", url: TAB.url };
  runInNewContext(
    `${code}
    var consume = (stream, pageContext) => consumeSummaryStream(stream, {
      tab: ${JSON.stringify(TAB)}, promptsCacheKey: "p", pageContext,
    });
    var restore = () => restoreTabView(${JSON.stringify(TAB)}, {});`,
    context,
  );
  return {
    context,
    out,
    get viewState() {
      return viewState;
    },
    set viewState(next) {
      viewState = next;
    },
    async exportBoth() {
      await clicks.export();
      await clicks.md();
      await new Promise(setImmediate);
      return { title: out.json.title, url: out.json.url, md: out.md };
    },
    // What a reopened popup starts from: only the saved view state survives.
    reopen(state = {}) {
      const next = harness();
      next.viewState = { ...viewState, ...state };
      return next;
    },
  };
}

test("exportSource keeps the tab fallback for pages, never for uploads", () => {
  const { exportSource } = exportFormat;
  assert.deepStrictEqual(exportSource(null, TAB), {
    title: "Active tab",
    url: TAB.url,
  });
  assert.deepStrictEqual(exportSource({ title: "Page", url: "u" }, TAB), {
    title: "Page",
    url: "u",
  });
  assert.deepStrictEqual(
    exportSource({ custom: { title: "a.pdf", url: "" } }, TAB),
    { title: "a.pdf", url: "" },
  );
});

test("an uploaded or pasted summary exports its own title, not the tab's", async () => {
  const app = harness();
  await app.context.summarizeCustomContent("notes.pdf", "body");
  assert.deepStrictEqual(await app.exportBoth(), {
    title: "notes.pdf",
    url: "",
    md: "# notes.pdf\n\nbody\n",
  });
});

test("another tab's page data is not exported with the text on screen", async () => {
  const app = harness();
  await app.context.consume("Summary", { pageData: { title: "A", url: "a" } });
  // Side panel switched tabs: the restore replaces the text only.
  app.context.currentPageData = { title: "A", url: "a" };
  app.context.currentSummaryText = "Saved summary of B";
  assert.strictEqual((await app.exportBoth()).title, "Active tab");
});

test("a reopened upload summary stays untitled, finished or streaming", async () => {
  const run = harness();
  await run.context.summarizeCustomContent("notes.pdf", "body");

  const finished = run.reopen();
  await finished.context.restore();
  assert.deepStrictEqual(await finished.exportBoth(), {
    title: "",
    url: "",
    md: "# Summary\n\nbody\n",
  });

  const streaming = run.reopen({ subview: "summarizing", streamId: "s1" });
  await streaming.context.restore();
  assert.strictEqual((await streaming.exportBoth()).title, "");

  // A later page run writes a new jobId, which retires the upload flag.
  const later = run.reopen({ jobId: "summary-page" });
  await later.context.restore();
  assert.strictEqual((await later.exportBoth()).title, "Active tab");
});

test("returning to a tab keeps the live upload title", async () => {
  const app = harness();
  await app.context.summarizeCustomContent("notes.pdf", "body");
  await app.context.restore();
  assert.strictEqual((await app.exportBoth()).title, "notes.pdf");
});

for (const [kind, pageData] of [
  ["page", { type: "article", title: "Page title", url: "https://p.example" }],
  ["selection", { type: "selection", title: "Sel", url: "https://s.example" }],
  ["video", { type: "youtube", title: "Video", url: "https://youtu.be/x" }],
]) {
  test(`${kind} export output is unchanged`, async () => {
    const app = harness();
    app.context.currentPageData = pageData;
    await app.context.consume("- point", { pageData });
    const { md } = await app.exportBoth();
    assert.strictEqual(
      md,
      `# ${pageData.title}\n\nSource: ${pageData.url}\n\n- point\n`,
    );
    assert.deepStrictEqual(app.out.json, {
      title: pageData.title,
      url: pageData.url,
      model: "m",
      format: "short",
      language: "en",
      summary: "- point",
      suggestedQuestions: [],
    });
  });
}

test("a multi-tab synthesis retires the upload flag", () => {
  const worker = readSource(
    "../../background/service-worker.js",
    import.meta.url,
  );
  assert.match(worker, /customJobId: null,\n\s*summaryText: summaryResult/);
});

test("Copy text marks the view as page text; any summary after it does not", async () => {
  const app = harness();
  const exported = async () => {
    await app.exportBoth();
    return {
      summary: app.out.item.summary,
      plain: Boolean(app.out.item.plain),
    };
  };

  await app.context.extractAndCopyPage();
  assert.deepStrictEqual(await exported(), {
    summary: "# page text",
    plain: true,
  });

  // Summarizing the same page reuses the extracted page data.
  await app.context.consume("Summary", {
    pageData: app.context.currentPageData,
  });
  assert.deepStrictEqual(await exported(), {
    summary: "Summary",
    plain: false,
  });

  // A tab switch or reopen puts a saved summary on screen.
  await app.context.extractAndCopyPage();
  app.context.currentSummaryText = "Saved summary";
  assert.deepStrictEqual(await exported(), {
    summary: "Saved summary",
    plain: false,
  });

  await app.context.extractAndCopyFile({ name: "a.txt" });
  assert.deepStrictEqual(await exported(), {
    summary: "# file text",
    plain: true,
  });
});
