import test from "node:test";
import assert from "node:assert/strict";

import { rtfToText } from "../../lib/extract/rtfExtract.js";

// latin1 keeps every code unit below 256 as that byte.
const bytes = (source) => new Uint8Array(Buffer.from(source, "latin1"));
const read = (source, maxChars = 100000) =>
  rtfToText(bytes(source), { maxChars }).text.trim();
const doc = (body) => `{\\rtf1\\ansi\\ansicpg1252 ${body}}`;

test("paragraphs, breaks, tabs, symbols and escapes (#916)", () => {
  assert.equal(
    read(
      doc(
        "one\\par two\\line three\\tab four \\emdash  \\ldblquote q\\rdblquote  \\bullet\\par \\{a\\}\\\\b\\~c\\_d\\-e\r\nf\\\nlast",
      ),
    ),
    "one\ntwo\nthree\tfour \u2014 \u201cq\u201d \u2022\n{a}\\b\u00a0c-def\nlast",
  );
});

test("hex and raw bytes decode with the declared codepage (#916)", () => {
  assert.equal(read(doc("caf\\'e9 \\'97 \\'80 \xe9")), "café — € é");
  assert.equal(
    read(
      "{\\rtf1\\ansi\\ansicpg1252{\\fonttbl{\\f0\\fcharset0 A;}{\\f1\\fcharset204 B;}{\\f2\\fcharset128 C;}}\\f1\\'cf\\'f0\\'e8 \\f2\\'82\\'a0\\'83\\\\ \\f0\\'e9}",
    ),
    // Shift-JIS trail byte 0x5C arrives as an escaped backslash.
    "При あソ é",
  );
  assert.equal(read("{\\rtf1\\mac\\'8e}"), "é");
  assert.equal(read("{\\rtf1\\ansi\\ansicpg437\\'e9}"), "é");
});

test("\\u escapes skip their fallback and keep surrogate pairs (#916)", () => {
  assert.equal(read(doc("\\uc1 \\u8364?a \\u-10179?\\u-8704?b")), "€a 😀b");
  assert.equal(
    read(doc("{\\uc2 \\u233\\'e9\\'e9x}\\u233 ?y{\\uc0\\u8226 z}")),
    "éxéy•z",
  );
  // A brace ends the skip.
  assert.equal(read(doc("\\uc3 {\\u233}abc")), "éabc");
});

test("non-body destinations, pictures and binary data are skipped (#916)", () => {
  assert.equal(
    read(
      doc(
        "{\\colortbl;\\red0;}{\\stylesheet{\\s0 Normal;}}{\\info{\\title secret}}{\\header head}{\\footer foot}{\\*\\generator gen;}{\\pict\\pngblip 89504e47}{\\*\\shppict{\\pict 00}}\\bin3 }}}{\\pict\\bin2 {{}body",
      ),
    ),
    "body",
  );
});

test("hyperlink fields keep their result, text boxes keep their text (#916)", () => {
  assert.equal(
    read(
      doc(
        '{\\field{\\*\\fldinst HYPERLINK "http://x.example"}{\\fldrslt link}} {\\shp{\\*\\shpinst{\\sp{\\sn shapeType}{\\sv 202}}{\\shptxt boxed}}{\\shprslt boxed}}',
      ),
    ),
    "link boxed",
  );
});

test("tracked deletions and hidden text are dropped (#916)", () => {
  assert.equal(
    read(
      doc(
        "a{\\deleted gone}b \\deleted gone\\deleted0 c {\\v hidden\\par}d \\v x\\v0 e \\v y\\plain f",
      ),
    ),
    "ab c d e f",
  );
});

test("table rows and footnotes read as text (#916)", () => {
  assert.equal(
    read(
      doc(
        "\\trowd a\\cell b\\cell\\row\\trowd c\\cell d\\cell\\row text{\\super\\chftn{\\footnote\\pard one{\\b\\par two}}} end",
      ),
    ),
    "a | b\nc | d\ntext [note: one two] end",
  );
});

test("output stops soon after the cap and reports it (#916)", () => {
  const { text, truncated } = rtfToText(bytes(doc("word\\par ".repeat(5000))), {
    maxChars: 1000,
  });
  assert.equal(truncated, true);
  assert.ok(text.length > 1000 && text.length < 1100, `${text.length}`);
  const plain = rtfToText(bytes(doc("x".repeat(50000))), { maxChars: 1000 });
  assert.equal(plain.truncated, true);
  assert.ok(plain.text.length < 8000, `${plain.text.length}`);
});

test("non-RTF and pathologically nested input are refused (#916)", () => {
  for (const source of ["", "plain text", "{\\rt", "PK\x03\x04"]) {
    assert.throws(() => read(source), /not a valid RTF file/, source);
  }
  assert.throws(() => read(doc("{".repeat(2000))), {
    isUserFacing: true,
    message: "This RTF file is corrupt.",
  });
  assert.equal(read("\xef\xbb\xbf  {\\rtf1 ok}"), "ok");
  // A file cut off mid-group still yields what it holds.
  assert.equal(read("{\\rtf1 {\\b partial"), "partial");
});

test("a footnote written as an ignorable destination is kept", () => {
  const text = read(
    doc(
      "a.{\\super\\chftn}{\\*\\footnote\\chftn\\~\\plain\\pard {\\pard The {\\i note} text.\\par}\n} b",
    ),
  );
  assert.match(text, /^a\. \[note:\s+The note text\.\s*\] b$/);
});

test("the paragraph that closes a table cell adds no line break", () => {
  const cell = (value) => `{{\\pard\\intbl ${value}\\par}\\cell}\n`;
  const row = (a, b) => `{\\trowd ${cell(a)}${cell(b)}\\intbl\\row}\n`;
  assert.equal(
    read(doc(`Title\\par\n${row("Region", "Units")}${row("North", "120")}`)),
    "Title\nRegion | Units\nNorth | 120",
  );
  assert.equal(
    read(doc("a\\par b\\par\\nestcell c\\par\\nestrow")),
    "a\nb | c",
  );
  // An empty first cell must not take the break of the text above the table.
  assert.equal(
    read(doc("Title\\par\\pard\\intbl\\cell b\\cell\\row")),
    "Title\n | b",
  );
});

test("Word equations are kept, on one readable line (#916)", () => {
  const run = (text) => `{\\mr\\mscr0\\msty2 ${text}}`;
  const me = (text) => `{\\me${run(text)}}`;
  const bounds = (from, to) => `{\\msub${run(from)}}{\\msup${run(to)}}`;
  const row = (a, b) => `{\\mmr${me(a)}${me(b)}}`;
  for (const [omml, expected] of [
    [
      `{\\mf{\\mfPr{\\mtype bar}}{\\mnum${run("a")}}{\\mden${run("b")}}}`,
      "(a)/(b)",
    ],
    [`{\\msSup{\\msSupPr{\\mctrlPr }}${me("x")}{\\msup${run(2)}}}`, "x^(2)"],
    [`{\\mrad{\\mradPr{\\mdegHide on}}{\\mdeg}${me("y")}}`, "√(y)"],
    [
      `{\\mnary{\\mnaryPr{\\mchr \\u8721 ?}{\\mlimLoc undOvr}}${bounds("i", "n")}${me("x")}}`,
      "∑_(i)^(n)x",
    ],
    [
      `{\\mnary{\\mnaryPr{\\mlimLoc subSup}}${bounds(0, 1)}${me("x")}}`,
      "∫_(0)^(1)x",
    ],
    [
      `{\\md{\\mdPr{\\mbegChr [}{\\mendChr ]}}{\\me{\\mm{\\mmPr{\\mcount 2}}${row(1, 0)}${row(0, 1)}}}}`,
      "[1 0; 0 1]",
    ],
    [`{\\mfunc{\\mfName${run("sin")}}${me("x")}}`, "sin x"],
  ]) {
    const math = `{\\mmath{\\*\\moMathPara{\\*\\moMath{\\rtlch\\fcs1 }${omml}}}{\\mmathPict{\\pict 0102}}}`;
    assert.equal(read(doc(`is ${math} end`)), `is ${expected} end`);
  }
});

test("text in an old style drawing object is kept (#916)", () => {
  assert.equal(
    read(doc("{\\*\\do\\dobxpage\\dptxbx{\\dptxbxtext hello\\par}\\dpx1}")),
    "hello",
  );
});

test("control characters stay out of the text (#916)", () => {
  assert.equal(read(doc("a\\'00b\\u0 ?c\\'01d\\tab e\\par f")), "abcd\te\nf");
});
