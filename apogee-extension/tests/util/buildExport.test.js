import test from "node:test";
import assert from "node:assert";
import { parseHTML } from "linkedom";
import {
  buildExport,
  formatSummariesBulkAsJSON,
  formatSummaryAsJSON,
  markdownToPlainText,
} from "../../lib/util/exportFormat.js";
import { stripMarkers } from "../../lib/util/transcript.js";

const WATCH = "https://www.youtube.com/watch?v=abc&t=12s";

const ITEM = {
  title: "Demo",
  url: "https://e.x/a",
  date: "2026-01-02T03:04:05.000Z",
  model: "m",
  format: "short",
  language: "en",
  summary: `## Key moments\n- [0:12](${WATCH}): **Opens** with snake_case_name`,
  suggestedQuestions: ["q"],
};

const ROWS = [
  { start: "1:05", speaker: "Speaker 1", text: "Hello, world" },
  { start: "", speaker: "", text: 'He said "hi"' },
];

test("JSON stays byte for byte what the old exporters wrote", () => {
  const single = buildExport({ format: "json", items: [ITEM] });
  assert.strictEqual(single.text, formatSummaryAsJSON(ITEM));
  assert.strictEqual(single.mimeType, "application/json");
  const bulk = buildExport({ format: "json", items: [ITEM], batch: true });
  assert.strictEqual(bulk.text, formatSummariesBulkAsJSON([ITEM]));
});

test("markdown carries frontmatter, once for a batch", () => {
  assert.strictEqual(
    buildExport({ format: "md", items: [ITEM], timestamps: false }).text,
    '---\ntitle: "Demo"\nurl: "https://e.x/a"\ndate: "2026-01-02T03:04:05.000Z"\nmodel: "m"\nformat: "short"\nlanguage: "en"\n---\n\n# Demo\n\nSource: https://e.x/a\n\n## Key moments\n- **Opens** with snake_case_name\n',
  );
  const items = [
    { title: "A", summary: "one" },
    { title: "B", summary: "two" },
  ];
  assert.strictEqual(
    buildExport({ format: "md", items, batch: true, date: "d" }).text,
    '---\ntitle: "Apogee summaries"\ndate: "d"\n---\n\n# Apogee summaries\n\n# A\n\none\n\n---\n\n# B\n\ntwo\n',
  );
});

test("plain text drops Markdown and keeps operators and identifiers", () => {
  assert.strictEqual(
    markdownToPlainText(
      `# Head\n- **bold** and *it* and _it_\n[0:12](${WATCH}) see [site](https://e.x)\nsnake_case_name a * b 2*3*4 __init__.py \`a_*b*\``,
    ),
    "Head\n• bold and it and it\n[0:12] see site (https://e.x)\nsnake_case_name a * b 2*3*4 init.py a_*b*",
  );
  assert.strictEqual(
    buildExport({ format: "txt", items: [ITEM] }).text,
    `Demo\n\nSource: https://e.x/a\n\nKey moments\n• [0:12]: Opens with snake_case_name\n`,
  );
});

test("CSV quotes every field and uses the plain text of a summary", () => {
  const items = [{ title: 'a "b"', summary: "- point" }];
  const { text, extension } = buildExport({ format: "csv", items });
  assert.strictEqual(extension, "csv");
  assert.strictEqual(
    text,
    '\uFEFF"title","url","date","model","format","language","summary"\r\n"a ""b""","","","","","","• point"\r\n',
  );
});

test("CSV neutralises formulas but not signed numbers", () => {
  const cell = (title) =>
    buildExport({ format: "csv", items: [{ title, summary: "" }] })
      .text.split("\r\n")[1]
      .split(",")[0];
  for (const hostile of [
    "=1+1",
    "  =cmd|' /C calc'!A0",
    "+HYPERLINK(1)",
    "-2+3",
    "@SUM(A1)",
    "＝1",
    "＋1",
    "－1",
    "＠a",
    "\tx",
    "\rx",
    "\nx",
  ]) {
    assert.ok(cell(hostile).startsWith(`"'`), JSON.stringify(hostile));
  }
  for (const plain of ["-5", "+3.5", "a=1", "5 - 3"]) {
    assert.strictEqual(cell(plain), `"${plain}"`);
  }
});

test("transcript exports honour both options", () => {
  const items = [{ title: "Demo", url: "https://e.x/a", summary: "unused" }];
  const build = (format, options) =>
    buildExport({ format, items, rows: ROWS, ...options }).text;
  assert.strictEqual(
    build("csv"),
    '\uFEFF"start","speaker","text"\r\n"00:01:05","Speaker 1","Hello, world"\r\n"","","He said ""hi"""\r\n',
  );
  assert.strictEqual(
    build("csv", { timestamps: false, speakers: false }),
    '\uFEFF"text"\r\n"Hello, world"\r\n"He said ""hi"""\r\n',
  );
  assert.strictEqual(
    build("txt"),
    'Demo\n\nSource: https://e.x/a\n\n[1:05] Speaker 1: Hello, world\nHe said "hi"\n',
  );
  assert.deepStrictEqual(JSON.parse(build("json", { speakers: false })), {
    title: "Demo",
    url: "https://e.x/a",
    transcript: [
      { start: "1:05", text: "Hello, world" },
      { start: "", text: 'He said "hi"' },
    ],
  });
  assert.strictEqual(
    build("md", { timestamps: false }),
    '---\ntitle: "Demo"\nurl: "https://e.x/a"\n---\n\n# Demo\n\nSource: https://e.x/a\n\nSpeaker 1: Hello, world\n\nHe said "hi"\n',
  );
});

test("a caption cannot plant Markdown in a transcript", () => {
  const rows = [
    {
      start: "",
      speaker: "",
      text: "![x](https://evil.test/p) <img src=x> `c`\n# head\n- item\n1. one",
    },
  ];
  const { text } = buildExport({ format: "md", items: [{}], rows });
  assert.ok(
    text.endsWith(
      "# Transcript\n\n!\\[x\\](https://evil.test/p) \\<img src=x\\> \\`c\\`\n\\# head\n\\- item\n1\\. one\n",
    ),
    text,
  );
});

const HOSTILE = `"></title></style><script>alert(1)</script><img src=x onerror=alert(1)>`;

function assertInert(html) {
  const { document } = parseHTML(html);
  assert.strictEqual(
    document.querySelectorAll("script, img, iframe").length,
    0,
  );
  assert.strictEqual(document.querySelectorAll("style").length, 1);
  assert.strictEqual(document.querySelectorAll("title").length, 1);
  for (const node of document.querySelectorAll("*")) {
    for (const { name, value } of node.attributes) {
      assert.ok(!name.startsWith("on"), name);
      if (name === "href") assert.match(value, /^https?:/);
    }
  }
  return document;
}

test("HTML keeps hostile input inert", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,<script>1</script>",
    `https://e.x/"onmouseover="alert(1)`,
    HOSTILE,
  ]) {
    const item = {
      title: HOSTILE,
      url,
      language: `en" onload="x`,
      summary: `${HOSTILE}\n- [a](javascript:alert(1)) [b](data:text/html,x) [c](https://www.youtube.com/"onclick="x)`,
    };
    for (const stored of [true, false]) {
      const document = assertInert(
        buildExport({ format: "html", items: [{ ...item, stored }] }).text,
      );
      assert.strictEqual(document.querySelector("h1").textContent, HOSTILE);
    }
    assertInert(
      buildExport({
        format: "html",
        items: [item],
        rows: [{ start: HOSTILE, speaker: HOSTILE, text: HOSTILE }],
      }).text,
    );
  }
});

test("HTML is a locked-down standalone page with the on-screen link policy", () => {
  const live = buildExport({ format: "html", items: [ITEM] }).text;
  assert.match(
    live,
    /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">/,
  );
  assert.match(live, /<meta name="referrer" content="no-referrer">/);
  assert.match(live, /<html lang="en" dir="ltr">/);
  assert.match(live, /<li dir="auto"><a href="https:\/\/www\.youtube\.com/);
  assert.match(live, /<a href="https:\/\/e\.x\/a"/);
  const saved = buildExport({
    format: "html",
    items: [{ ...ITEM, stored: true }],
  }).text;
  assert.doesNotMatch(saved, /youtube\.com/);
});

test("HTML direction follows the first letter of the body", () => {
  const page = (summary, language) =>
    buildExport({ format: "html", items: [{ summary, language }] }).text;
  assert.match(
    page(`- [0:12](${WATCH}): "مرحبا"`, "ar"),
    /<html lang="ar" dir="rtl">/,
  );
  assert.match(page("שלום world", "auto"), /<html dir="rtl">/);
  assert.match(page("Hello مرحبا", ""), /<html dir="ltr">/);
  assert.doesNotMatch(page("- a", "ar"), /<(ul|ol) /);
  const batch = buildExport({
    format: "html",
    batch: true,
    items: [
      { summary: "Hello", language: "en" },
      { summary: "مرحبا", language: "ar" },
    ],
  }).text;
  assert.match(batch, /<article dir="rtl" lang="ar">/);
  const transcript = buildExport({
    format: "html",
    items: [{ language: "ar" }],
    rows: ROWS,
  }).text;
  assert.match(transcript, /<html dir="ltr">/);
});

// Each input took seconds to minutes with a backtracking pattern.
test("degenerate text cannot stall the marker and Markdown patterns", () => {
  const off = { timestamps: false, speakers: false };
  const started = performance.now();
  stripMarkers(`(${"[0:01]     ".repeat(10)}x`, off);
  stripMarkers(`a${" ".repeat(50_000)}b`, off);
  markdownToPlainText("[".repeat(50_000));
  markdownToPlainText("**a ".repeat(20_000));
  markdownToPlainText(" __a".repeat(20_000));
  markdownToPlainText("`".repeat(50_000));
  markdownToPlainText("[a](".repeat(12_500));
  assert.ok(performance.now() - started < 1000);
});

test("text that looks like a code placeholder is not turned into one", () => {
  assert.strictEqual(markdownToPlainText("a \uE0005\uE000 `b`"), "a 5 b");
});

const extracted = (summary) => ({ title: "Page", summary, plain: true });

// Through the Markdown renderer this takes seconds.
test("extracted page text reaches HTML without the Markdown renderer", () => {
  const started = performance.now();
  buildExport({ format: "html", items: [extracted("[".repeat(50_000))] });
  const took = performance.now() - started;
  assert.ok(took < 500, `took ${took.toFixed(0)} ms`);
});

test("extracted page text comes out literally in every text format", () => {
  const first =
    "# not a heading\nsnake_case_name\n<b>\n**x**\n[a](https://e.x)\n&lt;i&gt;";
  const second = "    indented **y**\n1. one\n- two";
  const items = [extracted(`${first}\r\n\r\n\r\n${second}`)];
  const out = (format) => buildExport({ format, items }).text;

  const { document } = parseHTML(out("html"));
  assert.deepStrictEqual(
    [...document.querySelectorAll("p.plain")].map((p) => p.textContent),
    [first, second],
  );
  assert.strictEqual(document.querySelectorAll("article *").length, 3);
  assert.match(out("html"), /\.plain \{ white-space: pre-wrap;/);

  assert.ok(out("txt").includes(first) && out("txt").includes(second));
  assert.ok(out("csv").includes(first) && out("csv").includes(second));
  assert.ok(
    out("md").includes(
      "\\# not a heading\nsnake\\_case\\_name\n\\<b\\>\n\\*\\*x\\*\\*\n\\[a\\](https://e.x)\n\\&lt;i\\&gt;",
    ),
  );
  assert.ok(out("md").includes("\nindented \\*\\*y\\*\\*\n1\\. one\n\\- two"));
  assert.strictEqual(JSON.parse(out("json")).summary, items[0].summary);
});

test("a real summary still goes through the Markdown renderer", () => {
  const items = [{ title: "Page", summary: "**x**" }];
  const html = buildExport({ format: "html", items }).text;
  assert.match(html, /<strong>x<\/strong>/);
  assert.doesNotMatch(html, /\.plain/);
});
