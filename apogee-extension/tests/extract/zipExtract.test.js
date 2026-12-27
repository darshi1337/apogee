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
