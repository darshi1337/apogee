import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";

import { readSource } from "../helpers/readSource.js";
import {
  saveViewState,
  saveViewStateIfJobMatches,
  saveViewStateIfSubviewMatches,
  loadViewState,
} from "../../lib/storage/viewState.js";
import { MAX_HISTORY_TURNS } from "../../lib/summarize/askContext.js";

function installFakeStorage(initial = {}) {
  const data = { ...initial };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          if (keys == null) return { ...data };
          if (typeof keys === "string") return { [keys]: data[keys] };
          if (Array.isArray(keys)) {
            const out = {};
            for (const k of keys) out[k] = data[k];
            return out;
          }
          return { ...data };
        },
        set: async (obj) => {
          Object.assign(data, obj);
        },
        remove: async (keys) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
        },
      },
    },
  };
  return data;
}

function loadAppHelpers() {
  const app = readSource("../../ui/app.js", import.meta.url);
  const consumeStart = app.indexOf("async function consumeAnswerStream(");
  const consumeEnd = app.indexOf(
    "async function submitQuestion(",
    consumeStart,
  );
  const clearStart = app.indexOf("async function clearFailedStreamState(");
  const clearEnd = app.indexOf("function showSummaryContext(", clearStart);
  assert.ok(
    consumeStart >= 0 &&
      consumeEnd > consumeStart &&
      clearStart >= 0 &&
      clearEnd > clearStart,
  );

  const answerBox = {
    textContent: "",
    classList: { toggle() {} },
  };
  const context = {
    answerBox,
    copyAnswerBtn: { classList: { toggle() {} } },
    EMPTY_ANSWER_MESSAGE: "No answer",
    currentAnswerText: "",
    askHistory: [],
    MAX_HISTORY_TURNS,
    setMarkdownHtml: (element, text) => {
      element.textContent = text;
    },
    linkifyTimestamps: (text) => text,
    cleanModelOutput: (text) => text,
    renderError: (element, msg) => {
      element.textContent = msg;
    },
    announce() {},
    t: (key) => key,
    saveViewState,
    saveViewStateIfJobMatches,
    saveViewStateIfSubviewMatches,
    loadViewState,
    console,
  };

  return runInNewContext(
    `${app.slice(clearStart, clearEnd)}\n${app.slice(consumeStart, consumeEnd)}\n({ consumeAnswerStream, clearFailedStreamState })`,
    context,
  );
}

test("answer stream finishing after a newer summary started preserves the summary state (#839)", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  const { consumeAnswerStream } = loadAppHelpers();
  const tab = { id: 7, url: "https://example.com/article" };

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "answer",
    url: tab.url,
    streamId: "answer-stream-1",
    question: "Old question?",
    answerText: "",
  });

  async function* answerChunks() {
    yield "Partial ";
    // Side panel starts a summary job on the same tab while the answer streams.
    await saveViewState(tab.id, {
      view: "summaryView",
      subview: "summarizing",
      url: tab.url,
      jobId: "summary-job-1",
      streamId: "summary-stream-1",
      summaryText: "",
    });
    yield "answer";
  }

  await consumeAnswerStream(answerChunks(), {
    tab,
    question: "Old question?",
  });

  const stored = await loadViewState(tab.id);
  assert.equal(stored.subview, "summarizing");
  assert.equal(stored.jobId, "summary-job-1");
  assert.equal(stored.streamId, "summary-stream-1");
  assert.equal(stored.answerText, "");
});

test("answer stream finishing after a newer summary completed preserves the summary state (#839)", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  const { consumeAnswerStream } = loadAppHelpers();
  const tab = { id: 7, url: "https://example.com/article" };

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "answer",
    url: tab.url,
    streamId: "answer-stream-1",
    question: "Old question?",
    answerText: "",
  });

  async function* answerChunks() {
    yield "Partial ";
    await saveViewState(tab.id, {
      view: "summaryView",
      subview: "summary",
      url: tab.url,
      jobId: "summary-job-2",
      streamId: null,
      summaryText: "New summary",
    });
    yield "answer";
  }

  await consumeAnswerStream(answerChunks(), {
    tab,
    question: "Old question?",
  });

  const stored = await loadViewState(tab.id);
  assert.equal(stored.subview, "summary");
  assert.equal(stored.jobId, "summary-job-2");
  assert.equal(stored.summaryText, "New summary");
  assert.equal(stored.streamId, null);
});

test("answer stream finishing while tab is still on answer saves the answer (#839)", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  const { consumeAnswerStream } = loadAppHelpers();
  const tab = { id: 7, url: "https://example.com/article" };

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "answer",
    url: tab.url,
    streamId: "answer-stream-1",
    question: "What is this?",
    answerText: "",
  });

  async function* answerChunks() {
    yield "It is ";
    yield "working.";
  }

  await consumeAnswerStream(answerChunks(), {
    tab,
    question: "What is this?",
  });

  const stored = await loadViewState(tab.id);
  assert.equal(stored.view, "summaryView");
  assert.equal(stored.subview, "answer");
  assert.equal(stored.streamId, null);
  assert.equal(stored.question, "What is this?");
  assert.equal(stored.answerText, "It is working.");
});

test("answer restore error cleanup guards streamId clearing on the answer subview (#839)", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  const { clearFailedStreamState } = loadAppHelpers();
  const tab = { id: 7, url: "https://example.com/article" };

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "summarizing",
    url: tab.url,
    jobId: "summary-job-3",
    streamId: "summary-stream-3",
  });
  await clearFailedStreamState(tab.id, null, "answer");
  assert.equal((await loadViewState(tab.id)).streamId, "summary-stream-3");

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "answer",
    url: tab.url,
    streamId: "answer-stream-3",
  });
  await clearFailedStreamState(tab.id, null, "answer");
  assert.equal((await loadViewState(tab.id)).streamId, null);

  const app = readSource("../../ui/app.js", import.meta.url);
  const answerRestoreStart = app.indexOf('if (state.subview === "answer") {');
  const answerRestoreEnd = app.indexOf(
    'if (state.subview === "answer" && state.question)',
    answerRestoreStart,
  );
  assert.ok(answerRestoreStart >= 0 && answerRestoreEnd > answerRestoreStart);
  const answerRestore = app.slice(answerRestoreStart, answerRestoreEnd);
  assert.match(
    answerRestore,
    /clearFailedStreamState\(tab\.id, null, "answer"/,
  );
  assert.doesNotMatch(
    answerRestore,
    /saveViewState\(tab\.id, \{ streamId: null \}\)/,
  );
});

test("stale answer stream cannot overwrite a newer answer stream (#839)", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  const { consumeAnswerStream } = loadAppHelpers();
  const tab = { id: 7, url: "https://example.com/article" };

  await saveViewState(tab.id, {
    view: "summaryView",
    subview: "answer",
    url: tab.url,
    streamId: "answer-stream-new",
    question: "New question?",
    answerText: "",
  });

  async function* staleChunks() {
    yield "stale answer";
  }

  await consumeAnswerStream(staleChunks(), {
    tab,
    question: "Old question?",
    streamId: "answer-stream-old",
  });

  const afterStale = await loadViewState(tab.id);
  assert.strictEqual(afterStale.streamId, "answer-stream-new");
  assert.strictEqual(afterStale.question, "New question?");

  async function* currentChunks() {
    yield "fresh answer";
  }

  await consumeAnswerStream(currentChunks(), {
    tab,
    question: "New question?",
    streamId: "answer-stream-new",
  });

  const afterCurrent = await loadViewState(tab.id);
  assert.strictEqual(afterCurrent.streamId, null);
  assert.strictEqual(afterCurrent.question, "New question?");
  assert.strictEqual(afterCurrent.answerText, "fresh answer");
});
