import test from "node:test";
import assert from "node:assert/strict";

import {
  encodeTranscriptionFile,
  decodeTranscriptionFile,
  MAX_TRANSFER_BYTES,
} from "../../lib/extract/transcriptionTransfer.js";

test("audio survives encoding and decoding", async () => {
  const original = new File(
    [new Uint8Array([0, 1, 127, 128, 255])],
    "audio.wav",
    { type: "audio/wav" },
  );

  const encoded = await encodeTranscriptionFile(original);
  const decoded = decodeTranscriptionFile(encoded);

  assert.equal(decoded.name, original.name);
  assert.equal(decoded.type, original.type);
  assert.equal(decoded.size, original.size);

  assert.deepEqual(
    new Uint8Array(await decoded.arrayBuffer()),
    new Uint8Array(await original.arrayBuffer()),
  );
});

test("empty audio is rejected", async () => {
  const file = new File([], "audio.wav", {
    type: "audio/wav",
  });

  await assert.rejects(() => encodeTranscriptionFile(file));
});

test("unsupported file types are rejected", async () => {
  const file = new File(["test"], "file.exe", {
    type: "application/octet-stream",
  });

  await assert.rejects(() => encodeTranscriptionFile(file));
});

test("invalid encoded audio is rejected", () => {
  assert.throws(() =>
    decodeTranscriptionFile({
      name: "audio.wav",
      type: "audio/wav",
      size: 3,
      data: "!!!!",
    }),
  );
});

test("incorrect declared audio size is rejected", () => {
  assert.throws(() =>
    decodeTranscriptionFile({
      name: "audio.wav",
      type: "audio/wav",
      size: 2,
      data: btoa("abc"),
    }),
  );
});

test("oversized transfer is rejected before decoding", () => {
  assert.throws(() =>
    decodeTranscriptionFile({
      name: "audio.wav",
      type: "audio/wav",
      size: MAX_TRANSFER_BYTES + 1,
      data: "",
    }),
  );
});

test("missing transfer payload is rejected", () => {
  assert.throws(() => decodeTranscriptionFile(null));
});
