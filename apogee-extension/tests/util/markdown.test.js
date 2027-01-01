import test from "node:test";
import assert from "node:assert";

import {
  cleanModelOutput,
  escapeHtml,
  isSafeMarkdownHref,
  renderMarkdown,
  renderStoredSummaryMarkdown,
  resolveNavigableHttpUrl,
  sanitizeMarkdownHtml,
  setLinkifyOriginFromUrl,
  setLinkifyPageHostForTests,
  stripEchoedFences,
  stripLeadingReasoning,
  stripLeadingSummaryHeading,
} from "../../lib/util/markdown.js";

function resetLinkify() {
  setLinkifyPageHostForTests(null);
}

test("javascript: and data: URLs are never linkified (#187)", () => {
  resetLinkify();
  for (const src of [
    "[click](javascript:alert(1))",
    "[click](JaVaScRiPt:alert(1))",
    "[click](data:text/html,<script>alert(1)</script>)",
    "[click](vbscript:msgbox(1))",
    "[click](blob:https://example.com/uuid)",
  ]) {
    const html = renderMarkdown(src);
    assert.ok(!html.includes("<a"), `must not linkify: ${src}`);
    assert.ok(!html.includes("href="), `no href sink: ${src}`);
  }
});

test("raw HTML and unclosed tags are escaped, not sunk (#187)", () => {
  resetLinkify();
  const html = renderMarkdown(
    '<img src=x onerror=alert(1)>\n<script>alert(2)</script>\n<div onclick="evil()">hi',
  );
  assert.ok(!html.includes("<img"), "img tag must be escaped");
  assert.ok(!html.includes("<script"), "script tag must be escaped");
  assert.ok(!html.includes("<div"), "div tag must be escaped");
  assert.ok(
    html.includes("&lt;img src=x onerror=alert(1)&gt;"),
    "payload survives only as escaped text",
  );
  assert.ok(html.includes("&lt;img"), "escaped tag should render as text");
});

test("attribute breakout via quotes in link URLs is rejected (#187)", () => {
  resetLinkify();
  const html = renderMarkdown(
    '[x](https://www.youtube.com/"onmouseover="alert(1))',
  );
  assert.ok(!html.includes("<a"), "quoted href must not become a link");
  assert.ok(!html.includes('onmouseover="'), "breakout must not survive");
});

test("private-use placeholder marks in input cannot inject links (#187)", () => {
  resetLinkify();
  const html = renderMarkdown(
    "\uE0000\uE000\n[real](https://www.youtube.com/watch?v=dQw4w9WgXcQ)",
  );
  assert.ok(!html.includes("undefined"), "missing link index leaked undefined");
  assert.ok(html.includes("<a href="), "genuine link still renders");
});

test("ascii link tokens in input cannot hijack real links (#294)", () => {
  resetLinkify();
  const html = renderMarkdown(
    "@@APOGEE-LINK-0@@\n[real](https://www.youtube.com/watch?v=dQw4w9WgXcQ)",
  );
  assert.ok(html.includes("<a href="), "genuine link still renders");
  assert.ok(
    !html.includes("@@APOGEE-LINK-"),
    "typed token is stripped, never expanded",
  );
  assert.ok(
    (html.match(/<a href=/g) || []).length === 1,
    "exactly one link renders",
  );
});

test("literal PUA marks are stripped, not expanded (#294)", () => {
  resetLinkify();
  const html = renderMarkdown("a\uE000b");
  assert.ok(!html.includes("\uE000"), "raw PUA mark is stripped");
  assert.ok(html.includes("ab"), "surrounding text survives");
});

test("linkify allow-list: same-origin and youtube/bilibili only (#187)", () => {
  resetLinkify();
  setLinkifyOriginFromUrl("https://example.com/article");
  assert.ok(
    renderMarkdown("[a](https://example.com/other)").includes("<a href="),
    "same-origin links render",
  );
  assert.ok(
    renderMarkdown("[a](https://evil.example.net/x)").includes("<a href=") ===
      false,
    "cross-origin links are stripped to label text",
  );
  resetLinkify();
  assert.ok(
    renderMarkdown("[a](https://www.youtube.com/watch?v=1)").includes(
      "<a href=",
    ),
    "youtube links always render",
  );
  assert.ok(
    renderMarkdown("[a](https://www.bilibili.com/video/BV1xx411c7mD)").includes(
      "<a href=",
    ),
    "bilibili links always render",
  );
});

test("stored summaries strip same-origin links (cached-summary path, #187)", () => {
  setLinkifyOriginFromUrl("https://example.com/article");
  const html = renderStoredSummaryMarkdown(
    "[a](https://example.com/other)\n[b](https://www.youtube.com/watch?v=1)",
  );
  resetLinkify();
  assert.ok(
    !html.includes('https://example.com/other">'),
    "stored same-origin link must be stripped",
  );
  assert.ok(
    !html.includes("<a href="),
    "stored summaries linkify nothing: always-linkify hosts stay plain text (#212)",
  );
  assert.ok(html.includes("a"), "link label text survives");
  assert.ok(html.includes("b"), "youtube link label text survives");
});

test("stored summaries never linkify youtube/bilibili, live summaries still do (#212)", () => {
  resetLinkify();
  const stored = renderStoredSummaryMarkdown(
    "[v](https://www.youtube.com/watch?v=1)\n[b](https://www.bilibili.com/video/BV1xx411c7mD)",
  );
  assert.ok(!stored.includes("<a href="), "no clickable links in stored view");
  assert.ok(
    stored.includes("https://www.youtube.com/watch?v=1") === false,
    "stored youtube href must not survive as a link target",
  );
  const live = renderMarkdown(
    "[v](https://www.youtube.com/watch?v=1)\n[b](https://www.bilibili.com/video/BV1xx411c7mD)",
  );
  assert.ok(
    live.includes('href="https://www.youtube.com/watch?v=1"'),
    "live youtube links still render",
  );
  assert.ok(
    live.includes('href="https://www.bilibili.com/video/BV1xx411c7mD"'),
    "live bilibili links still render",
  );
});

test("sanitizer is fail-closed for tags and attributes (#187)", () => {
  assert.strictEqual(
    sanitizeMarkdownHtml("<script>alert(1)</script><p>hi</p>"),
    "&lt;script&gt;alert(1)&lt;/script&gt;<p>hi</p>",
  );
  const jsLink = sanitizeMarkdownHtml('<a href="javascript:alert(1)">x</a>');
  assert.ok(!jsLink.includes("<a"), "javascript: href must be dropped");
  assert.ok(jsLink.includes("x"), "link text survives as text");
  const evilAttr = sanitizeMarkdownHtml(
    '<a href="https://www.youtube.com/watch?v=1" onclick="evil()" style="color:red">x</a>',
  );
  assert.ok(!evilAttr.includes("onclick"), "event handlers stripped");
  assert.ok(!evilAttr.includes("style"), "style stripped");
  assert.ok(
    evilAttr.includes('href="https://www.youtube.com/watch?v=1"'),
    "safe href kept",
  );
  assert.ok(
    sanitizeMarkdownHtml('<p class="x" id="y">hi</p>') === "<p>hi</p>",
    "non-anchor attributes stripped",
  );
});

test("legit formatting still renders (no over-sanitizing, #187)", () => {
  resetLinkify();
  const html = renderMarkdown(
    "# Title\n\n**bold** and *italic* and `code`\n\n- one\n- two\n\n1. first\n2. second",
  );
  for (const tag of ["<h1>", "<strong>", "<em>", "<code>", "<ul>", "<ol>"]) {
    assert.ok(html.includes(tag), `expected ${tag} in output`);
  }
  assert.strictEqual(escapeHtml("<&\"'>"), "&lt;&amp;&quot;&#39;&gt;");
});

test("isSafeMarkdownHref rejects encoded breakouts and non-http schemes (#187)", () => {
  assert.strictEqual(isSafeMarkdownHref("https://www.youtube.com/x"), true);
  assert.strictEqual(isSafeMarkdownHref("javascript:alert(1)"), false);
  assert.strictEqual(isSafeMarkdownHref("https://x/&quot;evil"), false);
  assert.strictEqual(isSafeMarkdownHref("https://x/a b"), false);
  assert.strictEqual(isSafeMarkdownHref("https://x/<script>"), false);
  assert.strictEqual(isSafeMarkdownHref("not a url"), false);
});

test("resolveNavigableHttpUrl rejects javascript:/data: hrefs before navigation (#266)", () => {
  const page = "https://example.com/article";
  for (const href of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "  javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "DATA:text/html,hi",
    "vbscript:msgbox(1)",
    "blob:https://example.com/uuid",
    "file:///etc/passwd",
  ]) {
    assert.strictEqual(
      resolveNavigableHttpUrl(href, page),
      null,
      `must not navigate: ${JSON.stringify(href)}`,
    );
  }
});

test("resolveNavigableHttpUrl allows http(s) and resolves same-page links (#266)", () => {
  const page = "https://example.com/article";
  assert.strictEqual(
    resolveNavigableHttpUrl("https://other.example/x", page),
    "https://other.example/x",
  );
  assert.strictEqual(
    resolveNavigableHttpUrl("http://other.example/x", page),
    "http://other.example/x",
  );
  assert.strictEqual(
    resolveNavigableHttpUrl("/docs/y", page),
    "https://example.com/docs/y",
  );
  // A non-http(s) base (e.g. the extension popup page) cannot bless a
  // relative href into a navigation.
  assert.strictEqual(
    resolveNavigableHttpUrl("/docs/y", "chrome-extension://id/popup.html"),
    null,
  );
  assert.strictEqual(resolveNavigableHttpUrl("", page), null);
  assert.strictEqual(resolveNavigableHttpUrl(null, page), null);
  assert.strictEqual(resolveNavigableHttpUrl("https://", page), null);
});

test("stripLeadingSummaryHeading drops a redundant model-emitted heading", () => {
  assert.strictEqual(
    stripLeadingSummaryHeading("## Summary\nNeanderthals made fat."),
    "Neanderthals made fat.",
  );
  assert.strictEqual(
    stripLeadingSummaryHeading("**Summary**\nNeanderthals made fat."),
    "Neanderthals made fat.",
  );
  assert.strictEqual(
    stripLeadingSummaryHeading("Summary:\nNeanderthals made fat."),
    "Neanderthals made fat.",
  );
  assert.strictEqual(
    stripLeadingSummaryHeading("Summary\nNeanderthals made fat."),
    "Neanderthals made fat.",
  );
  assert.strictEqual(
    stripLeadingSummaryHeading("\n\n# Summary\nNeanderthals made fat."),
    "Neanderthals made fat.",
  );
});

test("stripLeadingSummaryHeading keeps body text starting with the word", () => {
  assert.strictEqual(
    stripLeadingSummaryHeading("Summary of findings shows planning."),
    "Summary of findings shows planning.",
  );
  assert.strictEqual(
    stripLeadingSummaryHeading("- First point\n- Second point"),
    "- First point\n- Second point",
  );
  assert.strictEqual(stripLeadingSummaryHeading(""), "");
});

test("stripEchoedFences removes fence markers from model output", () => {
  assert.strictEqual(
    stripEchoedFences("<<<APOGEE_CONTENT\nHello\nAPOGEE_CONTENT>>>"),
    "\nHello\n",
  );
  assert.strictEqual(
    stripEchoedFences("<<<APOGEE_CONTENTHello APOGEE_CONTENT>>>"),
    "Hello ",
  );
  assert.strictEqual(stripEchoedFences("No fences here."), "No fences here.");
  assert.strictEqual(stripEchoedFences(""), "");
  assert.strictEqual(stripEchoedFences(null), "");
  assert.strictEqual(stripEchoedFences(undefined), "");
});

test("cleanModelOutput strips leading closed and multiple reasoning blocks", () => {
  assert.strictEqual(
    cleanModelOutput("<think>\nStep 1\nStep 2\n</think>\n\n- Key point"),
    "- Key point",
  );
  assert.strictEqual(
    cleanModelOutput(
      "<think>First</think>\n\n<THINK>Second</THINK>\nFinal summary.",
    ),
    "Final summary.",
  );
});

test("cleanModelOutput strips unclosed reasoning blocks and partial opening tags", () => {
  assert.strictEqual(cleanModelOutput("<think>still thinking..."), "");
  assert.strictEqual(
    cleanModelOutput("<think>done</think>\n<think>still thinking..."),
    "",
  );
  for (const partial of [
    "<",
    "  \n<t",
    "<th",
    "<thi",
    "<thin",
    "<think",
    "<think>ok</think>\n<thi",
  ]) {
    assert.strictEqual(
      cleanModelOutput(partial),
      "",
      `expected empty for partial ${JSON.stringify(partial)}`,
    );
  }
  assert.strictEqual(
    cleanModelOutput("<table>cell</table>"),
    "<table>cell</table>",
  );
  assert.strictEqual(
    cleanModelOutput("<thought>kept</thought>"),
    "<thought>kept</thought>",
  );
});

test("cleanModelOutput handles mixed-case reasoning tags", () => {
  assert.strictEqual(
    cleanModelOutput("<Think>Internal</tHiNk>\nVisible text"),
    "Visible text",
  );
  assert.strictEqual(cleanModelOutput("<THINK>unclosed"), "");
  assert.strictEqual(cleanModelOutput("<ThI"), "");
});

test("cleanModelOutput strips reasoning before a Summary heading or echoed fences", () => {
  assert.strictEqual(
    cleanModelOutput("<think>plan</think>\n## Summary\n- Bullet"),
    "- Bullet",
  );
  assert.strictEqual(
    cleanModelOutput(
      "<<<APOGEE_CONTENT\n<think>plan</think>\n## Summary\n- Bullet\nAPOGEE_CONTENT>>>",
    ),
    "- Bullet\n",
  );
  assert.strictEqual(
    cleanModelOutput(
      "<think>plan</think>\n<<<APOGEE_CONTENT\n- Bullet\nAPOGEE_CONTENT>>>",
    ),
    "- Bullet\n",
  );
});

test("cleanModelOutput preserves reasoning-like tags in the middle of the answer", () => {
  const midAnswer =
    "The guide explains `<think>` tags.\n\n<think>example block</think>\n\nEnd.";
  assert.strictEqual(cleanModelOutput(midAnswer), midAnswer);
  assert.strictEqual(
    cleanModelOutput(`<think>internal</think>\n${midAnswer}`),
    midAnswer,
  );
});

test("cleanModelOutput treats reasoning-only output as empty", () => {
  assert.strictEqual(stripLeadingReasoning("<think>only</think>   "), "");
  assert.strictEqual(cleanModelOutput("<think>only</think>"), "");
  assert.strictEqual(cleanModelOutput("  <think>only</think>\n\n"), "");
  assert.strictEqual(cleanModelOutput("<think>only</think>\n## Summary\n"), "");
});
