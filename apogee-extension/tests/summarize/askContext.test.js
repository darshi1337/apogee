import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFollowupContext,
  resolveAskPageData,
} from "../../lib/summarize/askContext.js";

test("resolveAskPageData preserves summarized video context for the same tab (#915)", async () => {
  for (const type of ["youtube", "bilibili", "media"]) {
    const videoPageData = {
      title: "System Design Lecture",
      url: "https://example.com/watch?v=abc123",
      type,
      content: "[0:00] Welcome to the lecture on distributed caching.",
    };

    let getPageDataCalls = 0;
    const resolved = await resolveAskPageData({
      tab: {
        id: 1,
        title: "System Design Lecture",
        url: "https://example.com/watch?v=abc123",
      },
      currentPageData: videoPageData,
      currentSummaryText: "The lecture covers distributed caching.",
      getPageDataFn: async () => {
        getPageDataCalls++;
        return {
          title: "Other",
          url: "https://example.com/other",
          content: "Unrelated",
        };
      },
    });

    assert.equal(getPageDataCalls, 0, type);
    assert.deepEqual(resolved, videoPageData);
  }
});

test("resolveAskPageData does not leak stale video context after switching tabs", async () => {
  const staleVideo = {
    title: "Old Video",
    url: "https://www.youtube.com/watch?v=old",
    type: "youtube",
    content: "[0:00] Old transcript.",
  };

  let getPageDataCalls = 0;
  const resolved = await resolveAskPageData({
    tab: { id: 2, title: "New Article", url: "https://example.com/article" },
    currentPageData: staleVideo,
    currentSummaryText: "Old summary.",
    getPageDataFn: async () => {
      getPageDataCalls++;
      return {
        title: "New Article",
        url: "https://example.com/article",
        content: "New article body.",
      };
    },
  });

  assert.equal(getPageDataCalls, 1);
  assert.equal(resolved.url, "https://example.com/article");
  assert.equal(resolved.content, "New article body.");

  const unreadable = await resolveAskPageData({
    tab: { id: 3, title: "Blank", url: "https://example.com/blank" },
    currentPageData: staleVideo,
    currentSummaryText: "Old summary.",
    getPageDataFn: async () => {
      throw new Error("cannot read");
    },
  });
  assert.equal(unreadable.url, "https://example.com/blank");
  assert.doesNotMatch(unreadable.content, /Old transcript|Old summary/);
});

test("resolveAskPageData keeps extracted file context regardless of active tab URL", async () => {
  const fileData = {
    title: "report.pdf",
    isExtractedFile: true,
    content: "Quarterly earnings summary.",
  };
  let calls = 0;
  const resolved = await resolveAskPageData({
    tab: { id: 1, title: "Other Tab", url: "https://example.com" },
    currentPageData: fileData,
    currentSummaryText: "Earnings rose.",
    getPageDataFn: async () => {
      calls++;
      return null;
    },
  });
  assert.equal(calls, 0);
  assert.deepEqual(resolved, fileData);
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

test("buildFollowupContext bounds combined context to maxChars", () => {
  const context = buildFollowupContext({
    sourceContent: "S".repeat(5000),
    currentSummaryText: "Brief summary.",
    conversationHistory: [
      { question: "Q1?", answer: "A".repeat(200) },
      { question: "Q2?", answer: "B".repeat(200) },
    ],
    maxChars: 800,
  });

  assert.ok(context.length <= 800, `expected <= 800, got ${context.length}`);
  assert.match(context, /## Summary\nBrief summary\./);
  assert.match(context, /## Previous Q&A/);
  assert.match(context, /\[\.\.\.source truncated\.\.\.\]$/);
});
