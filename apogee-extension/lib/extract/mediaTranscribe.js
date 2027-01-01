import {
  DEFAULT_TRANSCRIPTION_MODEL,
  DEFAULT_TRANSCRIPTION_RUNTIME,
  TRANSCRIPTION_IDLE_TIMEOUT_MS,
  TRANSCRIPTION_MODELS,
} from "../constants.js";
import { UserFacingError } from "../util/userError.js";
import { getTransformers } from "../engines/transformersLib.js";
import { ortWasmUrl, ortWasmBinary } from "../engines/onnxWasm.js";
import { formatSpeakerTranscript } from "./speakerIdentity.js";
import {
  MAX_MEDIA_AUDIO_SAMPLES,
  MAX_MEDIA_DURATION_SECONDS,
  MAX_MEDIA_FILE_BYTES,
  MAX_MEDIA_FILE_MB,
  MEDIA_DECODE_CHUNK_BYTES,
  TARGET_ASR_SAMPLE_RATE,
  assertMediaSizeOk,
  assertMediaUploadOk,
  isDirectMediaUrl,
} from "./fileLimits.js";

export const MAX_MEDIA_TRANSCRIPT_CHARS = 500 * 1024;
const ASR_MODEL_ID = DEFAULT_TRANSCRIPTION_MODEL;
const DIARIZATION_MODEL_ID = "onnx-community/pyannote-segmentation-3.0";
const DIARIZATION_WINDOW_SECONDS = 10;
const DIARIZATION_OVERLAP_SECONDS = 2;
const TRANSCRIPT_INTERVAL_SECONDS = 30;

// pyannote-segmentation-3.0 class layout: class 0 is NO_SPEAKER and classes
// 4-6 mark two-speaker overlap. Neither maps to one speaker identity, so both
// are excluded from speaker tracking; ASR segments without a kept turn are
// labeled "Speaker unknown" instead of consuming a speaker number.
const NO_SPEAKER_CLASS_ID = 0;
const FIRST_OVERLAP_CLASS_ID = 4;

export function isDiarizationSpeakerClass(classId) {
  return (
    Number.isInteger(classId) &&
    classId !== NO_SPEAKER_CLASS_ID &&
    classId < FIRST_OVERLAP_CLASS_ID
  );
}

let asrPipelinePromise = null;
let asrLoadQueue = Promise.resolve();
const asrPipelineMeta = new WeakMap();
let diarizationPromise = null;
let mediaWasmPromise = null;
let activeAsrRuntime = null;
let activeAsrModelId = ASR_MODEL_ID;
let activeRuntimePreference = DEFAULT_TRANSCRIPTION_RUNTIME;
let lastFallbackReason = null;
let browserCacheEnabled = false;
let idleEvictionTimer = null;
let idleEvictedCount = 0;

function runWithAsrLoadLock(fn) {
  const run = asrLoadQueue.then(fn, fn);
  asrLoadQueue = run.catch(() => {});
  return run;
}

export function getAsrPipelineMetadata(pipeline) {
  return (pipeline && asrPipelineMeta.get(pipeline)) || null;
}

export async function detectTranscriptionRuntime({
  runtimePreference = DEFAULT_TRANSCRIPTION_RUNTIME,
  gpu = typeof navigator !== "undefined" ? navigator.gpu : undefined,
} = {}) {
  if (runtimePreference === "wasm") {
    return { device: "wasm", preferred: "wasm", fallbackReason: null };
  }
  if (typeof gpu?.requestAdapter === "function") {
    try {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        return { device: "webgpu", preferred: "webgpu", fallbackReason: null };
      }
      return {
        device: "wasm",
        preferred: "webgpu",
        fallbackReason: "WebGPU adapter unavailable; fell back to WASM.",
      };
    } catch {
      return {
        device: "wasm",
        preferred: "webgpu",
        fallbackReason: "WebGPU probe failed; fell back to WASM.",
      };
    }
  }
  return {
    device: "wasm",
    preferred: "webgpu",
    fallbackReason: "WebGPU unavailable; using WASM.",
  };
}

export async function configureMediaWasm({
  envOverride = null,
  wasmUrlFn = ortWasmUrl,
  wasmBinaryFn = ortWasmBinary,
} = {}) {
  if (envOverride || !mediaWasmPromise) {
    const loader = (async () => {
      const env = envOverride || (await getTransformers()).env;
      env.useBrowserCache = true;
      env.allowRemoteModels = true;
      browserCacheEnabled = Boolean(env.useBrowserCache);
      env.backends = env.backends || {};
      env.backends.onnx = env.backends.onnx || {};
      env.backends.onnx.wasm = env.backends.onnx.wasm || {};
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.wasmPaths = { wasm: wasmUrlFn() };
      env.backends.onnx.wasm.wasmBinary = await wasmBinaryFn();
      return env;
    })().catch((error) => {
      if (!envOverride) {
        mediaWasmPromise = null;
      }
      throw error;
    });
    if (envOverride) {
      return loader;
    }
    mediaWasmPromise = loader;
  }
  return mediaWasmPromise;
}

export function clearTranscriptionIdleTimer() {
  if (idleEvictionTimer !== null) {
    clearTimeout(idleEvictionTimer);
    idleEvictionTimer = null;
  }
}

export async function disposeTranscriptionPipelines({
  reason = "manual",
} = {}) {
  clearTranscriptionIdleTimer();
  const pendingAsr = asrPipelinePromise;
  const pendingDiar = diarizationPromise;
  asrPipelinePromise = null;
  diarizationPromise = null;
  activeAsrRuntime = null;
  if (reason === "idle") {
    idleEvictedCount += 1;
  }

  if (pendingAsr) {
    try {
      const asr = await pendingAsr;
      await asr?.dispose?.();
    } catch {
      // Ignore disposal errors on already-failed pipelines.
    }
  }
  if (pendingDiar) {
    try {
      const diar = await pendingDiar;
      await diar?.model?.dispose?.();
      await diar?.processor?.dispose?.();
    } catch {
      // Ignore disposal errors on already-failed models.
    }
  }
}

export function scheduleTranscriptionIdleEviction(
  idleTimeoutMs = TRANSCRIPTION_IDLE_TIMEOUT_MS,
) {
  clearTranscriptionIdleTimer();
  if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs <= 0) {
    return;
  }
  idleEvictionTimer = setTimeout(() => {
    idleEvictionTimer = null;
    void disposeTranscriptionPipelines({ reason: "idle" });
  }, idleTimeoutMs);
  idleEvictionTimer.unref?.();
}

export function getTranscriptionDiagnostics() {
  return {
    activeRuntime: activeAsrRuntime,
    modelId: activeAsrModelId,
    runtimePreference: activeRuntimePreference,
    fallbackReason: lastFallbackReason,
    browserCacheEnabled,
    idleEvictedCount,
    loaded: Boolean(asrPipelinePromise || diarizationPromise),
  };
}

export function convertToMono16k(channels, sourceSampleRate) {
  if (!Array.isArray(channels) || channels.length === 0) {
    throw new UserFacingError("Decoded audio has no channels.");
  }
  if (!Number.isFinite(sourceSampleRate) || sourceSampleRate <= 0) {
    throw new UserFacingError("Invalid audio sample rate.");
  }
  const srcLen = channels[0]?.length || 0;
  if (!srcLen || channels.some((channel) => channel.length !== srcLen)) {
    throw new UserFacingError(
      "Decoded audio channels are empty or inconsistent.",
    );
  }
  if (srcLen / sourceSampleRate > MAX_MEDIA_DURATION_SECONDS) {
    throw new UserFacingError(
      `Media duration exceeds the ${Math.round(MAX_MEDIA_DURATION_SECONDS / 60)} minute local transcription limit.`,
    );
  }

  const outLen = Math.floor(
    (srcLen * TARGET_ASR_SAMPLE_RATE) / sourceSampleRate,
  );
  if (!outLen || outLen > MAX_MEDIA_AUDIO_SAMPLES) {
    throw new UserFacingError("Audio exceeds the maximum sample limit.");
  }

  const mono = new Float32Array(outLen);
  const ratio = sourceSampleRate / TARGET_ASR_SAMPLE_RATE;
  for (let i = 0; i < outLen; i++) {
    const sourcePosition = i * ratio;
    const left = Math.floor(sourcePosition);
    const fraction = sourcePosition - left;
    let sample = 0;
    for (const channel of channels) {
      const a = channel[left] || 0;
      const b = channel[Math.min(left + 1, srcLen - 1)] || a;
      sample += a + (b - a) * fraction;
    }
    mono[i] = sample / channels.length;
  }
  return mono;
}

export async function loadAsrPipeline({
  modelId = ASR_MODEL_ID,
  runtimePreference = DEFAULT_TRANSCRIPTION_RUNTIME,
  gpu = typeof navigator !== "undefined" ? navigator.gpu : undefined,
  pipelineFactory = null,
  configureWasmFn = configureMediaWasm,
} = {}) {
  return runWithAsrLoadLock(async () => {
    clearTranscriptionIdleTimer();
    const resolvedModelId = TRANSCRIPTION_MODELS.includes(modelId)
      ? modelId
      : ASR_MODEL_ID;
    if (
      asrPipelinePromise &&
      (activeAsrModelId !== resolvedModelId ||
        activeRuntimePreference !== runtimePreference)
    ) {
      await disposeTranscriptionPipelines({ reason: "reconfigure" });
    }
    if (
      !asrPipelinePromise ||
      activeAsrModelId !== resolvedModelId ||
      activeRuntimePreference !== runtimePreference
    ) {
      activeAsrModelId = resolvedModelId;
      activeRuntimePreference = runtimePreference;
      asrPipelinePromise = (async () => {
        const createPipeline =
          pipelineFactory || (await getTransformers()).pipeline;
        await configureWasmFn();
        const detected = await detectTranscriptionRuntime({
          runtimePreference,
          gpu,
        });
        let fallbackReason = detected.fallbackReason;
        if (detected.device === "webgpu") {
          try {
            const pipe = await createPipeline(
              "automatic-speech-recognition",
              resolvedModelId,
              {
                dtype: "q8",
                device: "webgpu",
              },
            );
            asrPipelineMeta.set(pipe, {
              runtime: "webgpu",
              modelId: resolvedModelId,
              fallbackReason,
            });
            activeAsrRuntime = "webgpu";
            lastFallbackReason = fallbackReason;
            return pipe;
          } catch (err) {
            console.warn(
              "WebGPU ASR initialization failed; falling back to WASM:",
              err,
            );
            fallbackReason = "WebGPU could not start";
          }
        }
        const wasmPipe = await createPipeline(
          "automatic-speech-recognition",
          resolvedModelId,
          {
            dtype: "q8",
            device: "wasm",
          },
        );
        asrPipelineMeta.set(wasmPipe, {
          runtime: "wasm",
          modelId: resolvedModelId,
          fallbackReason,
        });
        activeAsrRuntime = "wasm";
        lastFallbackReason = fallbackReason;
        return wasmPipe;
      })().catch((error) => {
        asrPipelinePromise = null;
        activeAsrRuntime = null;
        throw error;
      });
    }
    return await asrPipelinePromise;
  });
}

async function loadDiarizationModel() {
  if (!diarizationPromise) {
    diarizationPromise = (async () => {
      const { AutoProcessor, AutoModelForAudioFrameClassification } =
        await getTransformers();
      await configureMediaWasm();
      if (
        typeof AutoProcessor?.from_pretrained !== "function" ||
        typeof AutoModelForAudioFrameClassification?.from_pretrained !==
          "function"
      ) {
        throw new UserFacingError(
          "This Transformers.js build does not support local speaker diarization.",
        );
      }
      const processor =
        await AutoProcessor.from_pretrained(DIARIZATION_MODEL_ID);
      const model = await AutoModelForAudioFrameClassification.from_pretrained(
        DIARIZATION_MODEL_ID,
        { dtype: "q8", device: "wasm" },
      );
      if (typeof processor.post_process_speaker_diarization !== "function") {
        throw new UserFacingError(
          "The local speaker diarization model is missing its post-processing support.",
        );
      }
      return { processor, model };
    })().catch((error) => {
      diarizationPromise = null;
      throw error;
    });
  }
  return diarizationPromise;
}

const SPEECH_FRAME_SAMPLES = 320; // 20 ms at 16 kHz
const MIN_SPEECH_FRAME_RMS = 0.005;
const MIN_SPEECH_HP_RATIO = 0.08;
const MAX_SPEECH_HP_RATIO = 1.15;
const MIN_SPEECH_ZCR = 0.015;
const MAX_SPEECH_ZCR = 0.38;
const MIN_ACTIVE_SPEECH_FRAMES = 3; // 60 ms at 20 ms/frame

export function hasSpeechActivity(pcm16k) {
  if (!pcm16k || pcm16k.length === 0) return false;
  const frameLen = Math.min(SPEECH_FRAME_SAMPLES, pcm16k.length);
  const frameCount = Math.ceil(pcm16k.length / frameLen);
  const minActive = Math.min(MIN_ACTIVE_SPEECH_FRAMES, frameCount);
  let activeFrames = 0;

  for (let start = 0; start < pcm16k.length; start += frameLen) {
    const end = Math.min(start + frameLen, pcm16k.length);
    const len = end - start;
    if (len < 16) continue;
    let sumSq = 0;
    let hpSumSq = 0;
    let crossings = 0;
    let prev = pcm16k[start];
    for (let i = start; i < end; i++) {
      const sample = pcm16k[i];
      sumSq += sample * sample;
      const diff = sample - prev;
      hpSumSq += diff * diff;
      if ((sample >= 0 && prev < 0) || (sample < 0 && prev >= 0)) {
        crossings++;
      }
      prev = sample;
    }
    const rms = Math.sqrt(sumSq / len);
    if (rms < MIN_SPEECH_FRAME_RMS) continue;
    const hpRatio = Math.sqrt(hpSumSq / len) / rms;
    const zcr = crossings / len;
    if (
      hpRatio >= MIN_SPEECH_HP_RATIO &&
      hpRatio <= MAX_SPEECH_HP_RATIO &&
      zcr >= MIN_SPEECH_ZCR &&
      zcr <= MAX_SPEECH_ZCR
    ) {
      activeFrames++;
      if (activeFrames >= minActive) return true;
    }
  }
  return false;
}

export const ASR_WINDOW_SECONDS = 30;
const ASR_OVERLAP_SECONDS = 5;

function parseAsrResultSegments(result, offsetSeconds, durationSeconds) {
  const chunks = Array.isArray(result?.chunks) ? result.chunks : [];
  const segments = chunks
    .map((chunk) => {
      const start = offsetSeconds + Number(chunk.timestamp?.[0] ?? 0);
      const rawEnd = chunk.timestamp?.[1] ?? chunk.timestamp?.[0] ?? 0;
      const end = offsetSeconds + Number(rawEnd);
      return {
        start,
        end: Math.max(start, end),
        text: String(chunk.text || "").trim(),
      };
    })
    .filter((segment) => segment.text);
  if (!segments.length && result?.text?.trim()) {
    segments.push({
      start: offsetSeconds,
      end: offsetSeconds + durationSeconds,
      text: result.text.trim(),
    });
  }
  return segments;
}

export async function transcribePcm(
  pcm16k,
  {
    modelId = ASR_MODEL_ID,
    runtimePreference = DEFAULT_TRANSCRIPTION_RUNTIME,
    gpu,
    pipelineFactory = null,
    configureWasmFn,
  } = {},
) {
  if (!hasSpeechActivity(pcm16k)) {
    throw new UserFacingError("No speech was detected in this media.");
  }
  const transcriber = await loadAsrPipeline({
    modelId,
    runtimePreference,
    gpu,
    pipelineFactory,
    configureWasmFn,
  });
  const asrOptions = {
    sampling_rate: TARGET_ASR_SAMPLE_RATE,
    return_timestamps: true,
    chunk_length_s: ASR_WINDOW_SECONDS,
    stride_length_s: ASR_OVERLAP_SECONDS,
    condition_on_previous_text: false,
  };

  const windowSamples = ASR_WINDOW_SECONDS * TARGET_ASR_SAMPLE_RATE;
  const overlapSamples = ASR_OVERLAP_SECONDS * TARGET_ASR_SAMPLE_RATE;
  const stepSamples = windowSamples - overlapSamples;

  if (pcm16k.length <= windowSamples) {
    const result = await transcriber(pcm16k, asrOptions);
    const segments = parseAsrResultSegments(
      result,
      0,
      pcm16k.length / TARGET_ASR_SAMPLE_RATE,
    );
    if (!segments.length) {
      throw new UserFacingError("No speech was detected in this media.");
    }
    return segments;
  }

  const halfOverlap = ASR_OVERLAP_SECONDS / 2;
  const segments = [];
  for (let offset = 0; offset < pcm16k.length; offset += stepSamples) {
    const endSample = Math.min(offset + windowSamples, pcm16k.length);
    const slice = pcm16k.subarray(offset, endSample);
    const offsetSeconds = offset / TARGET_ASR_SAMPLE_RATE;
    const windowDuration = slice.length / TARGET_ASR_SAMPLE_RATE;
    const isFirst = offset === 0;
    const isLast = endSample >= pcm16k.length;
    if (!hasSpeechActivity(slice)) {
      if (isLast) break;
      continue;
    }
    const keepStart = isFirst ? 0 : offsetSeconds + halfOverlap;
    const keepEnd = isLast
      ? Infinity
      : offsetSeconds + windowDuration - halfOverlap;

    const result = await transcriber(slice, asrOptions);
    const windowSegments = parseAsrResultSegments(
      result,
      offsetSeconds,
      windowDuration,
    );
    for (const seg of windowSegments) {
      const mid = (seg.start + seg.end) / 2;
      if (mid >= keepStart && mid < keepEnd) {
        segments.push(seg);
      }
    }
    if (isLast) break;
  }

  if (!segments.length) {
    throw new UserFacingError("No speech was detected in this media.");
  }
  return segments;
}

function overlapSeconds(a, b) {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

// Run pyannote's frame-classification model in overlapping windows. Speaker
// slots are local to a window, so overlap is used to carry identities forward.
async function diarizePcm(pcm16k) {
  const { processor, model } = await loadDiarizationModel();
  const windowSamples = DIARIZATION_WINDOW_SECONDS * TARGET_ASR_SAMPLE_RATE;
  const overlapSamples = DIARIZATION_OVERLAP_SECONDS * TARGET_ASR_SAMPLE_RATE;
  const stepSamples = windowSamples - overlapSamples;
  const turns = [];
  let previousWindowTurns = [];
  let nextSpeaker = 1;

  for (let offset = 0; offset < pcm16k.length; offset += stepSamples) {
    const audio = pcm16k.subarray(
      offset,
      Math.min(offset + windowSamples, pcm16k.length),
    );
    if (!audio.length) break;
    const inputs = await processor(audio);
    const { logits } = await model(inputs);
    const detected =
      processor.post_process_speaker_diarization(logits, audio.length)?.[0] ||
      [];
    const currentWindowTurns = [];
    const localToGlobal = new Map();
    const localIds = [
      ...new Set(detected.map((turn) => Number(turn.id))),
    ].filter(isDiarizationSpeakerClass);

    for (const localId of localIds) {
      const localTurns = detected
        .filter((turn) => Number(turn.id) === localId)
        .map((turn) => ({
          start: offset / TARGET_ASR_SAMPLE_RATE + Number(turn.start || 0),
          end: offset / TARGET_ASR_SAMPLE_RATE + Number(turn.end || 0),
          confidence: Number(turn.confidence || 0),
        }));
      const overlapBySpeaker = new Map();
      for (const candidate of localTurns) {
        for (const previous of previousWindowTurns) {
          const amount = overlapSeconds(candidate, previous);
          if (amount > 0) {
            overlapBySpeaker.set(
              previous.speakerId,
              (overlapBySpeaker.get(previous.speakerId) || 0) + amount,
            );
          }
        }
      }
      const best = [...overlapBySpeaker.entries()].sort(
        (a, b) => b[1] - a[1],
      )[0];
      const used = new Set(localToGlobal.values());
      const speakerId =
        best && best[1] >= 0.15 && !used.has(best[0]) ? best[0] : nextSpeaker++;
      localToGlobal.set(localId, speakerId);
      for (const turn of localTurns) {
        currentWindowTurns.push({
          ...turn,
          speakerId,
        });
      }
    }

    turns.push(...currentWindowTurns);
    previousWindowTurns = currentWindowTurns;
    if (offset + windowSamples >= pcm16k.length) break;
  }

  // Empty when every detected class was filtered out (no-speaker or overlap
  // only); diarizeTranscriptSegments then labels segments "Speaker unknown".
  return turns;
}

export async function diarizeTranscriptSegments(
  pcm16k,
  segments,
  options = {},
) {
  const diarizeFn = options.diarizeFn || diarizePcm;
  const turns = await diarizeFn(pcm16k);
  return segments.map((segment) => {
    let bestSpeaker = null;
    let bestOverlap = 0;
    for (const turn of turns) {
      const overlap = overlapSeconds(segment, turn);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestSpeaker = turn.speakerId;
      }
    }
    return {
      ...segment,
      speaker:
        bestSpeaker == null ? "Speaker unknown" : `Speaker ${bestSpeaker}`,
    };
  });
}

export function formatDiarizedTranscript(segments) {
  return formatSpeakerTranscript(segments, {
    intervalSeconds: TRANSCRIPT_INTERVAL_SECONDS,
    maxChars: MAX_MEDIA_TRANSCRIPT_CHARS,
  });
}

export function parseContentRange(header) {
  if (typeof header !== "string") return null;
  const match = header.trim().match(/^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i);
  if (!match) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = match[3] === "*" ? null : Number(match[3]);
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    end < start ||
    (total !== null && (!Number.isInteger(total) || total <= end))
  ) {
    return null;
  }
  return { start, end, total };
}

export function concatenateMono16kChunks(
  chunks,
  maxSamples = MAX_MEDIA_AUDIO_SAMPLES,
) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    throw new UserFacingError("No speech was detected in this media.");
  }
  let totalSamples = 0;
  for (const chunk of chunks) {
    if (!(chunk instanceof Float32Array)) {
      throw new UserFacingError("Decoded audio chunk is invalid.");
    }
    totalSamples += chunk.length;
    if (totalSamples > maxSamples) {
      throw new UserFacingError(
        `Media duration exceeds the ${Math.round(MAX_MEDIA_DURATION_SECONDS / 60)} minute local transcription limit.`,
      );
    }
  }
  if (totalSamples <= 0) {
    throw new UserFacingError("No speech was detected in this media.");
  }
  if (chunks.length === 1) return chunks[0];
  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

function toArrayBuffer(rawBytes) {
  return rawBytes.buffer.slice(
    rawBytes.byteOffset,
    rawBytes.byteOffset + rawBytes.byteLength,
  );
}

export function inspectMediaContainer(rawBytes) {
  if (!rawBytes || rawBytes.byteLength === 0) {
    throw new UserFacingError(
      "This media file is empty and contains no audio.",
    );
  }
  if (rawBytes.byteLength >= 12) {
    const header = String.fromCharCode(...rawBytes.subarray(0, 12));
    if (header.startsWith("RIFF") && header.slice(8, 12) === "AVI ") {
      throw new UserFacingError(
        "AVI containers are not supported for browser decoding. Convert the file to MP3, WAV, M4A, or AAC-encoded MP4.",
      );
    }
  }
  if (
    rawBytes.byteLength >= 4 &&
    rawBytes[0] === 0x30 &&
    rawBytes[1] === 0x26 &&
    rawBytes[2] === 0xb2 &&
    rawBytes[3] === 0x75
  ) {
    throw new UserFacingError(
      "WMA/ASF containers use an unsupported codec for browser decoding. Convert the file to MP3, WAV, M4A, or AAC-encoded MP4.",
    );
  }
}

function resolveDecodedDuration(buffer) {
  if (Number.isFinite(buffer.duration) && buffer.duration > 0) {
    return buffer.duration;
  }
  if (
    Number.isFinite(buffer.length) &&
    buffer.length > 0 &&
    Number.isFinite(buffer.sampleRate) &&
    buffer.sampleRate > 0
  ) {
    return buffer.length / buffer.sampleRate;
  }
  return NaN;
}

function extractDecodedChannels(buffer) {
  const duration = resolveDecodedDuration(buffer);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new UserFacingError(
      "Media duration could not be determined or the file contains no audio.",
    );
  }
  if (duration > MAX_MEDIA_DURATION_SECONDS) {
    throw new UserFacingError(
      `Media duration exceeds the ${Math.round(MAX_MEDIA_DURATION_SECONDS / 60)} minute local transcription limit.`,
    );
  }
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
  return { channels, sampleRate: buffer.sampleRate };
}

export async function decodeAudio(rawBytes, { fallbackDecodeFn = null } = {}) {
  inspectMediaContainer(rawBytes);
  const AudioContextClass =
    globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass && !fallbackDecodeFn) {
    throw new UserFacingError(
      "This browser does not support local audio decoding.",
    );
  }

  let primaryError = null;
  if (AudioContextClass) {
    const context = new AudioContextClass();
    try {
      const buffer = await context.decodeAudioData(toArrayBuffer(rawBytes));
      return extractDecodedChannels(buffer);
    } catch (error) {
      if (error instanceof UserFacingError) throw error;
      primaryError = error;
    } finally {
      await context.close?.().catch(() => {});
    }
  }

  if (fallbackDecodeFn) {
    const fallbackResult = await fallbackDecodeFn(rawBytes);
    if (
      fallbackResult?.channels &&
      Number.isFinite(fallbackResult?.sampleRate)
    ) {
      return fallbackResult;
    }
    if (fallbackResult && typeof fallbackResult.getChannelData === "function") {
      return extractDecodedChannels(fallbackResult);
    }
  }

  const OfflineContextClass =
    globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (OfflineContextClass) {
    try {
      const offline = new OfflineContextClass(1, 1, TARGET_ASR_SAMPLE_RATE);
      const buffer = await offline.decodeAudioData(toArrayBuffer(rawBytes));
      return extractDecodedChannels(buffer);
    } catch (error) {
      if (error instanceof UserFacingError) throw error;
      primaryError = primaryError || error;
    }
  }

  const reason =
    primaryError?.name === "EncodingError"
      ? "Couldn't decode the audio in this file (unsupported or unknown audio codec in this container)."
      : "Couldn't decode the audio in this file. It may have no audio track, be damaged, or use a codec this browser does not support (such as ALAC or AC-3).";
  throw new UserFacingError(
    `${reason} Convert it to MP3, WAV, or FLAC and try again.`,
    { cause: primaryError },
  );
}

export async function fetchMediaRange(
  url,
  start,
  end,
  { fetchFn = null } = {},
) {
  if (!isDirectMediaUrl(url)) {
    throw new UserFacingError(
      "Only direct HTTP(S) media file URLs are supported.",
    );
  }
  const doFetch = fetchFn || ((...args) => fetch(...args));
  let response;
  try {
    response = await doFetch(url, {
      method: "GET",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Range: `bytes=${start}-${end}`,
      },
    });
  } catch (error) {
    throw new UserFacingError(
      "Could not download this media URL. Check the site permission and try again.",
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new UserFacingError(
      `Media download failed (HTTP ${response.status}).`,
    );
  }
  const contentRange = parseContentRange(
    response.headers?.get?.("content-range"),
  );
  return { response, contentRange };
}

async function readStreamedMedia(response, maxBytes, { onChunk = null } = {}) {
  if (!response.body) {
    throw new UserFacingError(
      `Media download failed (HTTP ${response.status}).`,
    );
  }
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new UserFacingError(
      `The direct media file exceeds the ${MAX_MEDIA_FILE_MB} MB limit.`,
    );
  }
  const reader = response.body.getReader();
  const chunks = onChunk ? null : [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new UserFacingError(
          `The direct media file exceeds the ${MAX_MEDIA_FILE_MB} MB limit.`,
        );
      }
      if (onChunk) {
        await onChunk(value, { offset: total - value.byteLength, total: null });
      } else {
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  assertMediaSizeOk(total);
  if (onChunk) return { totalBytes: total, ranged: false };
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

export async function fetchMediaChunks(
  url,
  {
    maxBytes = MAX_MEDIA_FILE_BYTES,
    chunkBytes = MEDIA_DECODE_CHUNK_BYTES,
    fetchFn = fetch,
    onChunk = null,
  } = {},
) {
  const firstEnd = Math.max(0, Math.min(chunkBytes, maxBytes) - 1);
  const { response, contentRange } = await fetchMediaRange(url, 0, firstEnd, {
    fetchFn,
  });

  if (response.status !== 206 || !contentRange || contentRange.total == null) {
    return readStreamedMedia(response, maxBytes, { onChunk });
  }

  const totalBytes = contentRange.total;
  assertMediaSizeOk(totalBytes);
  if (totalBytes > maxBytes) {
    throw new UserFacingError(
      `The direct media file exceeds the ${MAX_MEDIA_FILE_MB} MB limit.`,
    );
  }

  const firstBuf = new Uint8Array(await response.arrayBuffer());
  if (!firstBuf.byteLength || firstBuf.byteLength > maxBytes) {
    throw new UserFacingError("Media file is empty or unreadable.");
  }

  const collected = onChunk ? null : new Uint8Array(totalBytes);
  if (onChunk) {
    await onChunk(firstBuf, { offset: 0, total: totalBytes });
  } else {
    collected.set(firstBuf, 0);
  }

  let offset = firstBuf.byteLength;
  while (offset < totalBytes) {
    const end = Math.min(offset + chunkBytes - 1, totalBytes - 1);
    const next = await fetchMediaRange(url, offset, end, { fetchFn });
    if (next.response.status !== 206) {
      throw new UserFacingError(
        `Media range request failed (HTTP ${next.response.status}).`,
      );
    }
    const part = new Uint8Array(await next.response.arrayBuffer());
    if (!part.byteLength || offset + part.byteLength > totalBytes) {
      throw new UserFacingError(
        "Media range response was truncated or invalid.",
      );
    }
    if (onChunk) {
      await onChunk(part, { offset, total: totalBytes });
    } else {
      collected.set(part, offset);
    }
    offset += part.byteLength;
  }

  return onChunk ? { totalBytes, ranged: true } : collected.buffer;
}

async function fetchMediaBuffer(
  url,
  maxBytes = MAX_MEDIA_FILE_BYTES,
  { fetchFn = fetch, chunkBytes = MEDIA_DECODE_CHUNK_BYTES } = {},
) {
  return fetchMediaChunks(url, { maxBytes, chunkBytes, fetchFn });
}

export async function decodeAudioChunks({
  file = null,
  url = "",
  maxBytes = MAX_MEDIA_FILE_BYTES,
  chunkBytes = MEDIA_DECODE_CHUNK_BYTES,
  fetchMediaBufferFn = fetchMediaBuffer,
  fetchFn = fetch,
  decodeAudioFn = decodeAudio,
  decodeWebCodecsFn = null,
} = {}) {
  clearTranscriptionIdleTimer();
  const monoChunks = [];
  let totalSamples = 0;
  const pushDecoded = (decoded) => {
    const pcm = convertToMono16k(decoded?.channels, decoded?.sampleRate);
    totalSamples += pcm.length;
    if (totalSamples > MAX_MEDIA_AUDIO_SAMPLES) {
      throw new UserFacingError(
        `Media duration exceeds the ${Math.round(MAX_MEDIA_DURATION_SECONDS / 60)} minute local transcription limit.`,
      );
    }
    monoChunks.push(pcm);
  };

  if (typeof decodeWebCodecsFn === "function") {
    if (file) {
      assertMediaUploadOk(file);
      let offset = 0;
      while (offset < file.size) {
        const end = Math.min(offset + chunkBytes, file.size);
        const slice =
          typeof file.slice === "function"
            ? await file.slice(offset, end).arrayBuffer()
            : await file.arrayBuffer();
        const frames = await decodeWebCodecsFn(slice, {
          offset,
          total: file.size,
        });
        for (const frame of Array.isArray(frames) ? frames : [frames]) {
          if (frame?.channels) pushDecoded(frame);
        }
        offset = typeof file.slice === "function" ? end : file.size;
      }
    } else if (url) {
      await fetchMediaChunks(url, {
        maxBytes,
        chunkBytes,
        fetchFn,
        onChunk: async (chunkBytesArr, meta) => {
          // A streamed chunk can be a view into a larger backing buffer;
          // hand the decoder exactly this chunk's bytes, not the whole
          // ArrayBuffer (#997).
          const { buffer, byteOffset, byteLength } = chunkBytesArr;
          const bytes =
            byteOffset === 0 && byteLength === buffer.byteLength
              ? buffer
              : buffer.slice(byteOffset, byteOffset + byteLength);
          const frames = await decodeWebCodecsFn(bytes, meta);
          for (const frame of Array.isArray(frames) ? frames : [frames]) {
            if (frame?.channels) pushDecoded(frame);
          }
        },
      });
    } else {
      throw new UserFacingError("No media file or direct media URL provided.");
    }
    return concatenateMono16kChunks(monoChunks, MAX_MEDIA_AUDIO_SAMPLES);
  }

  let rawBytes;
  if (file) {
    assertMediaUploadOk(file);
    rawBytes = await file.arrayBuffer();
    assertMediaSizeOk(rawBytes.byteLength);
  } else if (url) {
    if (!isDirectMediaUrl(url)) {
      throw new UserFacingError(
        "Unsupported or invalid direct media URL for local transcription.",
      );
    }
    rawBytes = await fetchMediaBufferFn(url, maxBytes);
    assertMediaSizeOk(rawBytes?.byteLength ?? 0);
  } else {
    throw new UserFacingError("No media file or direct media URL provided.");
  }

  const decoded = await decodeAudioFn(rawBytes);
  if (Array.isArray(decoded?.chunks)) {
    for (const chunk of decoded.chunks) {
      pushDecoded(chunk);
    }
    return concatenateMono16kChunks(monoChunks, MAX_MEDIA_AUDIO_SAMPLES);
  }
  return convertToMono16k(decoded?.channels, decoded?.sampleRate);
}

export async function resolveMediaTranscript({
  file = null,
  url = "",
  modelId = ASR_MODEL_ID,
  runtimePreference = DEFAULT_TRANSCRIPTION_RUNTIME,
  idleTimeoutMs = TRANSCRIPTION_IDLE_TIMEOUT_MS,
  gpu = typeof navigator !== "undefined" ? navigator.gpu : undefined,
  maxBytes = MAX_MEDIA_FILE_BYTES,
  chunkBytes = MEDIA_DECODE_CHUNK_BYTES,
  fetchMediaBufferFn = fetchMediaBuffer,
  fetchFn = fetch,
  decodeAudioFn = decodeAudio,
  decodeWebCodecsFn = null,
  transcribeFn = transcribePcm,
  diarizeFn = diarizePcm,
} = {}) {
  clearTranscriptionIdleTimer();
  try {
    const pcm16k = await decodeAudioChunks({
      file,
      url,
      maxBytes,
      chunkBytes,
      fetchMediaBufferFn,
      fetchFn,
      decodeAudioFn,
      decodeWebCodecsFn,
    });
    const asrSegments = await transcribeFn(pcm16k, {
      sampleRate: TARGET_ASR_SAMPLE_RATE,
      modelId,
      runtimePreference,
      gpu,
    });
    if (!Array.isArray(asrSegments) || !asrSegments.length) {
      throw new UserFacingError("No speech was detected in this media.");
    }
    const diarized = await diarizeTranscriptSegments(pcm16k, asrSegments, {
      diarizeFn,
    });
    const transcript = formatDiarizedTranscript(diarized);
    if (!transcript) {
      throw new UserFacingError("No speech was detected in this media.");
    }
    return {
      source: "on-device-transcription",
      transcript,
      segments: diarized,
      runtime: activeAsrRuntime || "wasm",
      modelId: activeAsrModelId,
      fallbackReason: lastFallbackReason,
    };
  } finally {
    scheduleTranscriptionIdleEviction(idleTimeoutMs);
  }
}

export function isMediaUpload(file) {
  try {
    assertMediaUploadOk(file);
    return true;
  } catch {
    return false;
  }
}
