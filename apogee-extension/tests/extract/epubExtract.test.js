import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "linkedom";
import { extractEpubText } from "../../lib/extract/epubExtract.js";

function createZip(files) {
  const local = [];
  const central = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = Buffer.from(name);
    const data = Buffer.from(content);
    const header = Buffer.alloc(30);

    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt32LE(0, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBytes.length, 26);

    local.push(header, nameBytes, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0, 8);
    entry.writeUInt16LE(0, 10);
    entry.writeUInt32LE(0, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE(offset, 42);

    central.push(entry, nameBytes);
    offset += header.length + nameBytes.length + data.length;
  }

  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);

  const archive = Buffer.concat([...local, centralBytes, end]);
  return archive.buffer.slice(
    archive.byteOffset,
    archive.byteOffset + archive.byteLength,
  );
}

function createEpub(chapterFiles) {
  return createZip({
    "META-INF/container.xml": `
      <container>
        <rootfiles>
          <rootfile full-path="OEBPS/content.opf"/>
        </rootfiles>
      </container>`,
    "OEBPS/content.opf": `
      <package>
        <manifest>
          ${chapterFiles
            .map(
              ([id, path]) =>
                `<item id="${id}" href="${path}" media-type="application/xhtml+xml"/>`,
            )
            .join("")}
        </manifest>
        <spine>
          ${chapterFiles.map(([id]) => `<itemref idref="${id}"/>`).join("")}
        </spine>
      </package>`,
    ...Object.fromEntries(
      chapterFiles.map(([, path, content]) => [`OEBPS/${path}`, content]),
    ),
  });
}

test("extracts EPUB chapters in spine reading order", async () => {
  const epub = createEpub([
    [
      "chapter-two",
      "chapter2.xhtml",
      "<html><body><h1>Second</h1><p>Chapter two.</p></body></html>",
    ],
    [
      "chapter-one",
      "chapter1.xhtml",
      "<html><body><h1>First</h1><p>Chapter one.</p></body></html>",
    ],
  ]);

  const text = await extractEpubText(epub, DOMParser);

  assert.ok(text.indexOf("Second") < text.indexOf("First"));
  assert.match(text, /Chapter two\./);
  assert.match(text, /Chapter one\./);
});

test("rejects an archive without EPUB container metadata", async () => {
  const epub = createZip({ "notes.txt": "Not an EPUB" });

  await assert.rejects(extractEpubText(epub, DOMParser), /valid EPUB file/);
});

test("rejects EPUB files without readable chapter text", async () => {
  const epub = createEpub([
    ["empty", "empty.xhtml", "<html><body><div></div></body></html>"],
  ]);

  await assert.rejects(
    extractEpubText(epub, DOMParser),
    /no readable book text/,
  );
});

test("rejects EPUB chapter paths that escape the archive root", async () => {
  const epub = createZip({
    "META-INF/container.xml": `
      <container>
        <rootfiles>
          <rootfile full-path="OEBPS/content.opf"/>
        </rootfiles>
      </container>`,
    "OEBPS/content.opf": `
      <package>
        <manifest>
          <item id="outside" href="../../outside.xhtml"
            media-type="application/xhtml+xml"/>
        </manifest>
        <spine>
          <itemref idref="outside"/>
        </spine>
      </package>`,
    "outside.xhtml": "<html><body><p>Outside content</p></body></html>",
  });

  await assert.rejects(
    extractEpubText(epub, DOMParser),
    /no readable book text/,
  );
});

test("caps aggregate extracted text across many repeated itemrefs", async () => {
  const { MAX_EXTRACTED_TEXT_CHARS } =
    await import("../../lib/extract/fileLimits.js");
  const repeatedParagraph = "A".repeat(1000);
  const spineRefs = Array.from(
    { length: 1500 },
    () => '<itemref idref="ch1"/>',
  ).join("");
  const epub = createZip({
    "META-INF/container.xml": `
      <container>
        <rootfiles>
          <rootfile full-path="OEBPS/content.opf"/>
        </rootfiles>
      </container>`,
    "OEBPS/content.opf": `
      <package>
        <manifest>
          <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
        </manifest>
        <spine>${spineRefs}</spine>
      </package>`,
    "OEBPS/ch1.xhtml": `<html><body><p>${repeatedParagraph}</p></body></html>`,
  });

  const text = await extractEpubText(epub, DOMParser);
  assert.ok(text.length <= MAX_EXTRACTED_TEXT_CHARS);
  assert.match(text, /EPUB file content truncated to the first/);
});
