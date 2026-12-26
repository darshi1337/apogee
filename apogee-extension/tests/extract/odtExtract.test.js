import test from "node:test";
import assert from "node:assert/strict";

import { extractOdtText } from "../../lib/extract/odtExtract.js";
import { MAX_DOCX_ENTRIES } from "../../lib/extract/fileLimits.js";
import { zip } from "../helpers/zip.js";

const content = (body) =>
  `<?xml version="1.0"?><office:document-content><office:automatic-styles><style:style/></office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`;
const odt = (body, options) => zip({ "content.xml": content(body) }, options);
const read = async (body, maxChars = 100000) =>
  (await extractOdtText(odt(body), { maxChars })).text;
const rejects = (buffer, message) =>
  assert.rejects(extractOdtText(buffer, { maxChars: 1000 }), {
    isUserFacing: true,
    message,
  });

test("headings, paragraphs, lists and tables read in order (#916)", async () => {
  assert.equal(
    await read(`
      <text:h text:outline-level="2">Title &amp; more</text:h>
      <text:p>First <text:span>spanned</text:span>
        paragraph.</text:p>
      <text:list><text:list-item><text:p>one</text:p></text:list-item>
        <text:list-item><text:p>two</text:p></text:list-item></text:list>
      <table:table><table:table-column/>
        <table:table-row><table:table-cell><text:p>a</text:p></table:table-cell><table:table-cell/><table:table-cell table:number-columns-repeated="1000000000"><text:p>c</text:p></table:table-cell></table:table-row>
        <table:table-row><table:table-cell><text:p>d</text:p><text:p>e</text:p></table:table-cell></table:table-row>
      </table:table>
      <text:p>After.</text:p>`),
    "## Title & more\n\nFirst spanned paragraph.\n\n- one\n- two\n\na |  | c\nd e\n\nAfter.",
  );
});

test("spaces, tabs, line breaks, notes and CDATA are kept (#916)", async () => {
  assert.equal(
    await read(
      `<text:p>One<text:s text:c="999999999"/>two<text:tab/>three<text:line-break/>four<text:note><text:note-citation>1</text:note-citation><text:note-body><text:p>Foot</text:p><text:p>note</text:p></text:note-body></text:note>.</text:p><!-- <text:p>no</text:p> --><text:p title="a>b"><![CDATA[x < y &amp;]]></text:p>`,
    ),
    "One two\tthree\nfour [note: Foot note].\n\nx < y &amp;",
  );
});

test("deletions, comments, alt text and scripts are dropped (#916)", async () => {
  assert.equal(
    await read(
      `<text:tracked-changes><text:changed-region><text:deletion><text:p>deleted</text:p></text:deletion></text:changed-region></text:tracked-changes><office:forms><text:p>form</text:p></office:forms><text:p>kept<office:annotation><text:p>comment</text:p></office:annotation><office:annotation-end/> text<draw:frame><svg:title>alt</svg:title><svg:desc>desc</svg:desc><office:binary-data>AAAA</office:binary-data></draw:frame></text:p>`,
    ),
    "kept text",
  );
});

test("a deflated document reads and output stops at the cap (#916)", async () => {
  const { text, truncated } = await extractOdtText(
    // Varied text: identical paragraphs would trip the expansion ratio.
    odt(
      Array.from(
        { length: 2000 },
        (_, i) => `<text:p>${(i * 7919).toString(36)}</text:p>`,
      ).join(""),
      { deflate: true },
    ),
    { maxChars: 500 },
  );
  assert.equal(truncated, true);
  assert.ok(text.length > 500 && text.length < 520, `${text.length}`);
});

test("encrypted, foreign and damaged archives are refused (#916)", async () => {
  const password = "This ODT file is password-protected.";
  const body = content("<text:p>x</text:p>");
  await rejects(odt("<text:p>x</text:p>", { flags: 1 }), password);
  await rejects(
    zip({
      "content.xml": "garbled",
      "META-INF/manifest.xml": "<manifest:encryption-data/>",
    }),
    password,
  );
  await rejects(zip({ "encrypted-package": "x" }), password);

  const notText = "This is not a valid ODT text document.";
  await rejects(zip({ "word/document.xml": "<w:document/>" }), notText);
  await rejects(
    zip({ "content.xml": "<office:body><office:spreadsheet/></office:body>" }),
    notText,
  );
  await rejects(
    new TextEncoder().encode("plain text, not a zip archive").buffer,
    "This file is not a valid ODT archive.",
  );
  await rejects(odt("<text:p/>"), "This ODT file contains no readable text.");
  await rejects(
    odt("<text:p>&#99999999;</text:p>"),
    "This ODT file is corrupt.",
  );

  // A central directory that points outside the file.
  const broken = zip({ "content.xml": body });
  const view = new DataView(broken);
  view.setUint32(broken.byteLength - 6, 0xfffffff0, true);
  await rejects(broken, "This ODT file is corrupt.");
});

test("bombs and absurd entry counts are refused under the ODT name (#916)", async () => {
  await rejects(
    odt(`<text:p>${"a".repeat(2 * 1024 * 1024)}</text:p>`, { deflate: true }),
    "This ODT file expands to an unreasonable size and cannot be processed safely.",
  );
  const many = odt("<text:p>x</text:p>");
  new DataView(many).setUint16(
    many.byteLength - 12,
    MAX_DOCX_ENTRIES + 1,
    true,
  );
  await rejects(many, "This ODT file is corrupt.");
});

test("a complete file with text after its last tag is not reported as cut", async () => {
  const buffer = zip({
    "content.xml": `${content("<text:p>hi</text:p>")}\n`,
  });
  assert.deepEqual(await extractOdtText(buffer, { maxChars: 100 }), {
    text: "hi",
    truncated: false,
  });
});

const formula = (inner) =>
  `<?xml version="1.0"?><!DOCTYPE math:math PUBLIC "x" "math.dtd"><math:math><math:semantics><math:mrow><math:mi>a</math:mi><math:mo>&lt;</math:mo><math:mi>b</math:mi></math:mrow>${inner}</math:semantics></math:math>`;
const annotated = (text) =>
  formula(
    `<math:annotation math:encoding="StarMath 5.0">${text}</math:annotation>`,
  );
const object = (href) =>
  `<draw:frame><draw:object xlink:href="${href}"/><draw:image xlink:href="./ObjectReplacements/1"/></draw:frame>`;
const paragraph = (...hrefs) =>
  `<text:p>Math ${hrefs.map(object).join(" and ")} end</text:p>`;
const readZip = async (body, objects, options) => {
  const entries = { "content.xml": content(body) };
  for (const [name, xml] of Object.entries(objects)) {
    entries[`${name}/content.xml`] = xml;
  }
  const result = await extractOdtText(zip(entries, options), {
    maxChars: 100000,
  });
  return result.text;
};

test("a formula stands where its frame does, as readable text (#916)", async () => {
  for (const [xml, expected] of [
    [annotated("{a} over {b}"), "{a} over {b}"],
    [
      annotated("a_1 &lt; b\n%% TeX: \\frac{a}\n{b} &amp; c"),
      "\\frac{a} {b} & c",
    ],
    [formula(""), "a < b"],
  ]) {
    assert.equal(
      await readZip(paragraph("./Object 1"), { "Object 1": xml }),
      `Math ${expected} end`,
    );
  }
  assert.equal(
    await readZip(object("Formula-0/"), { "Formula-0": annotated("x") }),
    "x",
  );
  assert.equal(
    await readZip(`${object("A")}<text:p>after</text:p>`, {
      A: annotated("x"),
    }),
    "x\n\nafter",
  );
});

test("an object that is no readable formula is left out (#916)", async () => {
  const chart =
    "<office:document-content><office:body><office:chart><text:p>axis</text:p></office:chart></office:body></office:document-content>";
  for (const [href, objects] of [
    ["./Missing", {}],
    ["../x", {}],
    ["http://example.com/x", {}],
    ["./Chart", { Chart: chart }],
    ["./Bad", { Bad: annotated("&#99999999;") }],
    ["&#99999999;", {}],
  ]) {
    assert.equal(
      await readZip(paragraph(href, "./Good"), {
        ...objects,
        Good: annotated("g"),
      }),
      "Math  and g end",
      href,
    );
  }
  assert.equal(
    await readZip(
      paragraph("./Bomb", "./Good"),
      { Bomb: annotated("a".repeat(5_000_000)), Good: annotated("g") },
      { deflate: true },
    ),
    "Math  and g end",
  );
});

test("formulas are bounded in size and number (#916)", async () => {
  const large = annotated(`y${" ".repeat(1_500_000)}`);
  assert.equal(
    await readZip(paragraph("A", "A", "B"), { A: large, B: large }),
    "Math y and y and  end",
  );
  const long = await readZip(object("A"), { A: annotated("z".repeat(9000)) });
  assert.equal(long, "z".repeat(2000));

  const objects = {};
  for (let i = 0; i < 9000; i++) objects[`O${i}`] = annotated("f");
  const start = performance.now();
  const text = await readZip(
    `<text:p>${Object.keys(objects).map(object).join("")}</text:p>`,
    objects,
  );
  assert.equal(text, "f".repeat(1000));
  assert.ok(performance.now() - start < 10000);
});

test("a formula with MathML only reads with its structure (#916)", async () => {
  const mi = (name) => `<math:mi>${name}</math:mi>`;
  const mn = (value) => `<mn>${value}</mn>`;
  const mo = (sign) => `<mo>${sign}</mo>`;
  const element = (name, ...children) =>
    `<${name}>${children.join("")}</${name}>`;
  const xml = element(
    "math",
    element(
      "semantics",
      element(
        "mrow",
        element("msup", mi("y"), mn(2)),
        mo("="),
        element("mfrac", element("mrow", mi("x"), mo("+"), mn(1)), mn(2)),
        element("msqrt", mi("z")),
        element("msub", mi("a"), mn(10)),
        element(
          "munderover",
          mo("&#x2211;"),
          element("mrow", mi("i"), mo("="), mn(1)),
          mi("n"),
        ),
        element("mroot", mi("x"), mn(3)),
        element("mfenced", mi("a"), mi("b")),
        mo("&#x2062;"),
        element(
          "mtable",
          element("mtr", element("mtd", mn(1)), element("mtd", mn(0))),
          element("mtr", element("mtd", mn(0)), element("mtd", mn(1))),
        ),
      ),
    ),
  );
  assert.equal(
    await readZip(object("A"), { A: xml }),
    "y^2 = (x + 1)/2 √z a_10 ∑_(i = 1)^n x^(1/3) (a, b) 1 0; 0 1",
  );
  // Deeply nested or unclosed elements still come out, in linear time.
  const start = performance.now();
  const deep = await readZip(object("A"), {
    A: `<math>${"<mrow><mi>a</mi>".repeat(100000)}`,
  });
  assert.match(deep, /^a a a/);
  assert.ok(performance.now() - start < 10000);
});
