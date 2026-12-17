import { UserFacingError } from "../util/userError.js";
import { formatSecondsAsTimestamp } from "../summarize/timestamps.js";
import {
  MAX_MEDIA_AUDIO_SAMPLES,
  MAX_MEDIA_DURATION_SECONDS,
  MAX_MEDIA_FILE_BYTES,
  TARGET_ASR_SAMPLE_RATE,
  assertMediaSizeOk,
  assertMediaUploadOk,
  isDirectMediaUrl,
} from "./fileLimits.js";

export const MAX_MEDIA_TRANSCRIPT_CHARS = 500 * 1024;
const TRANSCRIPT_INTERVAL_SECONDS = 30;

// Convert decoded multi-channel PCM into a single mono 16 kHz Float32Array
// copy so ASR and speaker diarization share one buffer without re-decoding.
export function convertToMono16k(channels, sourceSampleRate) {
  if (!Array.isArray(channels) || channels.length === 0) {
    throw new UserFacingError("Decoded audio has no channels.");
  }
  if (
    typeof sourceSampleRate !== "number" ||
    !Number.isFinite(sourceSampleRate) ||
    sourceSampleRate <= 0
  ) {
    throw new UserFacingError("Invalid audio sample rate.");
  }

  const srcLen = channels[0]?.length || 0;
  if (srcLen === 0) {
    throw new UserFacingError("Decoded audio is empty.");
  }

  const estimatedDuration = srcLen / sourceSampleRate;
  if (estimatedDuration > MAX_MEDIA_DURATION_SECONDS) {
    throw new UserFacingError(
      `Media duration (${Math.round(estimatedDuration / 60)} min) exceeds the ${Math.round(MAX_MEDIA_DURATION_SECONDS / 60)} min local transcription limit.`,
    );
  }

  const channelCount = channels.length;
  const mono = new Float32Array(srcLen);
  for (let c = 0; c < channelCount; c++) {
    const ch = channels[c];
    for (let i = 0; i < srcLen; i++) {
      mono[i] += (ch[i] || 0) / channelCount;
    }
  }

  if (sourceSampleRate === TARGET_ASR_SAMPLE_RATE) {
    if (mono.length > MAX_MEDIA_AUDIO_SAMPLES) {
      throw new UserFacingError("Audio exceeds maximum sample limit.");
    }
    return mono;
  }

  const ratio = sourceSampleRate / TARGET_ASR_SAMPLE_RATE;
  const outLen = Math.max(1, Math.floor(srcLen / ratio));
  if (outLen > MAX_MEDIA_AUDIO_SAMPLES) {
    throw new UserFacingError("Resampled audio exceeds maximum sample limit.");
  }

  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = mono[idx] ?? 0;
    const s1 = mono[Math.min(idx + 1, srcLen - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

function segmentAcousticFeatures(pcm16k, startSec, endSec) {
  const startIdx = Math.max(
    0,
    Math.floor((startSec || 0) * TARGET_ASR_SAMPLE_RATE),
  );
  const endIdx = Math.min(
    pcm16k.length,
    Math.max(
      startIdx + 1,
      Math.floor((endSec || startSec + 1) * TARGET_ASR_SAMPLE_RATE),
    ),
  );
  let energy = 0;
  let zeroCrossings = 0;
  let prev = pcm16k[startIdx] || 0;
  const len = endIdx - startIdx;
  for (let i = startIdx; i < endIdx; i++) {
    const s = pcm16k[i] || 0;
    energy += s * s;
    if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) zeroCrossings++;
    prev = s;
  }
  return {
    rms: Math.sqrt(energy / Math.max(1, len)),
    zcr: zeroCrossings / Math.max(1, len),
  };
}

// Assign speaker labels ("Speaker 1", "Speaker 2", ...) using an external
// diarization engine when provided, or deterministic acoustic feature
// clustering over the shared mono 16 kHz PCM buffer.
export async function diarizeTranscriptSegments(
  pcm16k,
  segments,
  { diarizeFn } = {},
) {
  if (!Array.isArray(segments) || segments.length === 0) return [];

  if (typeof diarizeFn === "function") {
    const labeled = await diarizeFn(pcm16k, segments);
    if (Array.isArray(labeled) && labeled.length > 0) {
      return labeled.map((seg, i) => ({
        start: Number(seg.start ?? segments[i]?.start ?? 0),
        end: Number(seg.end ?? segments[i]?.end ?? 0),
        text: String(seg.text ?? segments[i]?.text ?? "").trim(),
        speaker: String(seg.speaker || "Speaker 1"),
      }));
    }
  }

  // Deterministic lightweight acoustic clustering fallback on the single PCM copy.
  const centroids = [];
  const results = [];
  const DISTANCE_THRESHOLD = 0.08;
  const MAX_SPEAKERS = 6;

  for (const seg of segments) {
    const feat = segmentAcousticFeatures(pcm16k, seg.start, seg.end);
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < centroids.length; i++) {
      const c = centroids[i];
      const dist = Math.hypot(feat.rms - c.rms, (feat.zcr - c.zcr) * 0.5);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    let speakerIdx;
    if (
      bestIdx === -1 ||
      (bestDist > DISTANCE_THRESHOLD && centroids.length < MAX_SPEAKERS)
    ) {
      speakerIdx = centroids.length;
      centroids.push({ rms: feat.rms, zcr: feat.zcr, count: 1 });
    } else {
      speakerIdx = bestIdx;
      const c = centroids[speakerIdx];
      c.count += 1;
      c.rms += (feat.rms - c.rms) / c.count;
      c.zcr += (feat.zcr - c.zcr) / c.count;
    }

    results.push({
      start: Number(seg.start || 0),
      end: Number(seg.end || seg.start || 0),
      text: String(seg.text || "").trim(),
      speaker: `Speaker ${speakerIdx + 1}`,
    });
  }
  return results;
}

export function formatDiarizedTranscript(segments) {
  if (!Array.isArray(segments) || segments.length === 0) return "";
  let lastMarked = -Infinity;
  let lastSpeaker = null;
  const lines = [];
  let totalChars = 0;

  for (const seg of segments) {
    const text = String(seg.text || "").trim();
    if (!text) continue;
    const start = Number(seg.start || 0);
    const speaker = seg.speaker || "Speaker 1";
    const needTimestamp = start - lastMarked >= TRANSCRIPT_INTERVAL_SECONDS;
    const speakerChanged = speaker !== lastSpeaker;

    let prefix = "";
    if (needTimestamp || speakerChanged) {
      prefix = `[${formatSecondsAsTimestamp(start)}] ${speaker}: `;
      lastMarked = start;
      lastSpeaker = speaker;
    }

    const line = `${prefix}${text}`;
    if (totalChars + line.length + 1 > MAX_MEDIA_TRANSCRIPT_CHARS) break;
    lines.push(line);
    totalChars += line.length + 1;
  }

  return lines.join("\n").trim();
}

export async function resolveMediaTranscript({
  file = null,
  url = "",
  existingTranscript = "",
  fetchTranscriptFn,
  fetchMediaBufferFn,
  decodeAudioFn,
  transcribeFn,
  diarizeFn,
} = {}) {
  // 1. Transcript-first chain: use existing/published transcript before decoding media.
  if (typeof existingTranscript === "string" && existingTranscript.trim()) {
    return {
      source: "existing-transcript",
      transcript: existingTranscript
        .trim()
        .slice(0, MAX_MEDIA_TRANSCRIPT_CHARS),
      segments: [],
    };
  }

  if (url && typeof fetchTranscriptFn === "function") {
    const remoteTranscript = await fetchTranscriptFn(url);
    if (typeof remoteTranscript === "string" && remoteTranscript.trim()) {
      return {
        source: "remote-transcript",
        transcript: remoteTranscript
          .trim()
          .slice(0, MAX_MEDIA_TRANSCRIPT_CHARS),
        segments: [],
      };
    }
  }

  // 2. Fail-closed input validation before any decode or inference.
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
    if (typeof fetchMediaBufferFn !== "function") {
      throw new UserFacingError(
        "Media download handler is unavailable for direct media transcription.",
      );
    }
    rawBytes = await fetchMediaBufferFn(url, MAX_MEDIA_FILE_BYTES);
    assertMediaSizeOk(rawBytes?.byteLength ?? 0);
  } else {
    throw new UserFacingError("No media file or direct media URL provided.");
  }

  if (
    typeof decodeAudioFn !== "function" ||
    typeof transcribeFn !== "function"
  ) {
    throw new UserFacingError(
      "On-device audio transcription engine is not available.",
    );
  }

  // 3. Decode and convert once into a single mono 16 kHz Float32Array copy.
  const decoded = await decodeAudioFn(rawBytes);
  const pcm16k = convertToMono16k(decoded?.channels, decoded?.sampleRate);

  // 4. Run ASR and speaker diarization on the exact same converted audio copy.
  const asrResult = await transcribeFn(pcm16k, {
    sampleRate: TARGET_ASR_SAMPLE_RATE,
  });
  const rawSegments = Array.isArray(asrResult?.segments)
    ? asrResult.segments
    : asrResult?.text
      ? [
          {
            start: 0,
            end: pcm16k.length / TARGET_ASR_SAMPLE_RATE,
            text: asrResult.text,
          },
        ]
      : [];

  if (rawSegments.length === 0) {
    throw new UserFacingError("No speech was detected in this media.");
  }

  const diarized = await diarizeTranscriptSegments(pcm16k, rawSegments, {
    diarizeFn,
  });
  const transcript = formatDiarizedTranscript(diarized);

  return {
    source: "on-device-transcription",
    transcript,
    segments: diarized,
  };
}
