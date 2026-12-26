import test from "node:test";
import assert from "node:assert/strict";

import { tableToText } from "../../lib/extract/tableExtract.js";
import {
  MAX_PASTED_CHARS,
  truncateWithNote,
} from "../../lib/extract/fileLimits.js";
import { cleanText } from "../../lib/summarize/cleaner.js";
import { chunkBySections } from "../../lib/summarize/sections.js";
import { chunkText } from "../../lib/summarize/chunk.js";

const convert = (source, options) =>
  tableToText(source, { maxChars: MAX_PASTED_CHARS, ...options });
const table = (...lines) => lines.join("\n");

test("quoted fields keep delimiters, newlines and doubled quotes (#916)", () => {
  assert.equal(
    convert('a,b,c\r\n"1,5","line one\nline two","say ""hi"""\r\n').text,
    table(
      "Table: 1 rows, 3 columns.",
      "| a | b | c |",
      "| --- | --- | --- |",
      '| 1,5 | line one line two | say "hi" |',
    ),
  );
});

test("BOM, CR line ends and text after a closing quote are handled (#916)", () => {
  assert.equal(
    convert('\uFEFFa,b\r"x"y,5" pipe\r').text,
    table(
      "Table: 1 rows, 2 columns.",
      "| a | b |",
      "| --- | --- |",
      '| xy | 5" pipe |',
    ),
  );
});

test("a quote that never closes is literal from its record on (#916)", () => {
  assert.equal(
    convert('a,b\n1,2\n"oops,3\n4,5\n').text,
    table(
      "Table: 3 rows, 2 columns.",
      "| a | b |",
      "| --- | --- |",
      "| 1 | 2 |",
      '| "oops | 3 |',
      "| 4 | 5 |",
    ),
  );
});

test("the delimiter comes from the file, the extension or a sep= line (#916)", () => {
  const rows = (source, options) =>
    convert(source, options).text.split("\n").slice(1);
  const expected = ["| a | b |", "| --- | --- |", "| 1,5 | 2 |"];
  assert.deepEqual(rows("a;b\n1,5;2\n"), expected);
  assert.deepEqual(rows("a|b\n1,5|2\n"), expected);
  assert.deepEqual(rows("a\tb\n1,5\t2\n", { delimiter: "\t" }), expected);
  assert.deepEqual(rows("sep=;\na;b\n1,5;2\n"), expected);
  // Delimiters inside quotes do not vote, and a tie goes to the comma.
  assert.deepEqual(rows('"x;y;z",b\n1,2\n')[0], "| x;y;z | b |");
  assert.deepEqual(rows("a,b;c\n1,2\n")[0], "| a | b;c |");
});

test("title rows stay above the table and blank rows are skipped (#916)", () => {
  assert.equal(
    convert("Sales export\n\nregion;2025;2026\n ; \nNorth;1;2\n;;\n").text,
    table(
      "Table: 1 rows, 3 columns.",
      "Sales export",
      "| region | 2025 | 2026 |",
      "| --- | --- | --- |",
      "| North | 1 | 2 |",
    ),
  );
});

test("ragged rows are padded or extend the header, pipes are escaped (#916)", () => {
  assert.equal(
    convert("a,b,,\n1\n1,2,x|y,c:\\|\n").text,
    table(
      "Table: 2 rows, 4 columns.",
      "| a | b | Column 3 | Column 4 |",
      "| --- | --- | --- | --- |",
      "| 1 |  |  |  |",
      "| 1 | 2 | x\\|y | c:\\\\\\| |",
    ),
  );
});

test("empty input yields no text (#916)", () => {
  for (const source of ["", "\n\n", ",,,\n ,\n", "\uFEFF"]) {
    assert.deepEqual(convert(source), { text: "", truncated: false }, source);
  }
});

test("a cut source drops its last record and says so (#916)", () => {
  const { text, truncated } = convert("a,b\n1,2\n3,4\n5,", {
    sourceTruncated: true,
  });
  assert.equal(truncated, true);
  assert.match(text, /^Table: at least 2 rows/);
  assert.doesNotMatch(text, /\| 5 \|/);
  assert.match(text, /\[\.\.\.table truncated: first 2 of at least 2 rows/);
});

test("output stops at whole rows inside the cap, with one note (#916)", () => {
  const source = `id,name\n${Array.from({ length: 500 }, (_, i) => `${i},row ${i}`).join("\n")}`;
  const { text, truncated } = convert(source, { maxChars: 3000 });
  assert.equal(truncated, true);
  assert.ok(text.length <= 3000);
  const shown = Number(text.match(/first (\d+) of 500 rows shown/)[1]);
  const rows = text.split("\n").filter((line) => /^\| \d/.test(line));
  assert.equal(rows.length, shown);
  assert.equal(rows.at(-1), `| ${shown - 1} | row ${shown - 1} |`);
  assert.equal(text.match(/truncated/g).length, 1);
  assert.equal(truncateWithNote(text, 3000, "file").text, text);
});

test("a row too large for the cap falls back to plain truncated text (#916)", () => {
  const { text, truncated } = convert(`a,b\n1,${"x".repeat(5000)}\n`, {
    maxChars: 1000,
  });
  assert.equal(truncated, true);
  assert.ok(text.length <= 1000);
  assert.match(text, /^a,b\n1,xxx/);
});

test("very wide sheets show a bounded number of columns (#916)", () => {
  const { text, truncated } = convert(
    `${Array.from({ length: 300 }, (_, i) => `c${i}`).join(",")}\n1\n`,
  );
  assert.equal(truncated, true);
  assert.match(text, /300 columns \(first 256 shown\)/);
  assert.doesNotMatch(text, /c256/);
});

test("every chunk of a large table carries the header and whole rows (#916)", () => {
  const header = "order_id,order_date,region,product,units,unit_price_usd,note";
  const ids = Array.from({ length: 400 }, (_, i) => String(10000 + i));
  const source = [
    header,
    ...ids.map(
      (id, i) =>
        `${id},2026-01-02,North,Widget-${i % 7},${i % 13},4.50,"ok. Ship, fast ${id}-end"`,
    ),
  ].join("\n");
  const { text, truncated } = convert(source);
  assert.equal(truncated, false);
  const headerRow = `| ${header.split(",").join(" | ")} |`;
  const chunkers = [
    ...[4000, 6000, 24000].map((n) => [n, chunkBySections]),
    [1000, chunkText],
  ];
  for (const [size, chunker] of chunkers) {
    const chunks = chunker(cleanText(text), size);
    assert.ok(chunks.length > 1, `${size}`);
    const seen = [];
    for (const chunk of chunks) {
      assert.ok(chunk.includes(headerRow), `header at ${size}`);
      for (const line of chunk.split("\n")) {
        if (!/^\| \d{5}/.test(line)) continue;
        const id = line.slice(2, 7);
        assert.ok(line.endsWith(`${id}-end |`), `split row at ${size}`);
        seen.push(id);
      }
    }
    assert.deepEqual(seen, ids, `rows at ${size}`);
  }
});

test("rows that can never be shown are still counted", () => {
  const source = `a,b\n${"1,2\n".repeat(1000)}1,2,3\n`;
  const { text, truncated } = tableToText(source, { maxChars: 200 });
  assert.match(text, /^Table: 1001 rows, 3 columns\./);
  assert.match(text, /first \d+ of 1001 rows shown/);
  assert.equal(truncated, true);
});

test("a header beyond the rows that fit falls back to plain text", () => {
  const source = `${"x\n".repeat(100)}a,b\n${"1,2\n".repeat(200)}`;
  const { text, truncated } = tableToText(source, {
    delimiter: ",",
    maxChars: 120,
  });
  assert.match(text, /^x\nx\n/);
  assert.equal(truncated, true);
  assert.ok(text.length <= 120);
});

test("a preamble above the header does not become the header", () => {
  const data = "Date,Desc,Amount,Balance\n1/1,Rent,5,9\n1/2,Food,6,8\n";
  for (const preamble of [
    "Account,12345\nPeriod,2024\n\n",
    "Account,12345,,\nPeriod,2024,,\n,,,\n",
  ]) {
    const { text } = tableToText(preamble + data, {
      delimiter: ",",
      maxChars: 5000,
    });
    assert.match(text, /^Table: 2 rows, 4 columns\.\nAccount 12345\n/);
    assert.match(text, /\n\| Date \| Desc \| Amount \| Balance \|\n\| ---/);
  }
});

test("unnamed row labels do not shift every name by one column", () => {
  const { text } = tableToText('"x","y"\n"r1",1,2\n"r2",3,4\n', {
    delimiter: ",",
    maxChars: 5000,
  });
  assert.match(text, /\| Column 1 \| x \| y \|\n.*\n\| r1 \| 1 \| 2 \|/);
});

test("a header that starts with an empty name stays the header", () => {
  const { text } = tableToText("Title\n,a,b\n0,1,2\n", {
    delimiter: ",",
    maxChars: 5000,
  });
  assert.match(text, /\nTitle\n\| Column 1 \| a \| b \|\n/);
});

test("a two-name line above a three-column table is not the header", () => {
  for (const amount of ["12345", '"$1,234.50"', "-3.5%"]) {
    const { text } = tableToText(
      `Account,${amount}\nDate,Desc,Amount\n1/1,Rent,5\n1/2,Food,6\n`,
      { delimiter: ",", maxChars: 5000 },
    );
    assert.match(text, /\n\| Date \| Desc \| Amount \|\n\| ---/, amount);
  }
});
