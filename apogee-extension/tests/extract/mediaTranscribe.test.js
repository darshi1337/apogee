import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  convertToMono16k,
  decodeAudio,
  diarizeTranscriptSegments,
  formatDiarizedTranscript,
  inspectMediaContainer,
  isDiarizationSpeakerClass,
  resolveMediaTranscript,
  transcribePcm,
} from "../../lib/extract/mediaTranscribe.js";
import {
  MAX_MEDIA_DURATION_SECONDS,
  MAX_MEDIA_FILE_BYTES,
  assertMediaUploadOk,
  isDirectMediaUrl,
} from "../../lib/extract/fileLimits.js";
import { UserFacingError } from "../../lib/util/userError.js";

const audioFile = (overrides = {}) => ({
  name: "interview.wav",
  type: "audio/wav",
  size: 128,
  arrayBuffer: async () => new ArrayBuffer(128),
  ...overrides,
});

test("direct media URL validation accepts only supported HTTP(S) file extensions", () => {
  assert.equal(isDirectMediaUrl("https://cdn.example.test/ep1.mp3"), true);
  assert.equal(
    isDirectMediaUrl("https://cdn.example.test/clip.mp4?token=1"),
    true,
  );
  assert.equal(isDirectMediaUrl("https://example.test/article.html"), false);
  assert.equal(isDirectMediaUrl("javascript:alert(1)"), false);
  assert.equal(isDirectMediaUrl("file:///tmp/audio.mp3"), false);
});

test("media upload guard rejects unsupported, empty, and oversized inputs before reading", async () => {
  let reads = 0;
  const oversized = audioFile({
    size: MAX_MEDIA_FILE_BYTES + 1,
    arrayBuffer: async () => {
      reads++;
      return new ArrayBuffer(0);
    },
  });
  assert.throws(() => assertMediaUploadOk(oversized), UserFacingError);
  assert.equal(reads, 0);

  assert.throws(
    () =>
      assertMediaUploadOk(
        audioFile({ name: "payload.exe", type: "application/octet-stream" }),
      ),
    UserFacingError,
  );
  assert.throws(
    () => assertMediaUploadOk(audioFile({ size: 0 })),
    UserFacingError,
  );
});

test("diarization class filter keeps single speakers and drops no-speaker and overlap classes", () => {
  assert.equal(isDiarizationSpeakerClass(0), false);
  assert.equal(isDiarizationSpeakerClass(1), true);
  assert.equal(isDiarizationSpeakerClass(2), true);
  assert.equal(isDiarizationSpeakerClass(3), true);
  assert.equal(isDiarizationSpeakerClass(4), false);
  assert.equal(isDiarizationSpeakerClass(5), false);
  assert.equal(isDiarizationSpeakerClass(6), false);
  assert.equal(isDiarizationSpeakerClass(NaN), false);
  assert.equal(isDiarizationSpeakerClass(1.5), false);
});

test("segments without a surviving speaker turn are labeled unknown", async () => {
  const labeled = await diarizeTranscriptSegments(
    new Float32Array(16000),
    [{ start: 0, end: 1, text: "Overlapping speech." }],
    { diarizeFn: async () => [] },
  );
  assert.equal(labeled[0].speaker, "Speaker unknown");
  assert.match(
    formatDiarizedTranscript(labeled),
    /Speaker unknown: Overlapping speech\./,
  );
});

test("local upload runs decode, one shared 16 kHz conversion, ASR, diarization, and transcript formatting", async () => {
  let decodeCalls = 0;
  let asrBuffer = null;
  let diarizationBuffer = null;
  const left = new Float32Array(64000).fill(0.1);
  const right = new Float32Array(64000).fill(0.3);

  const result = await resolveMediaTranscript({
    file: audioFile(),
    decodeAudioFn: async () => {
      decodeCalls++;
      return { channels: [left, right], sampleRate: 32000 };
    },
    transcribeFn: async (pcm16k) => {
      asrBuffer = pcm16k;
      return [
        { start: 0, end: 1, text: "Hello there." },
        { start: 1, end: 2, text: "Thanks for having me." },
      ];
    },
    diarizeFn: async (pcm16k) => {
      diarizationBuffer = pcm16k;
      return [
        { start: 0, end: 1, speakerId: 1 },
        { start: 1, end: 2, speakerId: 2 },
      ];
    },
  });

  assert.equal(decodeCalls, 1);
  assert.ok(asrBuffer instanceof Float32Array);
  assert.equal(asrBuffer.length, 32000);
  assert.equal(asrBuffer, diarizationBuffer);
  assert.equal(result.source, "on-device-transcription");
  assert.match(result.transcript, /\[0:00\] Speaker 1: Hello there\./);
  assert.match(result.transcript, /\[0:01\] Speaker 2: Thanks for having me\./);
});

test("direct URL download is bounded before decoding and follows the same local pipeline", async () => {
  let decodeCalls = 0;
  let fetchCalls = 0;
  const result = await resolveMediaTranscript({
    url: "https://cdn.example.test/talk.mp3",
    fetchMediaBufferFn: async (_url, maxBytes) => {
      fetchCalls++;
      assert.equal(maxBytes, MAX_MEDIA_FILE_BYTES);
      return new ArrayBuffer(128);
    },
    decodeAudioFn: async () => {
      decodeCalls++;
      return { channels: [new Float32Array(16000)], sampleRate: 16000 };
    },
    transcribeFn: async () => [
      { start: 0, end: 1, text: "Direct URL speech." },
    ],
    diarizeFn: async () => [{ start: 0, end: 1, speakerId: 0 }],
  });

  assert.equal(fetchCalls, 1);
  assert.equal(decodeCalls, 1);
  assert.match(result.transcript, /Direct URL speech/);
});

test("oversized direct downloads and invalid media URLs fail closed before decode", async () => {
  let decodeCalls = 0;
  await assert.rejects(
    resolveMediaTranscript({
      url: "https://cdn.example.test/talk.mp3",
      fetchMediaBufferFn: async () => new ArrayBuffer(MAX_MEDIA_FILE_BYTES + 1),
      decodeAudioFn: async () => {
        decodeCalls++;
        return { channels: [new Float32Array(1)], sampleRate: 16000 };
      },
    }),
    UserFacingError,
  );
  await assert.rejects(
    resolveMediaTranscript({
      url: "https://example.test/page.html",
      fetchMediaBufferFn: async () => new ArrayBuffer(128),
    }),
    UserFacingError,
  );
  assert.equal(decodeCalls, 0);
});

test("mono conversion rejects invalid channels and durations beyond the configured limit", () => {
  assert.throws(() => convertToMono16k([], 16000), UserFacingError);
  assert.throws(
    () =>
      convertToMono16k(
        [new Float32Array(MAX_MEDIA_DURATION_SECONDS * 16000 + 1)],
        16000,
      ),
    UserFacingError,
  );
});

test("diarization maps real speaker turns to transcript segments and formatting is timestamped", async () => {
  const pcm = new Float32Array(32000);
  const labeled = await diarizeTranscriptSegments(
    pcm,
    [
      { start: 0, end: 1, text: "First speaker." },
      { start: 1, end: 2, text: "Second speaker." },
    ],
    {
      diarizeFn: async () => [
        { start: 0, end: 1, speakerId: 2 },
        { start: 1, end: 2, speakerId: 5 },
      ],
    },
  );
  assert.equal(labeled[0].speaker, "Speaker 2");
  assert.equal(labeled[1].speaker, "Speaker 5");
  const formatted = formatDiarizedTranscript(labeled);
  assert.match(formatted, /Speaker 2: First speaker\./);
  assert.match(formatted, /Speaker 5: Second speaker\./);
});

test("extension UI wires uploaded media and direct media tabs into the transcription pipeline", () => {
  const appSource = readFileSync(
    new URL("../../ui/app.js", import.meta.url),
    "utf8",
  );

  assert.match(
    appSource,
    /if \(pageData\.type === "media"\)\s*\{\s*const mediaResult = await transcribeMediaInput\(\{ url: pageData\.url \}\);/,
  );
  assert.match(
    appSource,
    /if \(MEDIA_MIME_TYPES\[extension\]\)\s*\{[\s\S]*?mediaResult = await transcribeMediaInput\(\{\s*file,\s*signal: controller\.signal,\s*\}\);/,
  );
  assert.match(
    appSource,
    /async function transcribeMediaInput[\s\S]*?resolveMediaTranscript\(/,
  );

  const summarizeStart = appSource.indexOf(
    "async function summarizeActivePage()",
  );
  const summarizeEnd = appSource.indexOf(
    "const EMPTY_ANSWER_MESSAGE",
    summarizeStart,
  );
  const summarizeBody = appSource.slice(summarizeStart, summarizeEnd);
  const permissionRequest = summarizeBody.indexOf(
    "requestSiteAccessFromGesture(mediaUrlForPermission)",
  );
  const firstAwaitStatement = summarizeBody.indexOf("await chrome.tabs.query(");
  assert.ok(permissionRequest >= 0, "direct media must request its host grant");
  assert.ok(
    firstAwaitStatement < 0 || permissionRequest < firstAwaitStatement,
    "the optional host permission request must start before the first awaited tab query",
  );
  assert.match(appSource, /activeTabUrl = changeInfo\.url/);
});

test("extension CSP permits network access for user-authorized media hosts without granting all hosts by default", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../../manifest.json", import.meta.url), "utf8"),
  );
  const csp = manifest.content_security_policy.extension_pages;

  assert.match(csp, /connect-src[^;]*\bhttps:/);
  assert.match(csp, /connect-src[^;]*\bhttp:/);
  assert.ok(manifest.optional_host_permissions.includes("*://*/*"));
  assert.ok(!manifest.host_permissions.includes("*://*/*"));
});

test("transcribePcm splits long audio into overlapping windows with condition_on_previous_text=false (#913)", async () => {
  const longPcm = new Float32Array(16000 * 50); // 50s audio (> 30s window)
  const calls = [];
  const segments = await transcribePcm(longPcm, {
    pipelineFactory: async () => async (audio, opts) => {
      calls.push({ length: audio.length, opts });
      if (calls.length === 1) {
        return {
          chunks: [
            { timestamp: [1, 10], text: "Opening statement." },
            { timestamp: [28, 30], text: "Overlap duplicate." },
          ],
        };
      }
      return {
        chunks: [
          { timestamp: [2, 5], text: "Overlap duplicate." },
          { timestamp: [6, 18], text: "Closing statement." },
        ],
      };
    },
    configureWasmFn: async () => ({}),
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].length, 16000 * 30);
  assert.equal(calls[1].length, 16000 * 25);
  assert.equal(calls[0].opts.condition_on_previous_text, false);
  assert.deepEqual(
    segments.map((s) => s.text),
    ["Opening statement.", "Overlap duplicate.", "Closing statement."],
  );
  assert.equal(segments[2].start, 31);
  assert.equal(segments[2].end, 43);
});

test("decodeAudio detects unsupported containers early and falls back when primary decoder fails (#912)", async () => {
  const aviHeader = new TextEncoder().encode("RIFF0000AVI ");
  assert.throws(
    () => inspectMediaContainer(aviHeader),
    (err) => err instanceof UserFacingError && /AVI/i.test(err.message),
  );

  const prevAudio = globalThis.AudioContext;
  const prevOffline = globalThis.OfflineAudioContext;
  let offlineCalled = false;
  try {
    globalThis.AudioContext = class {
      async decodeAudioData(buf) {
        assert.ok(buf instanceof ArrayBuffer);
        const err = new Error("Unsupported codec");
        err.name = "EncodingError";
        throw err;
      }
      async close() {}
    };
    globalThis.OfflineAudioContext = class {
      async decodeAudioData(buf) {
        offlineCalled = true;
        assert.ok(buf instanceof ArrayBuffer);
        return {
          duration: NaN,
          length: 16000,
          sampleRate: 16000,
          numberOfChannels: 1,
          getChannelData: () => new Float32Array(16000),
        };
      }
    };

    const decoded = await decodeAudio(new Uint8Array([0x00, 0x01, 0x02, 0x03]));
    assert.equal(offlineCalled, true);
    assert.equal(decoded.sampleRate, 16000);
    assert.equal(decoded.channels[0].length, 16000);

    globalThis.OfflineAudioContext = class {
      async decodeAudioData() {
        const err = new Error("Unknown codec");
        err.name = "EncodingError";
        throw err;
      }
    };
    await assert.rejects(
      decodeAudio(new Uint8Array([0x00, 0x01, 0x02, 0x03])),
      (err) =>
        err instanceof UserFacingError &&
        /Unsupported or unknown audio codec/i.test(err.message),
    );
  } finally {
    globalThis.AudioContext = prevAudio;
    globalThis.OfflineAudioContext = prevOffline;
  }
});
