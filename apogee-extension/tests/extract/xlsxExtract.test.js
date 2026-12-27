import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "linkedom";
import { extractXlsxText } from "../../lib/extract/xlsxExtract.js";

function createZip(files) {
  const encoder = new TextEncoder();
  const entries = [];
  const centralEntries = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(content);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const localView = new DataView(local.buffer);

    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);

    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    entries.push(local);
    centralEntries.push(central);
    offset += local.length;
  }

  const centralSize = centralEntries.reduce(
    (total, entry) => total + entry.length,
    0,
  );
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);

  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  const result = new Uint8Array(offset + centralSize + 22);
  let position = 0;

  for (const entry of entries) {
    result.set(entry, position);
    position += entry.length;
  }

  for (const entry of centralEntries) {
    result.set(entry, position);
    position += entry.length;
  }

  result.set(end, position);
  return result.buffer;
}

const workbook = `
<workbook xmlns:r="urn:relationships">
  <sheets>
    <sheet name="Summary" r:id="sheet1"/>
    <sheet name="Details" r:id="sheet2"/>
  </sheets>
</workbook>`;

const relationships = `
<Relationships>
  <Relationship Id="sheet1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="sheet2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;

test("extracts shared strings, inline strings, and multiple sheets in order", async () => {
  const buffer = createZip({
    "xl/workbook.xml": workbook,
    "xl/_rels/workbook.xml.rels": relationships,
    "xl/sharedStrings.xml": `
      <sst>
        <si><t>Product</t></si>
        <si><t>Notebook</t></si>
      </sst>`,
    "xl/worksheets/sheet1.xml": `
      <worksheet><sheetData>
        <row r="1">
          <c r="A1" t="s"><v>0</v></c>
          <c r="B1" t="inlineStr"><is><t>Price</t></is></c>
        </row>
        <row r="2">
          <c r="A2" t="s"><v>1</v></c>
          <c r="B2"><v>25</v></c>
        </row>
      </sheetData></worksheet>`,
    "xl/worksheets/sheet2.xml": `
      <worksheet><sheetData>
        <row r="1">
          <c r="A1" t="inlineStr"><is><t>In stock</t></is></c>
          <c r="B1" t="b"><v>1</v></c>
        </row>
      </sheetData></worksheet>`,
  });

  assert.equal(
    await extractXlsxText(buffer, DOMParser),
    "Summary\nA: Product | B: Price\nA: Notebook | B: 25\n\nDetails\nA: In stock | B: TRUE",
  );
});

test("rejects an archive without workbook files", async () => {
  const buffer = createZip({ "notes.txt": "Not an Excel workbook" });

  await assert.rejects(
    extractXlsxText(buffer, DOMParser),
    /valid Excel XLSX file/,
  );
});

test("rejects a workbook without readable cell text", async () => {
  const buffer = createZip({
    "xl/workbook.xml": workbook,
    "xl/_rels/workbook.xml.rels": relationships,
    "xl/worksheets/sheet1.xml": "<worksheet/>",
    "xl/worksheets/sheet2.xml": "<worksheet/>",
  });

  await assert.rejects(
    extractXlsxText(buffer, DOMParser),
    /no readable cell text/,
  );
});

test("does not read worksheet files outside the xl directory", async () => {
  const buffer = createZip({
    "xl/workbook.xml": workbook,
    "xl/_rels/workbook.xml.rels": `
      <Relationships>
        <Relationship Id="sheet1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="../../outside.xml"/>
      </Relationships>`,
    "outside.xml":
      "<worksheet><row><c><v>Unsafe content</v></c></row></worksheet>",
  });

  await assert.rejects(
    extractXlsxText(buffer, DOMParser),
    /no readable cell text/,
  );
});
