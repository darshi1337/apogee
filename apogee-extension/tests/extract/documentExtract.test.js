import test from "node:test";
import assert from "node:assert/strict";

import { extractDocumentText } from "../../lib/extract/documentExtract.js";
import {
  MAX_DOCUMENT_SOURCE_BYTES,
  MAX_PASTED_CHARS,
  truncateWithNote,
} from "../../lib/extract/fileLimits.js";
import { zip } from "../helpers/zip.js";

const extract = (content, extension, maxChars = MAX_PASTED_CHARS) =>
  extractDocumentText(new File([content], `a${extension}`), extension, {
    maxChars,
  });

test("each extension reaches its own reader (#916)", async () => {
  const odt = zip({
    "content.xml": "<office:text><text:p>odt body</text:p></office:text>",
  });
  for (const [extension, content, expected] of [
    [".rtf", "{\\rtf1 rtf {\\b body}}", "rtf body"],
    [".odt", odt, "odt body"],
    [".mdx", "import a from 'b'\n\n<b>mdx</b> body", "mdx body"],
    [".tex", "\\emph{tex} body % no", "tex body"],
    [".csv", "a;b\n1;2\n", "| 1 | 2 |"],
    [".tsv", "a,x\tb\n1,5\t2\n", "| 1,5 | 2 |"],
  ]) {
    const { text, truncated } = await extract(content, extension);
    assert.equal(truncated, false, extension);
    assert.ok(text.endsWith(expected), `${extension}: ${text}`);
  }
});

test("UTF-8, UTF-16 and windows-1252 text decode correctly (#916)", async () => {
  const row = "name,city\nJosé,Zürich €\n";
  const utf16 = Buffer.from(`\uFEFF${row}`, "utf16le");
  for (const content of [
    Buffer.from(row),
    Buffer.from(`\uFEFF${row}`),
    utf16,
    Buffer.from(utf16).swap16(),
    Buffer.from("name,city\nJos\xe9,Z\xfcrich \x80\n", "latin1"),
  ]) {
    const { text } = await extract(content, ".csv");
    assert.match(text, /\| José \| Zürich € \|$/);
  }
});

test("only the head of a large text source is read, with one note (#916)", async () => {
  // Comments vanish, so the output is far below the cap although input was cut.
  const comments = `kept\n${"% comment é\n".repeat(200000)}`;
  assert.ok(Buffer.byteLength(comments) > MAX_DOCUMENT_SOURCE_BYTES);
  const tex = await extract(comments, ".tex");
  assert.equal(tex.truncated, true);
  assert.match(tex.text, /^kept\n\n\[\.\.\.file content truncated/);

  const csv = await extract(`a,b\n${"1,é\n".repeat(600000)}`, ".csv");
  assert.equal(csv.truncated, true);
  // Still UTF-8 although the cut fell inside a character.
  assert.match(csv.text, /\| 1 \| é \|/);
  assert.match(csv.text, /^Table: at least \d+ rows/);
  assert.equal(csv.text.match(/truncated/g).length, 1);
});

test("output never exceeds the cap and passes the paste cap unchanged (#916)", async () => {
  const words = "word ".repeat(50000);
  for (const [extension, content] of [
    [".rtf", `{\\rtf1 ${words}}`],
    [".mdx", words],
    [".tex", words],
    [".csv", `a,b\n${"word,word\n".repeat(20000)}`],
  ]) {
    const { text, truncated } = await extract(content, extension);
    assert.equal(truncated, true, extension);
    assert.ok(text.length <= MAX_PASTED_CHARS, `${extension} ${text.length}`);
    assert.equal(text.match(/truncated/g).length, 1, extension);
    assert.equal(
      truncateWithNote(text, MAX_PASTED_CHARS, "pasted").text,
      text,
      extension,
    );
  }
});

test("a document with nothing to read yields empty text (#916)", async () => {
  for (const [extension, content] of [
    [".rtf", "{\\rtf1 {\\fonttbl\\f0 A;}}"],
    [".mdx", "{/* only */}"],
    [".tex", "% only"],
    [".csv", ",,\n"],
    [".tsv", ""],
  ]) {
    assert.equal((await extract(content, extension)).text, "", extension);
  }
});

test("binary content under a text extension is rejected", async () => {
  const bytes = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 0, 8, 0]);
  for (const [extension, name] of [
    [".csv", "CSV"],
    [".tsv", "TSV"],
    [".tex", "LaTeX"],
    [".mdx", "MDX"],
  ]) {
    await assert.rejects(
      extractDocumentText(new File([bytes], `x${extension}`), extension, {
        maxChars: 5000,
      }),
      {
        name: "UserFacingError",
        message: `This ${name} file is not readable text. It may be damaged or a different kind of file.`,
      },
    );
  }
});

test("one damaged byte does not turn UTF-8 text into mojibake (#916)", async () => {
  const bytes = new Uint8Array([...Buffer.from("Café 世界 "), 0xff]);
  assert.equal((await extract(bytes, ".mdx")).text, "Café 世界 \ufffd");
});
