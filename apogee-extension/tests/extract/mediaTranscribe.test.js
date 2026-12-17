import test from "node:test";
import assert from "node:assert";
import {
  convertToMono16k,
  diarizeTranscriptSegments,
  formatDiarizedTranscript,
  resolveMediaTranscript,
} from "../../lib/extract/mediaTranscribe.js";
import {
  MAX_MEDIA_FILE_BYTES,
  isDirectMediaUrl,
} from "../../lib/extract/fileLimits.js";
import { UserFacingError } from "../../lib/util/userError.js";

test("isDirectMediaUrl accepts supported media extensions over http/https and rejects others", () => {
  assert.strictEqual(
    isDirectMediaUrl("https://cdn.example.test/ep1.mp3"),
    true,
  );
  assert.strictEqual(
    isDirectMediaUrl("https://cdn.example.test/clip.mp4?token=1"),
    true,
  );
  assert.strictEqual(
    isDirectMediaUrl("https://example.test/article.html"),
    false,
  );
  assert.strictEqual(isDirectMediaUrl("javascript:alert(1)"), false);
});

test("resolveMediaTranscript prefers existing transcript without decoding media", async () => {
  let decodeCalls = 0;
  const result = await resolveMediaTranscript({
    url: "https://cdn.example.test/ep1.mp3",
    existingTranscript: "[0:00] Existing caption text.",
    decodeAudioFn: async () => {
      decodeCalls++;
      return { channels: [new Float32Array(16000)], sampleRate: 16000 };
    },
  });
  assert.strictEqual(result.source, "existing-transcript");
  assert.strictEqual(decodeCalls, 0);
  assert.match(result.transcript, /Existing caption text/);
});

test("resolveMediaTranscript fails closed on oversized files, unsupported types, and missing engines", async () => {
  await assert.rejects(
    () =>
      resolveMediaTranscript({
        file: {
          name: "huge.mp3",
          type: "audio/mpeg",
          size: MAX_MEDIA_FILE_BYTES + 1,
          arrayBuffer: async () => new ArrayBuffer(0),
        },
      }),
    UserFacingError,
  );

  await assert.rejects(
    () =>
      resolveMediaTranscript({
        file: {
          name: "malware.exe",
          type: "application/octet-stream",
          size: 1024,
          arrayBuffer: async () => new ArrayBuffer(1024),
        },
      }),
    UserFacingError,
  );

  await assert.rejects(
    () =>
      resolveMediaTranscript({
        url: "https://cdn.example.test/ep.mp3",
        fetchMediaBufferFn: async () => new ArrayBuffer(1024),
      }),
    UserFacingError,
  );
});

test("resolveMediaTranscript reuses one converted mono 16kHz copy across ASR and diarization", async () => {
  let decodeCalls = 0;
  let asrBufferRef = null;
  let diarizeBufferRef = null;

  // 2 seconds stereo @ 32 kHz -> should downmix & resample once to 32000 samples @ 16 kHz.
  const left = new Float32Array(64000).fill(0.1);
  const right = new Float32Array(64000).fill(0.3);

  const result = await resolveMediaTranscript({
    file: {
      name: "interview.wav",
      type: "audio/wav",
      size: 128000,
      arrayBuffer: async () => new ArrayBuffer(128000),
    },
    decodeAudioFn: async () => {
      decodeCalls++;
      return { channels: [left, right], sampleRate: 32000 };
    },
    transcribeFn: async (pcm16k) => {
      asrBufferRef = pcm16k;
      return {
        segments: [
          { start: 0, end: 1, text: "Hello there." },
          { start: 1, end: 2, text: "Thanks for having me." },
        ],
      };
    },
    diarizeFn: async (pcm16k, segments) => {
      diarizeBufferRef = pcm16k;
      return segments.map((s, i) => ({ ...s, speaker: `Speaker ${i + 1}` }));
    },
  });

  assert.strictEqual(decodeCalls, 1);
  assert.ok(asrBufferRef instanceof Float32Array);
  assert.strictEqual(asrBufferRef.length, 32000);
  assert.strictEqual(asrBufferRef, diarizeBufferRef);
  assert.strictEqual(result.source, "on-device-transcription");
  assert.match(result.transcript, /\[0:00\] Speaker 1: Hello there\./);
  assert.match(result.transcript, /\[0:01\] Speaker 2: Thanks for having me\./);
});

test("convertToMono16k rejects excessive duration fail-closed", () => {
  assert.throws(
    () => convertToMono16k([new Float32Array(100)], 0.001),
    UserFacingError,
  );
});

test("diarizeTranscriptSegments fallback assigns speaker labels and formats cleanly", async () => {
  const pcm = new Float32Array(32000);
  for (let i = 0; i < 16000; i++) pcm[i] = Math.sin(i * 0.05) * 0.05;
  for (let i = 16000; i < 32000; i++) pcm[i] = Math.sin(i * 0.4) * 0.5;

  const labeled = await diarizeTranscriptSegments(pcm, [
    { start: 0, end: 1, text: "First speaker." },
    { start: 1, end: 2, text: "Second speaker." },
  ]);
  assert.strictEqual(labeled[0].speaker, "Speaker 1");
  assert.strictEqual(labeled[1].speaker, "Speaker 2");
  const formatted = formatDiarizedTranscript(labeled);
  assert.match(formatted, /Speaker 1: First speaker\./);
  assert.match(formatted, /Speaker 2: Second speaker\./);
});
