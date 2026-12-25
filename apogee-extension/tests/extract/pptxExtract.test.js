import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "linkedom";
import { extractPptxText } from "../../lib/extract/pptxExtract.js";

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
    localView.setUint16(6, 0, true);
    localView.setUint16(8, 0, true);
    localView.setUint32(14, 0, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);

    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0, true);
    centralView.setUint16(10, 0, true);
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

  const result = new Uint8Array(
    offset + centralSize + end.length,
  );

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

const presentation = `
<p:presentation xmlns:p="urn:presentation" xmlns:r="urn:relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="slide2"/>
    <p:sldId id="257" r:id="slide1"/>
  </p:sldIdLst>
</p:presentation>`;

const relationships = `
<Relationships>
  <Relationship Id="slide1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="slide2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
</Relationships>`;

const slide1 = `
<p:sld xmlns:p="urn:presentation" xmlns:a="urn:drawing">
  <a:p><a:r><a:t>Second slide</a:t></a:r></a:p>
</p:sld>`;

const slide2 = `
<p:sld xmlns:p="urn:presentation" xmlns:a="urn:drawing">
  <a:p><a:r><a:t>First slide</a:t></a:r></a:p>
  <a:p><a:r><a:t>More text</a:t></a:r></a:p>
</p:sld>`;

test("extracts PPTX slide text in presentation order", async () => {
  const buffer = createZip({
    "ppt/presentation.xml": presentation,
    "ppt/_rels/presentation.xml.rels": relationships,
    "ppt/slides/slide1.xml": slide1,
    "ppt/slides/slide2.xml": slide2,
  });

  const result = await extractPptxText(buffer, DOMParser);

  assert.equal(result, "First slide\nMore text\n\nSecond slide");
});

test("rejects an archive without PowerPoint presentation files", async () => {
  const buffer = createZip({
    "notes.txt": "This is not a presentation.",
  });

  await assert.rejects(
    extractPptxText(buffer, DOMParser),
    /valid PowerPoint PPTX file/,
  );
});

test("rejects a PPTX with no readable slide text", async () => {
  const buffer = createZip({
    "ppt/presentation.xml": presentation,
    "ppt/_rels/presentation.xml.rels": relationships,
    "ppt/slides/slide1.xml": "<p:sld xmlns:p='urn:presentation'/>",
    "ppt/slides/slide2.xml": "<p:sld xmlns:p='urn:presentation'/>",
  });

  await assert.rejects(
    extractPptxText(buffer, DOMParser),
    /no readable slide text/,
  );
});



test("rejects PPTX slide paths that escape the ppt directory", async () => {
  const buffer = createZip({
    "ppt/presentation.xml": presentation,
    "ppt/_rels/presentation.xml.rels": `
      <Relationships>
        <Relationship Id="slide1"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
          Target="../../outside.xml"/>
        <Relationship Id="slide2"
          Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
          Target="../../outside.xml"/>
      </Relationships>`,
    "outside.xml": `
      <p:sld xmlns:p="urn:presentation" xmlns:a="urn:drawing">
        <a:p><a:r><a:t>Outside content</a:t></a:r></a:p>
      </p:sld>`,
  });

  await assert.rejects(
    extractPptxText(buffer, DOMParser),
    /no readable slide text/,
  );
});