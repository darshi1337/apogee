import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFollowupContext,
  resolveAskPageData,
} from "../../lib/summarize/askContext.js";

test("resolveAskPageData preserves summarized YouTube video context over tab re-extraction (#915)", async () => {
  const videoPageData = {
    title: "System Design Lecture",
    url: "https://www.youtube.com/watch?v=abc123",
    type: "youtube",
    content: "[0:00] Welcome to the lecture on distributed caching.",
  };

  let getPageDataCalls = 0;
  const resolved = await resolveAskPageData({
    tab: { id: 1, title: "Other Tab", url: "https://example.com" },
    currentPageData: videoPageData,
    currentSummaryText: "The lecture covers distributed caching.",
    getPageDataFn: async () => {
      getPageDataCalls++;
      return {
        title: "Other Tab",
        url: "https://example.com",
        content: "Unrelated",
      };
    },
  });

  assert.equal(getPageDataCalls, 0);
  assert.deepEqual(resolved, videoPageData);
});

test("buildFollowupContext includes stored summary, multi-turn Q&A history, and source transcript (#915)", () => {
  const context = buildFollowupContext({
    sourceContent: "[0:00] Distributed caching reduces latency.",
    currentSummaryText: "Summary: Distributed caching improves latency.",
    conversationHistory: [
      { question: "What is the main topic?", answer: "Distributed caching." },
    ],
  });

  assert.match(
    context,
    /## Summary\nSummary: Distributed caching improves latency\./,
  );
  assert.match(
    context,
    /## Previous Q&A\nQ: What is the main topic\?\nA: Distributed caching\./,
  );
  assert.match(
    context,
    /## Source Content\n\[0:00\] Distributed caching reduces latency\./,
  );
});
