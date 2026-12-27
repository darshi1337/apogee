import test from "node:test";
import assert from "node:assert/strict";
import {
  isGenericSpeakerLabel,
  parseSpeakerAnchors,
  hashDiarizedTranscript,
  resolveSpeakerLabels,
  applySpeakerNames,
  formatIdentifiedTranscript,
  parseInferredSpeakerResponse,
  buildSpeakerInferencePrompt,
  identifySpeakersInTranscript,
} from "../../lib/extract/speakerIdentity.js";

const SAMPLE_SEGMENTS = [
  { start: 0, end: 15, text: "Welcome everyone.", speaker: "Speaker 1" },
  { start: 16, end: 30, text: "Thanks for having me.", speaker: "Speaker 2" },
  { start: 31, end: 45, text: "Let's dive in.", speaker: "Speaker 1" },
];

const FULL_HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);

test("isGenericSpeakerLabel recognizes Speaker N labels only", () => {
  assert.equal(isGenericSpeakerLabel("Speaker 1"), true);
  assert.equal(isGenericSpeakerLabel("  speaker 12 "), true);
  assert.equal(isGenericSpeakerLabel("Alice"), false);
  assert.equal(isGenericSpeakerLabel("Speaker unknown"), false);
});

test("parseSpeakerAnchors parses valid timestamps and rejects malformed entries", () => {
  const anchors = parseSpeakerAnchors(
    "0:12=Alice\n1:02:05=Bob, bad-entry, :12=Bad, 0:99=Bad, 12=Bad, 1:2:3:4=Bad, 0:05=  Carol   Smith  ",
  );
  assert.deepEqual(anchors, [
    { seconds: 12, name: "Alice" },
    { seconds: 3725, name: "Bob" },
    { seconds: 5, name: "Carol Smith" },
  ]);
  assert.deepEqual(parseSpeakerAnchors(["0:05=  Carol\nSmith  "]), [
    { seconds: 5, name: "Carol Smith" },
  ]);
});

test("hashDiarizedTranscript returns deterministic 64-char SHA-256 hex", async () => {
  const a = await hashDiarizedTranscript("[0:00] Speaker 1: Hi");
  const b = await hashDiarizedTranscript("[0:00] Speaker 1: Hi");
  const c = await hashDiarizedTranscript("[0:00] Speaker 1: Hello");
  assert.equal(a.length, 64);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("anchors resolve authoritatively, record conflicts, and ignore far out-of-range times", () => {
  const { labelMap, sources, conflicts } = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    anchors: "0:12=Alice, 0:05=Mallory, 0:20=Bob, 10:00=Ghost",
    maxAnchorDistanceSeconds: 5,
  });
  assert.deepEqual(labelMap, {
    "Speaker 1": "Alice",
    "Speaker 2": "Bob",
  });
  assert.deepEqual(sources, {
    "Speaker 1": "anchor",
    "Speaker 2": "anchor",
  });
  assert.deepEqual(conflicts, [
    { speaker: "Speaker 1", kept: "Alice", ignored: "Mallory", seconds: 5 },
  ]);
});

test("remembered mappings apply only when full SHA-256 transcriptHash matches", () => {
  const matched = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    transcriptHash: FULL_HASH,
    remembered: {
      transcriptHash: FULL_HASH,
      mappings: { "Speaker 1": "Alice" },
    },
  });
  assert.equal(matched.labelMap["Speaker 1"], "Alice");
  assert.equal(matched.sources["Speaker 1"], "remembered");

  const mismatched = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    transcriptHash: OTHER_HASH,
    remembered: {
      transcriptHash: FULL_HASH,
      mappings: { "Speaker 1": "Alice" },
    },
  });
  assert.equal(mismatched.labelMap["Speaker 1"], undefined);

  const nonSha = resolveSpeakerLabels({
    segments: SAMPLE_SEGMENTS,
    transcriptHash: "abc123",
    remembered: {
      transcriptHash: "abc123",
      mappings: { "Speaker 1": "Alice" },
    },
  });
  assert.equal(nonSha.labelMap["Speaker 1"], undefined);
});

test("precedence is anchor > remembered > inferred and confidence bounds are enforced", () => {
  const { labelMap, sources } = resolveSpeakerLabels({
    segments: [
      ...SAMPLE_SEGMENTS,
      { start: 46, end: 55, text: "Hi.", speaker: "Speaker 3" },
      { start: 56, end: 65, text: "Hey.", speaker: "Speaker 4" },
    ],
    transcriptHash: FULL_HASH,
    anchors: "0:10=AnchorAlice",
    remembered: {
      transcriptHash: FULL_HASH,
      mappings: {
        "Speaker 1": "RememberedAlice",
        "Speaker 2": "RememberedBob",
      },
    },
    inferred: {
      "Speaker 1": { name: "InferredAlice", confidence: 0.99 },
      "Speaker 2": { name: "InferredBob", confidence: 0.99 },
      "Speaker 3": { name: "Carol", confidence: 0.9 },
      "Speaker 4": { name: "OutOfRange", confidence: 1.5 },
    },
    confidenceThreshold: Number.NaN,
  });
  assert.deepEqual(labelMap, {
    "Speaker 1": "AnchorAlice",
    "Speaker 2": "RememberedBob",
    "Speaker 3": "Carol",
  });
  assert.deepEqual(sources, {
    "Speaker 1": "anchor",
    "Speaker 2": "remembered",
    "Speaker 3": "inferred",
  });
});

test("applySpeakerNames and formatIdentifiedTranscript keep raw segments untouched", () => {
  const named = applySpeakerNames(SAMPLE_SEGMENTS, { "Speaker 1": "Alice" });
  assert.equal(named[0].speaker, "Alice");
  assert.equal(SAMPLE_SEGMENTS[0].speaker, "Speaker 1");

  const formatted = formatIdentifiedTranscript(SAMPLE_SEGMENTS, {
    "Speaker 1": "Alice",
    "Speaker 2": "Bob",
  });
  assert.equal(
    formatted,
    "[0:00] Alice: Welcome everyone.\n[0:16] Bob: Thanks for having me.\n[0:31] Alice: Let's dive in.",
  );
});

test("parseInferredSpeakerResponse handles fenced JSON and filters invalid entries", () => {
  const parsed = parseInferredSpeakerResponse(
    '```json\n{"Speaker 1":{"name":"Alice","confidence":0.92},"Speaker 2":{"name":"Bob","confidence":1.2},"Alice":{"name":"Bad","confidence":0.99}}\n```',
    ["Speaker 1", "Speaker 2"],
  );
  assert.deepEqual(parsed, {
    "Speaker 1": { name: "Alice", confidence: 0.92 },
  });
});

test("identifySpeakersInTranscript resolves anchors first and only infers unresolved labels", async () => {
  const rawTranscript =
    "[0:00] Speaker 1: Welcome everyone.\n[0:16] Speaker 2: Thanks for having me.";
  const promptCalls = [];
  const result = await identifySpeakersInTranscript({
    transcript: rawTranscript,
    segments: SAMPLE_SEGMENTS,
    anchors: "0:05=Alice",
    profiles: ["Alice", "Bob"],
    inferFn: async (prompt, unresolved) => {
      promptCalls.push({ prompt, unresolved });
      return JSON.stringify({
        "Speaker 2": { name: "Bob", confidence: 0.91 },
      });
    },
  });

  assert.equal(promptCalls.length, 1);
  assert.deepEqual(promptCalls[0].unresolved, ["Speaker 2"]);
  assert.match(promptCalls[0].prompt, /Known speaker names: Alice, Bob/);
  assert.equal(result.changed, true);
  assert.equal(result.segments[0].speaker, "Alice");
  assert.equal(result.segments[1].speaker, "Bob");
  assert.equal(SAMPLE_SEGMENTS[0].speaker, "Speaker 1");
  assert.equal(SAMPLE_SEGMENTS[1].speaker, "Speaker 2");
  assert.match(result.transcript, /\[0:00\] Alice:/);
  assert.match(result.transcript, /\[0:16\] Bob:/);
  assert.ok(buildSpeakerInferencePrompt(rawTranscript, ["Speaker 2"], []));
});
