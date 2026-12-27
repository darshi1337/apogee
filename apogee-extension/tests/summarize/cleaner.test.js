import test from "node:test";
import assert from "node:assert";
import { cleanText } from "../../lib/summarize/cleaner.js";
import { splitIntoSections } from "../../lib/summarize/sections.js";

test("cleanText passes through already-clean text unchanged", () => {
  const input = "This is a clean summary sentence.";
  assert.strictEqual(cleanText(input), input);

  const multiline = "First paragraph.\n\nSecond paragraph.";
  assert.strictEqual(cleanText(multiline), multiline);
});

test("cleanText handles empty input and whitespace-only strings", () => {
  assert.strictEqual(cleanText(""), "");
  assert.strictEqual(cleanText("   \t   "), "");
  assert.strictEqual(cleanText("\n  \n\t  \n"), "");
});

test("cleanText collapses multiple inline spaces and tabs", () => {
  const input = "This   has    extra \t  spaces.";
  assert.strictEqual(cleanText(input), "This has extra spaces.");
});

test("cleanText trims whitespace per line", () => {
  const input = "  Line one  \n  Line two  ";
  assert.strictEqual(cleanText(input), "Line one\nLine two");
});

test("cleanText collapses excessive newlines down to double newlines", () => {
  const input = "Header\n\n\n\nBody paragraph 1\n\n\nBody paragraph 2";
  assert.strictEqual(
    cleanText(input),
    "Header\n\nBody paragraph 1\n\nBody paragraph 2",
  );
});

test("cleanText trims overall leading and trailing whitespace", () => {
  const input = "\n\n  \n  Clean text here.  \n\n  ";
  assert.strictEqual(cleanText(input), "Clean text here.");
});

test("cleanText preserves empty cells in tab-separated tables and avoids false headings", () => {
  const table =
    "id\tname\tphone\tcity\n" +
    "1\tAnn Marie\t\tNew York\n" +
    "2\tBob Lee\t555 0100\tLos Angeles";

  const cleaned = cleanText(table);
  assert.strictEqual(
    cleaned,
    [
      "| id | name | phone | city |",
      "| --- | --- | --- | --- |",
      "| 1 | Ann Marie |  | New York |",
      "| 2 | Bob Lee | 555 0100 | Los Angeles |",
    ].join("\n"),
  );
  assert.strictEqual(splitIntoSections(cleaned), null);
});

test("cleanText escapes backslashes and pipes inside TSV cells", () => {
  const table = "path\tnote\nC:\\dir\\\ta|b";
  assert.strictEqual(
    cleanText(table),
    ["| path | note |", "| --- | --- |", "| C:\\\\dir\\\\ | a\\|b |"].join(
      "\n",
    ),
  );
});

test("cleanText does not convert tab-indented lines into a Markdown table", () => {
  const code = "\tconst a = 1;\n\tconst b = 2;";
  assert.strictEqual(cleanText(code), "const a = 1;\nconst b = 2;");
});

test("cleanText keeps TSV tables with empty leading cells when other rows have internal tabs", () => {
  const table = "name\tvalue\n\t10\nalpha\t20";
  assert.strictEqual(
    cleanText(table),
    ["| name | value |", "| --- | --- |", "|  | 10 |", "| alpha | 20 |"].join(
      "\n",
    ),
  );
});
