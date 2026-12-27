import test from "node:test";
import assert from "node:assert/strict";

import { mdxToText } from "../../lib/extract/mdxExtract.js";

const read = (source, maxChars = 100000) =>
  mdxToText(source, { maxChars }).text;
const lines = (...parts) => parts.join("\n");

test("import and export statements go, prose with those words stays (#916)", () => {
  const prose = [
    "import data from the CSV file into your sheet.",
    "import x, then run it.",
    'import "data.csv" into the sheet.',
    "important, read this first.",
    "export your data as CSV.",
    "export *all* of it.",
    "export default settings are fine.",
  ];
  assert.equal(
    read(
      lines(
        "import Chart from '../Chart'",
        "import {",
        "  a,",
        "  b,",
        '} from "./b";',
        'import "./styles.css"',
        "import * as all from 'all'",
        "import type { T } from './t'",
        "import D, { e } from 'd'",
        "export const meta = {",
        "  title: 'x', // a } brace",
        "}",
        "export const Row = () => <tr>don't</tr>",
        "export const n =",
        "  5",
        "export default Layout",
        "export * from './more'",
        "",
        ...prose,
      ),
    ),
    prose.join("\n"),
  );
});

test("JSX tags and comments go, their children stay (#916)", () => {
  assert.equal(
    read(
      lines(
        '<Callout type="warn" data={{ a: "}>", b: <i/> }}>',
        "Keep **this**.",
        "</Callout>",
        "<>frag</> <br/> <Chart",
        "  height={300}",
        "/>",
        "a < b, x<10, <https://x.example> and <me@x.example> {props.name}{/* gone */}",
      ),
    ),
    lines(
      "",
      "Keep **this**.",
      "",
      "frag  ",
      "a < b, x<10, <https://x.example> and <me@x.example> {props.name}",
    ).trim(),
  );
});

test("frontmatter and code are left alone (#916)", () => {
  const source = lines(
    "---",
    "title: <Not a tag>",
    "---",
    "",
    "Inline `<Tag>` and ``a ` <b>``.",
    "```jsx",
    "import x from 'y'",
    "<Tag />",
    "```",
    "  ~~~",
    "  <Tag />",
    "  ~~~",
    "```one line``` then",
    "```",
    "<Unclosed />",
  );
  assert.equal(read(source), source);
  // A backtick does not pair with one in a later paragraph.
  assert.equal(read("a ` <i>b</i>\n\nc ` d"), "a ` b\n\nc ` d");
});

test("an unterminated tag or statement stops the removal (#916)", () => {
  assert.equal(
    read("<b>x</b> <a title='y> <b>z</b>"),
    "x <a title='y> <b>z</b>",
  );
  assert.equal(read("<a <b>x</b>"), "<a x");
  const open = "export const a = {\n\nimport b from 'c'";
  assert.equal(read(open), open);
});

test("the cap stops the scan and is reported (#916)", () => {
  const { text, truncated } = mdxToText("word <br/>\n".repeat(5000), {
    maxChars: 1000,
  });
  assert.equal(truncated, true);
  assert.ok(text.length > 900 && text.length < 1100, `${text.length}`);
});
