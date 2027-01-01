import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { embedTexts, dot } from "../../lib/engines/embeddings.js";

describe("dot", () => {
  it("calculates the dot product of two vectors", () => {
    assert.equal(dot([1, 2, 3], [4, 5, 6]), 32);
  });

  it("returns zero for zero vectors", () => {
    assert.equal(dot([0, 0, 0], [0, 0, 0]), 0);
  });

  it("handles vectors of different lengths", () => {
    assert.equal(dot([1, 2], [3, 4, 5]), 11);
  });
});

describe("embedTexts", () => {
  it("returns an empty array for empty input", async () => {
    assert.deepEqual(await embedTexts([]), []);
  });

  it("returns an empty array when input is missing", async () => {
    assert.deepEqual(await embedTexts(), []);
  });
});
