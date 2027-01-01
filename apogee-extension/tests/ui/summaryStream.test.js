import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readSource } from "../helpers/readSource.js";
import { renderSummaryStream } from "../../ui/summaryStream.js";

test("a long summary redraws less often while new chunks keep arriving", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const preview = [];
  let countAfterBurst;

  async function* chunks() {
    yield "Short summary";
    for (let i = 0; i < 10; i++) {
      t.mock.timers.tick(10);
      yield ".";
    }
    const shortRenderCount = preview.length;
    assert.ok(shortRenderCount >= 2, "short text previews promptly");

    yield "a".repeat(48 * 1024);
    t.mock.timers.tick(300);
    const longStartCount = preview.length;
    for (let i = 0; i < 10; i++) {
      t.mock.timers.tick(10);
      yield ".";
    }
    assert.equal(preview.length, longStartCount);
    t.mock.timers.tick(160);
    assert.equal(preview.length, longStartCount + 1);
    assert.ok(preview.at(-1).endsWith(".........."));
    countAfterBurst = preview.length;
  }

  await renderSummaryStream(chunks(), (text) => preview.push(text));
  assert.equal(preview.length, countAfterBurst + 1);
});

test("completion renders the full cleaned summary immediately and cancels the preview", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const renders = [];
  async function* chunks() {
    yield "  ";
    t.mock.timers.tick(500);
    assert.deepEqual(renders, []);
    yield "## Summary\n";
    yield "**Complete**";
  }

  const result = await renderSummaryStream(chunks(), (text) =>
    renders.push(text),
  );
  assert.equal(result, "**Complete**");
  t.mock.timers.tick(500);
  assert.deepEqual(renders, [result]);
});

test("a rejected stream cannot redraw over the error or a later attempt", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const renders = [];
  const error = new Error("stream interrupted");
  async function* chunks() {
    yield "Incomplete";
    throw error;
  }

  await assert.rejects(
    renderSummaryStream(chunks(), (text) => renders.push(text)),
    error,
  );
  t.mock.timers.tick(500);
  assert.deepEqual(renders, []);
});

test("partial and unclosed reasoning blocks do not flash in stream previews", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const renders = [];
  async function* chunks() {
    yield "<";
    t.mock.timers.tick(50);
    yield "t";
    t.mock.timers.tick(50);
    yield "hink>Internal reasoning";
    t.mock.timers.tick(50);
    assert.deepEqual(renders, []);
    yield "</think>\n\n## Summary\n";
    t.mock.timers.tick(50);
    assert.deepEqual(renders, []);
    yield "- Final bullet";
    t.mock.timers.tick(50);
  }

  const result = await renderSummaryStream(chunks(), (text) =>
    renders.push(text),
  );
  assert.equal(result, "- Final bullet");
  assert.deepEqual(renders, ["- Final bullet", "- Final bullet"]);
});

test("a stream containing only reasoning renders empty at completion without preview flashes", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const renders = [];
  async function* chunks() {
    yield "<think>Only thoughts";
    t.mock.timers.tick(50);
    assert.deepEqual(renders, []);
  }

  const result = await renderSummaryStream(chunks(), (text) =>
    renders.push(text),
  );
  assert.equal(result, "");
  assert.deepEqual(renders, [""]);
});

test("consumeAnswerStream strips leading reasoning while streaming and treats reasoning-only as empty", async () => {
  const { cleanModelOutput } = await import("../../lib/util/markdown.js");
  const app = readSource("../../ui/app.js", import.meta.url);
  const start = app.indexOf("async function consumeAnswerStream(");
  const end = app.indexOf("async function submitQuestion(", start);
  assert.ok(start >= 0 && end > start);

  const answerBox = { textContent: "Thinking..." };
  const observedTexts = [];
  const markdownCalls = [];
  const errorCalls = [];
  const savedStates = [];
  let copyHidden = true;

  const context = {
    answerBox,
    cleanModelOutput,
    linkifyTimestamps: (text) => text,
    setMarkdownHtml: (_el, text) => markdownCalls.push(text),
    renderError: (_el, msg) => errorCalls.push(msg),
    EMPTY_ANSWER_MESSAGE: "No answer came back.",
    currentAnswerText: "",
    askHistory: [],
    MAX_HISTORY_TURNS: 4,
    copyAnswerBtn: {
      classList: {
        toggle: (_cls, hidden) => {
          copyHidden = hidden;
        },
      },
    },
    announce() {},
    t: (k) => k,
    saveViewState: async (_tabId, state) => savedStates.push(state),
    saveViewStateIfSubviewMatches: async (_tabId, _subview, state) =>
      savedStates.push(state),
  };

  Object.defineProperty(answerBox, "textContent", {
    get: () => observedTexts.at(-1) ?? "Thinking...",
    set: (val) => {
      observedTexts.push(val);
    },
  });

  const consumeAnswer = runInNewContext(
    app.slice(start, end) + "\nconsumeAnswerStream",
    context,
  );

  async function* reasoningAndAnswer() {
    yield "<th";
    yield "ink>Hidden";
    yield "</think>\nVisible ";
    yield "answer";
  }

  const out = await consumeAnswer(reasoningAndAnswer(), {
    tab: { id: 1, url: "https://example.com" },
    question: "What?",
  });
  assert.equal(out, "Visible answer");
  assert.ok(
    observedTexts.every(
      (txt) => !txt.includes("<th") && !txt.includes("Hidden"),
    ),
    `raw reasoning leaked during stream: ${JSON.stringify(observedTexts)}`,
  );
  assert.deepEqual(markdownCalls, ["Visible answer"]);
  assert.equal(copyHidden, false);
  assert.equal(savedStates.at(-1).answerText, "Visible answer");

  observedTexts.length = 0;
  markdownCalls.length = 0;
  errorCalls.length = 0;

  async function* onlyReasoning() {
    yield "<think>Only thinking";
  }

  const emptyOut = await consumeAnswer(onlyReasoning(), {
    tab: { id: 1, url: "https://example.com" },
    question: "What?",
  });
  assert.equal(emptyOut, "");
  assert.deepEqual(observedTexts, []);
  assert.deepEqual(markdownCalls, []);
  assert.deepEqual(errorCalls, ["No answer came back."]);
  assert.equal(copyHidden, true);
});

test("switching tabs with a preview queued preserves the new tab's summary", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const app = readSource("../../ui/app.js", import.meta.url);
  const start = app.indexOf("async function consumeSummaryStream(");
  const end = app.indexOf("async function extractAndCopyPage()", start);
  const stateStart = app.indexOf("function buildSummaryCompletedState(");
  const stateEnd = app.indexOf("// Single writer", stateStart);
  assert.ok(
    start >= 0 && end > start && stateStart >= 0 && stateEnd > stateStart,
  );
  let activeTabId = 1;
  const summaryText = { text: "" };
  const saved = [];
  const context = {
    summaryText,
    renderSummaryStream,
    setMarkdownHtml: (element, text) => {
      element.text = text;
    },
    currentPageData: { type: "article" },
    currentSummaryLanguage: "en",
    currentTranslationEngine: "off",
    timeSavedInputsFor: ({ type }) => ({ type }),
    saveSummaryViewState: async (tabId, jobId, state) => {
      saved.push({ tabId, jobId, state });
    },
  };
  const consume = runInNewContext(
    app.slice(stateStart, stateEnd) +
      app.slice(start, end) +
      "\nconsumeSummaryStream",
    context,
  );
  const original = "Tab A summary. ".repeat(4_000);
  async function* chunks() {
    yield original;
    t.mock.timers.tick(50);
    activeTabId = 2;
    context.currentPageData = { type: "selection", content: "Tab B selection" };
    context.currentSummaryLanguage = "es";
    summaryText.text = "Tab B saved summary";
    t.mock.timers.tick(200);
    assert.equal(summaryText.text, "Tab B saved summary");
    yield "Done";
  }

  await consume(chunks(), {
    tab: { id: 1 },
    jobId: "tab-a",
    isCurrent: () => activeTabId === 1,
    pageContext: {
      pageData: { type: "article" },
      language: "en",
      translationEngine: "off",
    },
  });
  assert.equal(summaryText.text, "Tab B saved summary");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].tabId, 1);
  assert.equal(saved[0].jobId, "tab-a");
  assert.equal(saved[0].state.summaryText, original + "Done");
  assert.equal(saved[0].state.timeSaved.type, "article");
  assert.equal(saved[0].state.summaryLanguage, "en");
  assert.equal(saved[0].state.isSelection, false);
});

test("a job that lost the view before streaming still saves and can repaint", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const app = readSource("../../ui/app.js", import.meta.url);
  const start = app.indexOf("async function consumeSummaryStream(");
  const end = app.indexOf("async function extractAndCopyPage()", start);
  const stateStart = app.indexOf("function buildSummaryCompletedState(");
  const stateEnd = app.indexOf("// Single writer", stateStart);
  assert.ok(
    start >= 0 && end > start && stateStart >= 0 && stateEnd > stateStart,
  );
  let activeTabId = 2; // switched away before the stream started
  const summaryText = { text: "Tab B view" };
  const saved = [];
  const context = {
    summaryText,
    renderSummaryStream,
    setMarkdownHtml: (element, text) => {
      element.text = text;
    },
    currentPageData: { type: "selection", content: "Tab B selection" },
    currentSummaryLanguage: "es",
    currentTranslationEngine: "off",
    currentSummaryText: "",
    currentPromptsCacheKey: null,
    clearAskHistory() {},
    makeSummaryPassagesFocusable() {},
    showSummaryContext() {},
    setSummaryCopyButtonsVisible() {},
    updateResummarizeHint() {},
    updateTimeSavedBadge() {},
    setSuggestedQuestionsLoading() {},
    setSuggestedQuestions() {},
    chrome: { storage: { local: { get: async () => ({}) } } },
    timeSavedInputsFor: ({ type }) => ({ type }),
    saveSummaryViewState: async (tabId, jobId, state) => {
      saved.push({ tabId, jobId, state });
    },
  };
  const consume = runInNewContext(
    app.slice(stateStart, stateEnd) +
      app.slice(start, end) +
      "\nconsumeSummaryStream",
    context,
  );

  async function* chunks() {
    yield "Tab A summary.";
    t.mock.timers.tick(50);
    assert.equal(summaryText.text, "Tab B view");
    activeTabId = 1; // came back mid-stream
    yield " More.";
    t.mock.timers.tick(50);
  }

  await consume(chunks(), {
    tab: { id: 1 },
    jobId: "tab-a",
    isCurrent: () => activeTabId === 1,
    pageContext: {
      pageData: { type: "article" },
      language: "en",
      translationEngine: "off",
    },
  });
  assert.equal(summaryText.text, "Tab A summary. More.");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].tabId, 1);
  assert.equal(saved[0].jobId, "tab-a");
  assert.equal(saved[0].state.summaryText, "Tab A summary. More.");
  assert.equal(saved[0].state.timeSaved.type, "article");
  assert.equal(saved[0].state.summaryLanguage, "en");
  assert.equal(saved[0].state.isSelection, false);
});
