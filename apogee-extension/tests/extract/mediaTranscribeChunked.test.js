import test from "node:test";
import assert from "node:assert/strict";
import {
  concatenateMono16kChunks,
  decodeAudioChunks,
  fetchMediaChunks,
  parseContentRange,
  resolveMediaTranscript,
} from "../../lib/extract/mediaTranscribe.js";
import {
  MAX_MEDIA_AUDIO_SAMPLES,
  MAX_MEDIA_DURATION_SECONDS,
  MAX_MEDIA_FILE_BYTES,
  MAX_MEDIA_FILE_MB,
  MEDIA_DECODE_CHUNK_BYTES,
} from "../../lib/extract/fileLimits.js";
import { UserFacingError } from "../../lib/util/userError.js";

test("media limits reflect chunked decode caps", () => {
  assert.equal(MAX_MEDIA_FILE_MB, 250);
  assert.equal(MAX_MEDIA_FILE_BYTES, 250 * 1024 * 1024);
  assert.equal(MAX_MEDIA_DURATION_SECONDS, 30 * 60);
  assert.equal(MEDIA_DECODE_CHUNK_BYTES, 4 * 1024 * 1024);
});

test("parseContentRange parses valid ranges and rejects invalid headers", () => {
  assert.deepEqual(parseContentRange("bytes 0-3/10"), {
    start: 0,
    end: 3,
    total: 10,
  });
  assert.deepEqual(parseContentRange("bytes 4-7/*"), {
    start: 4,
    end: 7,
    total: null,
  });
  assert.equal(parseContentRange("bytes 5-2/10"), null);
  assert.equal(parseContentRange("bytes 0-10/10"), null);
  assert.equal(parseContentRange("invalid"), null);
});

test("fetchMediaChunks uses HTTP Range requests when 206 Partial Content is supported and fails closed on oversize total", async () => {
  const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const seenRanges = [];
  const seenChunks = [];

  const mockFetch = async (_url, opts) => {
    assert.equal(opts.credentials, "omit");
    assert.equal(opts.cache, "no-store");
    assert.equal(opts.redirect, "error");
    const range = opts.headers.Range;
    seenRanges.push(range);
    const [, startStr, endStr] = range.match(/^bytes=(\d+)-(\d+)$/);
    const start = Number(startStr);
    const end = Math.min(Number(endStr), payload.length - 1);
    const slice = payload.slice(start, end + 1);
    return new Response(slice, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${payload.length}`,
      },
    });
  };

  const result = await fetchMediaChunks("https://cdn.example.test/long.mp3", {
    maxBytes: 20,
    chunkBytes: 4,
    fetchFn: mockFetch,
    onChunk: async (chunk, meta) => {
      seenChunks.push({ bytes: Array.from(chunk), meta });
    },
  });

  assert.deepEqual(result, { totalBytes: 10, ranged: true });
  assert.deepEqual(seenRanges, ["bytes=0-3", "bytes=4-7", "bytes=8-9"]);
  assert.deepEqual(
    seenChunks.map((c) => c.bytes),
    [
      [1, 2, 3, 4],
      [5, 6, 7, 8],
      [9, 10],
    ],
  );

  await assert.rejects(
    () =>
      fetchMediaChunks("https://cdn.example.test/too-big.mp3", {
        maxBytes: 8,
        chunkBytes: 4,
        fetchFn: mockFetch,
      }),
    UserFacingError,
  );
});

test("fetchMediaChunks falls back to bounded streaming when server returns 200 without Range", async () => {
  const payload = new Uint8Array([10, 20, 30, 40, 50]);
  const mockFetch = async () =>
    new Response(payload, {
      status: 200,
      headers: { "Content-Length": String(payload.byteLength) },
    });

  const buf = await fetchMediaChunks("https://cdn.example.test/stream.wav", {
    maxBytes: 10,
    chunkBytes: 2,
    fetchFn: mockFetch,
  });
  assert.deepEqual(Array.from(new Uint8Array(buf)), [10, 20, 30, 40, 50]);

  await assert.rejects(
    () =>
      fetchMediaChunks("https://cdn.example.test/stream.wav", {
        maxBytes: 4,
        chunkBytes: 2,
        fetchFn: mockFetch,
      }),
    UserFacingError,
  );
});

test("decodeAudioChunks decodes file slices incrementally and reuses one 16 kHz mono buffer across ASR and diarization", async () => {
  const sliceCalls = [];
  const file = {
    name: "long-lecture.mp3",
    type: "audio/mpeg",
    size: 10,
    slice: (start, end) => {
      sliceCalls.push([start, end]);
      return {
        arrayBuffer: async () => new Uint8Array(end - start).buffer,
      };
    },
    arrayBuffer: async () => {
      throw new Error("full-file arrayBuffer should not be called");
    },
  };

  let asrPcm = null;
  let diarizePcm = null;
  const result = await resolveMediaTranscript({
    file,
    chunkBytes: 4,
    decodeWebCodecsFn: async (sliceBuf) => ({
      channels: [new Float32Array(sliceBuf.byteLength * 4000).fill(0.2)],
      sampleRate: 16000,
    }),
    transcribeFn: async (pcm) => {
      asrPcm = pcm;
      return [{ start: 0, end: 1, text: "Chunked speech." }];
    },
    diarizeFn: async (pcm) => {
      diarizePcm = pcm;
      return [{ start: 0, end: 1, speakerClass: 1 }];
    },
  });

  assert.deepEqual(sliceCalls, [
    [0, 4],
    [4, 8],
    [8, 10],
  ]);
  assert.equal(asrPcm, diarizePcm);
  assert.equal(asrPcm.length, 10 * 4000);
  assert.match(result.transcript, /Chunked speech\./);
});

test("decodeAudioChunks enforces duration limits across chunk boundaries and propagates codec errors", async () => {
  const chunkA = new Float32Array(MAX_MEDIA_AUDIO_SAMPLES - 10);
  const chunkB = new Float32Array(11);
  assert.throws(
    () => concatenateMono16kChunks([chunkA, chunkB]),
    UserFacingError,
  );

  const badFile = {
    name: "corrupt.mp4",
    type: "video/mp4",
    size: 8,
    slice: () => ({ arrayBuffer: async () => new ArrayBuffer(8) }),
    arrayBuffer: async () => new ArrayBuffer(8),
  };
  await assert.rejects(
    () =>
      decodeAudioChunks({
        file: badFile,
        chunkBytes: 4,
        decodeWebCodecsFn: async () => {
          throw new UserFacingError("Unsupported codec in media container.");
        },
      }),
    UserFacingError,
  );
});

test("decodeAudioChunks passes the WebCodecs decoder only the bytes of a streamed chunk view", async () => {
  const backing = new Uint8Array([9, 9, 1, 2, 3, 9, 9, 9]);
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(backing.subarray(2, 5));
      controller.close();
    },
  });
  const received = [];

  await decodeAudioChunks({
    url: "https://example.com/clip.mp3",
    fetchFn: async () => new Response(body, { status: 200 }),
    decodeWebCodecsFn: async (buffer) => {
      received.push([...new Uint8Array(buffer)]);
      return { channels: [new Float32Array(16)], sampleRate: 16000 };
    },
  });

  assert.deepEqual(received, [[1, 2, 3]]);
});
