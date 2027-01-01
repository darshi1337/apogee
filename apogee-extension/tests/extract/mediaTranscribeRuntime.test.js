import test from "node:test";
import assert from "node:assert/strict";
import {
  configureMediaWasm,
  detectTranscriptionRuntime,
  disposeTranscriptionPipelines,
  getTranscriptionDiagnostics,
  loadAsrPipeline,
  resolveMediaTranscript,
  scheduleTranscriptionIdleEviction,
  transcribePcm,
} from "../../lib/extract/mediaTranscribe.js";
import {
  DEFAULT_TRANSCRIPTION_MODEL,
  DEFAULT_TRANSCRIPTION_RUNTIME,
} from "../../lib/constants.js";
import { getSettings, updateSettings } from "../../lib/storage/settings.js";

test("detectTranscriptionRuntime prefers WebGPU when an adapter is available and falls back to WASM otherwise", async () => {
  const gpuAvailable = await detectTranscriptionRuntime({
    runtimePreference: "auto",
    gpu: { requestAdapter: async () => ({ name: "mock-gpu" }) },
  });
  assert.equal(gpuAvailable.device, "webgpu");
  assert.equal(gpuAvailable.preferred, "webgpu");
  assert.equal(gpuAvailable.fallbackReason, null);

  const gpuUnavailable = await detectTranscriptionRuntime({
    runtimePreference: "auto",
    gpu: { requestAdapter: async () => null },
  });
  assert.equal(gpuUnavailable.device, "wasm");
  assert.match(gpuUnavailable.fallbackReason, /WebGPU adapter unavailable/);

  const forcedWasm = await detectTranscriptionRuntime({
    runtimePreference: "wasm",
    gpu: { requestAdapter: async () => ({ name: "mock-gpu" }) },
  });
  assert.equal(forcedWasm.device, "wasm");
  assert.equal(forcedWasm.preferred, "wasm");
  assert.equal(forcedWasm.fallbackReason, null);
});

test("configureMediaWasm enables browser weight cache and single-threaded bundled ONNX wasm", async () => {
  const envMock = {
    allowLocalModels: true,
    useBrowserCache: false,
    backends: {
      onnx: {
        wasm: {
          numThreads: 4,
          wasmPaths: "",
          wasmBinary: null,
        },
      },
    },
  };
  const fakeBinary = new Uint8Array([0, 97, 115, 109]).buffer;
  await configureMediaWasm({
    envOverride: envMock,
    wasmUrlFn: () => "chrome-extension://ext/vendor/ort-wasm.wasm",
    wasmBinaryFn: async () => fakeBinary,
  });

  assert.equal(envMock.useBrowserCache, true);
  assert.equal(envMock.backends.onnx.wasm.numThreads, 1);
  assert.deepEqual(envMock.backends.onnx.wasm.wasmPaths, {
    wasm: "chrome-extension://ext/vendor/ort-wasm.wasm",
  });
  assert.equal(envMock.backends.onnx.wasm.wasmBinary, fakeBinary);
});

test("loadAsrPipeline falls back to WASM when WebGPU pipeline initialization fails and records diagnostics", async () => {
  await disposeTranscriptionPipelines({ reason: "test-reset" });

  const calls = [];
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  const rawError = new Error("WebGPU shader compilation failed");
  const fakeAsr = Object.assign(async () => ({ chunks: [] }), {
    dispose: async () => {},
  });

  try {
    const pipeline = await loadAsrPipeline({
      modelId: "onnx-community/whisper-base",
      runtimePreference: "auto",
      gpu: { requestAdapter: async () => ({ name: "mock-gpu" }) },
      configureWasmFn: () => {},
      pipelineFactory: async (_task, modelId, options) => {
        calls.push({ modelId, device: options.device });
        if (options.device === "webgpu") {
          throw rawError;
        }
        return fakeAsr;
      },
    });

    assert.equal(pipeline, fakeAsr);
    assert.deepEqual(calls, [
      { modelId: "onnx-community/whisper-base", device: "webgpu" },
      { modelId: "onnx-community/whisper-base", device: "wasm" },
    ]);

    const diag = getTranscriptionDiagnostics();
    assert.equal(diag.activeRuntime, "wasm");
    assert.equal(diag.modelId, "onnx-community/whisper-base");
    assert.equal(diag.fallbackReason, "WebGPU could not start");
    assert.doesNotMatch(
      diag.fallbackReason,
      /WebGPU shader compilation failed/,
    );
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0][1], rawError);
    assert.equal(diag.loaded, true);
  } finally {
    console.warn = originalWarn;
  }

  await disposeTranscriptionPipelines({ reason: "test-cleanup" });
});

test("idle eviction disposes loaded pipelines and reloads on demand", async () => {
  await disposeTranscriptionPipelines({ reason: "test-reset" });

  let disposeCount = 0;
  let loadCount = 0;
  const makeAsr = () =>
    Object.assign(
      async () => ({
        chunks: [{ timestamp: [0, 1], text: "Hello world." }],
      }),
      {
        dispose: async () => {
          disposeCount++;
        },
      },
    );

  const audioFile = {
    name: "clip.wav",
    type: "audio/wav",
    size: 64,
    arrayBuffer: async () => new ArrayBuffer(64),
  };

  const prevChrome = globalThis.chrome;
  const prevFetch = globalThis.fetch;
  globalThis.chrome = {
    runtime: {
      getURL: (p) => `chrome-extension://ext/${p}`,
    },
  };
  globalThis.fetch = async () =>
    new Response(new Uint8Array([0, 97, 115, 109]).buffer);
  try {
    const first = await resolveMediaTranscript({
      file: audioFile,
      modelId: DEFAULT_TRANSCRIPTION_MODEL,
      runtimePreference: "wasm",
      idleTimeoutMs: 25,
      decodeAudioFn: async () => ({
        channels: [
          Float32Array.from(
            { length: 16000 },
            (_, i) => Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.2,
          ),
        ],
        sampleRate: 16000,
      }),
      transcribeFn: (pcm, opts) =>
        transcribePcm(pcm, {
          ...opts,
          configureWasmFn: () => {},
          pipelineFactory: async () => {
            loadCount++;
            return makeAsr();
          },
        }),
      diarizeFn: async () => [],
    });

    assert.equal(first.runtime, "wasm");
    assert.equal(first.modelId, DEFAULT_TRANSCRIPTION_MODEL);
    assert.equal(loadCount, 1);

    // Wait for idle timeout to fire and dispose the pipeline.
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(disposeCount, 1);
    assert.equal(getTranscriptionDiagnostics().loaded, false);
    assert.ok(getTranscriptionDiagnostics().idleEvictedCount >= 1);

    // Triggering another transcription reloads cleanly on demand.
    await resolveMediaTranscript({
      file: audioFile,
      modelId: DEFAULT_TRANSCRIPTION_MODEL,
      runtimePreference: "wasm",
      idleTimeoutMs: 0,
      decodeAudioFn: async () => ({
        channels: [
          Float32Array.from(
            { length: 16000 },
            (_, i) => Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.2,
          ),
        ],
        sampleRate: 16000,
      }),
      transcribeFn: (pcm, opts) =>
        transcribePcm(pcm, {
          ...opts,
          configureWasmFn: () => {},
          pipelineFactory: async () => {
            loadCount++;
            return makeAsr();
          },
        }),
      diarizeFn: async () => [],
    });
    assert.equal(loadCount, 2);

    scheduleTranscriptionIdleEviction(0);
    await disposeTranscriptionPipelines({ reason: "test-cleanup" });
  } finally {
    globalThis.chrome = prevChrome;
    globalThis.fetch = prevFetch;
  }
});

test("updateSettings and getSettings validate transcriptionModel and transcriptionRuntime", async () => {
  let stored = {};
  const prevChrome = globalThis.chrome;
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({ settings: stored }),
        set: async (obj) => {
          stored = obj.settings;
        },
      },
    },
  };
  try {
    const valid = await updateSettings({
      transcriptionModel: "onnx-community/whisper-base",
      transcriptionRuntime: "webgpu",
    });
    assert.equal(valid.transcriptionModel, "onnx-community/whisper-base");
    assert.equal(valid.transcriptionRuntime, "webgpu");

    await updateSettings({
      transcriptionModel: "evil/unknown-model",
      transcriptionRuntime: "cuda",
    });
    const sanitized = await getSettings();
    assert.equal(sanitized.transcriptionModel, DEFAULT_TRANSCRIPTION_MODEL);
    assert.equal(sanitized.transcriptionRuntime, DEFAULT_TRANSCRIPTION_RUNTIME);
  } finally {
    globalThis.chrome = prevChrome;
  }
});

test("transcribePcm configures the ONNX wasm runtime when the caller passes no configureWasmFn (#916)", async () => {
  const prevChrome = globalThis.chrome;
  const prevFetch = globalThis.fetch;
  const wasmBytes = new ArrayBuffer(8);
  // The default path is real; only the extension URL and the bundled wasm
  // download are stand-ins for what Node does not have.
  globalThis.chrome = { runtime: { getURL: (path) => `test://${path}` } };
  globalThis.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => wasmBytes,
  });
  try {
    await disposeTranscriptionPipelines({ reason: "test-setup" });
    const speechPcm = Float32Array.from(
      { length: 16000 },
      (_, i) => Math.sin((2 * Math.PI * 440 * i) / 16000) * 0.2,
    );
    const segments = await transcribePcm(speechPcm, {
      runtimePreference: "wasm",
      pipelineFactory: async () => async () => ({ text: "hello" }),
    });
    assert.deepEqual(segments, [{ start: 0, end: 1, text: "hello" }]);
    const env = await configureMediaWasm();
    assert.equal(env.backends.onnx.wasm.wasmBinary, wasmBytes);
  } finally {
    await disposeTranscriptionPipelines({ reason: "test-cleanup" });
    globalThis.chrome = prevChrome;
    globalThis.fetch = prevFetch;
  }
});

test("loadAsrPipeline serializes concurrent model/runtime reconfigurations without returning the wrong pipeline", async () => {
  await disposeTranscriptionPipelines({ reason: "test-reset" });
  const { getAsrPipelineMetadata } =
    await import("../../lib/extract/mediaTranscribe.js");

  const modelA = "onnx-community/whisper-tiny";
  const modelB = "onnx-community/whisper-base";

  let releaseSlowA;
  const slowAGate = new Promise((resolve) => {
    releaseSlowA = resolve;
  });
  let slowAUsed = false;

  const pipelineFactory = async (_task, modelId, options) => {
    if (modelId === modelA && !slowAUsed) {
      slowAUsed = true;
      await slowAGate;
    }
    return Object.assign(
      async () => ({ text: `${modelId}:${options.device}` }),
      {
        modelId,
        device: options.device,
        dispose: async () => {},
      },
    );
  };

  const p1 = loadAsrPipeline({
    modelId: modelA,
    runtimePreference: "wasm",
    configureWasmFn: () => {},
    pipelineFactory,
  });
  const p2 = loadAsrPipeline({
    modelId: modelB,
    runtimePreference: "wasm",
    configureWasmFn: () => {},
    pipelineFactory,
  });
  const p3 = loadAsrPipeline({
    modelId: modelA,
    runtimePreference: "wasm",
    configureWasmFn: () => {},
    pipelineFactory,
  });

  releaseSlowA();
  const [res1, res2, res3] = await Promise.all([p1, p2, p3]);

  assert.equal(res1.modelId, modelA);
  assert.equal(res2.modelId, modelB);
  assert.equal(res3.modelId, modelA);

  assert.equal(getAsrPipelineMetadata(res1)?.modelId, modelA);
  assert.equal(getAsrPipelineMetadata(res2)?.modelId, modelB);
  assert.equal(getAsrPipelineMetadata(res3)?.modelId, modelA);

  await disposeTranscriptionPipelines({ reason: "test-cleanup" });
});
