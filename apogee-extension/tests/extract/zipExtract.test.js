import test from "node:test";
import assert from "node:assert/strict";
import { createZipReader } from "../../lib/extract/zipExtract.js";

function createInvalidZip() {
  return new Uint8Array([0, 1, 2, 3, 4]).buffer;
}

test("rejects an invalid ZIP archive", () => {
  assert.throws(
    () => createZipReader(createInvalidZip()),
    /corrupt or unsupported/,
  );
});

test("rejects an empty ZIP archive", () => {
  assert.throws(
    () => createZipReader(new ArrayBuffer(0)),
    /corrupt or unsupported/,
  );
});

test("createZipReader shares aggregate byte budget across distinct entries and caches repeated reads", async () => {
  const encoder = new TextEncoder();
  const payloadA = encoder.encode("A".repeat(40));
  const payloadB = encoder.encode("B".repeat(40));

  function buildStoredZip(files) {
    const chunks = [];
    const central = [];
    let offset = 0;

    for (const [name, data] of files) {
      const nameBytes = encoder.encode(name);
      const local = new Uint8Array(30 + nameBytes.length + data.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      local.set(nameBytes, 30);
      local.set(data, 30 + nameBytes.length);
      chunks.push(local);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);
      central.push(cd);
      offset += local.length;
    }

    const cdSize = central.reduce((s, c) => s + c.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + cdSize + eocd.length);
    let pos = 0;
    for (const c of [...chunks, ...central, eocd]) {
      out.set(c, pos);
      pos += c.length;
    }
    return out.buffer;
  }

  const zipBuf = buildStoredZip([
    ["a.txt", payloadA],
    ["b.txt", payloadB],
  ]);

  // Budget of 60 allows reading a.txt repeatedly (cached), but rejects reading b.txt (40 + 40 > 60).
  const zip = createZipReader(zipBuf, { maxTotalBytes: 60 });
  const first = await zip.read("a.txt");
  const second = await zip.read("a.txt");
  assert.equal(first.length, 40);
  assert.equal(second, first);

  await assert.rejects(zip.read("b.txt"), /expands to an unreasonable size/);
});
