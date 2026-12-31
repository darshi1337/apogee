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

test("a comma in a title line does not decide the table's delimiter (#984)", () => {
  const expected = table(
    "Table: 2 rows, 3 columns.",
    "Sales report, Q1",
    "| Product | Units | Region |",
    "| --- | --- | --- |",
    "| Tea | 12 | East |",
    "| Coffee | 14 | West |",
  );
  for (const title of ["Sales report, Q1", "Sales report, Q1, draft, final"]) {
    assert.equal(
      convert(`${title}\nProduct;Units;Region\nTea;12;East\nCoffee;14;West\n`)
        .text,
      expected.replace("Sales report, Q1", title),
      title,
    );
  }
  assert.equal(
    convert(
      "Sales report, Q1\n\nProduct;Units;Region\nTea;12;East\nCoffee;14;West\n",
    ).text,
    expected,
  );
  assert.equal(
    convert(
      "Sales report; Q1\nProduct,Units,Region\nTea,12,East\nCoffee,14,West\n",
    ).text,
    table(
      "Table: 2 rows, 3 columns.",
      "Sales report; Q1",
      "| Product | Units | Region |",
      "| --- | --- | --- |",
      "| Tea | 12 | East |",
      "| Coffee | 14 | West |",
    ),
  );
  assert.match(
    convert(
      "Sales report, Q1\nProduct,Units,Region\nTea,12,East\nCoffee,14,West\n",
    ).text,
    /^Table: 3 rows, 3 columns\..*\n\| Tea \| 12 \| East \|/s,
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

const comma = (lines) =>
  tableToText(lines.join("\n"), { delimiter: ",", maxChars: 5000 }).text;

test("a file without a header row keeps every row as data (#916)", () => {
  for (const lines of [
    [
      "2026-01-01 10:00:00,INFO,started",
      "2026-01-01 10:00:01,WARN,slow disk",
      "2026-01-01T10:00:02Z,INFO,retry",
      "01/01/2026 10:00,INFO,done",
    ],
    ["1,Ann,30", "2,Bob,41", "3,Cy,29", "4,Di,50"],
    ["5.1,3.5,setosa", "4.9,3,setosa", "4.7,3.2,setosa", "4.6,3.1,setosa"],
    ["1", "2", "3", "4"],
  ]) {
    const text = comma(lines);
    const columns = lines[0].split(",").length;
    const names = Array.from({ length: columns }, (_, i) => `Column ${i + 1}`);
    assert.deepEqual(
      text.split("\n"),
      [
        `Table: 4 rows, ${columns} columns, no header row.`,
        `| ${names.join(" | ")} |`,
        `| ${names.map(() => "---").join(" | ")} |`,
        ...lines.map((line) => `| ${line.split(",").join(" | ")} |`),
      ],
      lines[0],
    );
  }
  assert.match(
    comma(["Account,12345", "1,Ann,30", "2,Bob,41", "3,Cy,29", "4,Di,50"]),
    /^Table: 4 rows, 3 columns, no header row\.\nAccount 12345\n\| Column 1 /,
  );
});

test("a header that only might be data stays the header (#916)", () => {
  for (const [header, ...rows] of [
    ["region,2021,2022", "North,1,2", "South,3,4", "East,5,6"],
    ["store,101,205", "a,1,2", "b,3,4", "c,5,6"],
    ["sample,400.5,401.0", "a,1,2", "b,3,4", "c,5,6"],
    ["metric,0.25,0.5", "a,1,2", "b,3,4", "c,5,6"],
    ["name,city", "Ann,Pune", "Bob,Pune", "Cy,Pune"],
    ["0,1,2", "1,5,6", "2,7,8", "3,9,9"],
    ["name,qty", "nut,1", "bolt,2", "name,qty", "cog,3", "name,qty"],
    [",a,b", "0,1,2", "1,3,4", "2,5,6"],
    ["id,name", "1,Ann", "NA,Bob", "3,N/A", "4,Di"],
    ["5,x", "6,x", "7,x"],
  ]) {
    const text = comma([header, ...rows]);
    assert.doesNotMatch(text, /no header row/, header);
    assert.equal(
      text.split("\n")[1],
      `| ${header
        .split(",")
        .map((name, i) => name || `Column ${i + 1}`)
        .join(" | ")} |`,
      header,
    );
  }
});

test("the rows below tell a preamble line from R's header (#916)", () => {
  const typed = [
    "Date,Desc,Amount",
    "1/1/2026,Rent,5",
    "2/1/2026,Food,6",
    "3/1/2026,Gas,7",
  ];
  for (const preamble of ["Name,Acme", "Date,2026-01-01"]) {
    assert.match(
      comma([preamble, ...typed]),
      /\n\| Date \| Desc \| Amount \|\n\| ---/,
      preamble,
    );
  }
  assert.match(
    comma(['"2020","2021"', "r1,1,2", "r2,3,4", "r3,5,6", "r4,7,8"]),
    /^Table: 4 rows, 3 columns\.\n\| Column 1 \| 2020 \| 2021 \|\n/,
  );
  assert.match(
    comma(['"group","val"', "1,a,5", "2,a,6", "3,b,7", "4,b,8"]),
    /^Table: 4 rows, 3 columns\.\n\| Column 1 \| group \| val \|\n/,
  );
});

test("every chunk of a headerless table carries the names and whole rows (#916)", () => {
  const ids = Array.from({ length: 400 }, (_, i) => String(10000 + i));
  const { text, truncated } = convert(
    ids
      .map((id) => `${id},2026-01-02,North,"ok. Ship, fast ${id}-end"`)
      .join("\n"),
  );
  assert.equal(truncated, false);
  const names = "| Column 1 | Column 2 | Column 3 | Column 4 |";
  const chunkers = [
    ...[4000, 6000].map((n) => [n, chunkBySections]),
    [1000, chunkText],
  ];
  for (const [size, chunker] of chunkers) {
    const chunks = chunker(cleanText(text), size);
    assert.ok(chunks.length > 1, `${size}`);
    const seen = [];
    for (const chunk of chunks) {
      assert.ok(chunk.includes(names), `names at ${size}`);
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
