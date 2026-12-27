import test from "node:test";
import assert from "node:assert/strict";
import {
  parseSpeakerAnchors,
  hashDiarizedTranscript,
  resolveSpeakerLabels,
  applySpeakerNames,
} from "../../lib/extract/speakerIdentity.js";

const SAMPLE_SEGMENTS = [
  { start: 0, end: 15, text: "Welcome everyone.", speaker: "Speaker 1" },
  { start: 16, end: 30, text: "Thanks for having me.", speaker: "Speaker 2" },
  { start: 31, end: 45, text: "Let's dive in.", speaker: "Speaker 1" },
];

test("parseSpeakerAnchors parses comma and newline separated anchors", () => {
  const anchors = parseSpeakerAnchors("0:12=Alice\n1:02:05=Bob, bad-entry");
  assert.deepEqual(anchors, [
    { seconds: 12, name: "Alice" },
    { seconds: 3725, name: "Bob" },
  ]);
});

test("hashDiarizedTranscript returns deterministic 64-char SHA-256 hex", async () => {
  const a = await hashDiarizedTranscript("[0:00] Speaker 1: Hi");
  const b = await hashDiarizedTranscript("[0:00] Speaker 1: Hi");
  const c = await hashDiarizedTranscript("[0:00] Speaker 1: Hello");
  assert.equal(a.length, 64);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("anchors resolve labels authoritatively without a model", () => {
  const { labelMap, sources } = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    anchors: "0:12=Alice, 0:20=Bob",
  });
  assert.deepEqual(labelMap, {
    "Speaker 1": "Alice",
    "Speaker 2": "Bob",
  });
  assert.deepEqual(sources, {
    "Speaker 1": "anchor",
    "Speaker 2": "anchor",
  });
});

test("remembered mappings apply only when transcriptHash matches", () => {
  const matched = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    transcriptHash: "abc123",
    remembered: {
      transcriptHash: "abc123",
      mappings: { "Speaker 1": "Alice" },
    },
  });
  assert.equal(matched.labelMap["Speaker 1"], "Alice");
  assert.equal(matched.sources["Speaker 1"], "remembered");

  const mismatched = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    transcriptHash: "different-hash",
    remembered: {
      transcriptHash: "abc123",
      mappings: { "Speaker 1": "Alice" },
    },
  });
  assert.equal(mismatched.labelMap["Speaker 1"], undefined);
});

test("inference applies only above confidence threshold; uncertain stays generic", () => {
  const { labelMap, sources } = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    inferred: {
      "Speaker 1": { name: "Alice", confidence: 0.92 },
      "Speaker 2": { name: "Bob", confidence: 0.55 },
    },
    confidenceThreshold: 0.8,
  });
  assert.equal(labelMap["Speaker 1"], "Alice");
  assert.equal(sources["Speaker 1"], "inferred");
  assert.equal(labelMap["Speaker 2"], undefined);
});

test("applySpeakerNames does not mutate original generic segments", () => {
  const named = applySpeakerNames(SAMPLE_SEGMENTS, { "Speaker 1": "Alice" });
  assert.equal(named[0].speaker, "Alice");
  assert.equal(SAMPLE_SEGMENTS[0].speaker, "Speaker 1");
});
