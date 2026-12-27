import {
  formatSecondsAsTimestamp,
  timestampToSeconds,
} from "../summarize/timestamps.js";

export const DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD = 0.8;
const GENERIC_SPEAKER_RE = /^Speaker\s+\d+$/i;

export function isGenericSpeakerLabel(label) {
  return typeof label === "string" && GENERIC_SPEAKER_RE.test(label.trim());
}

export function parseSpeakerAnchors(input) {
  if (!input) return [];
  const entries = Array.isArray(input) ? input : String(input).split(/[,\n;]+/);
  const anchors = [];

  for (const raw of entries) {
    const line = String(raw || "").trim();
    if (!line) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const timeStr = line.slice(0, eqIndex).trim();
    const name = line.slice(eqIndex + 1).trim();
    if (!name) continue;
    const seconds = timestampToSeconds(timeStr);
    if (!Number.isFinite(seconds) || seconds < 0) continue;
    anchors.push({ seconds, name });
  }
  return anchors;
}

export async function hashDiarizedTranscript(transcript) {
  const text = String(transcript ?? "");
  const encoded = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function findSegmentSpeakerAt(segments, seconds) {
  if (!Array.isArray(segments) || !segments.length) return null;
  for (const seg of segments) {
    const start = Number(seg?.start ?? 0);
    const end = Number(seg?.end ?? start);
    if (seconds >= start && seconds <= end) {
      return seg.speaker || null;
    }
  }
  let closest = null;
  let minDist = Infinity;
  for (const seg of segments) {
    const start = Number(seg?.start ?? 0);
    const end = Number(seg?.end ?? start);
    const dist = Math.min(Math.abs(seconds - start), Math.abs(seconds - end));
    if (dist < minDist) {
      minDist = dist;
      closest = seg.speaker || null;
    }
  }
  return closest;
}

export function resolveSpeakerLabels({
  segments = [],
  transcriptHash = "",
  anchors = [],
  remembered = null,
  inferred = null,
  confidenceThreshold = DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD,
} = {}) {
  const parsedAnchors = Array.isArray(anchors)
    ? anchors.filter((a) => Number.isFinite(a?.seconds) && a?.name)
    : parseSpeakerAnchors(anchors);

  const labelMap = {};
  const sources = {};

  for (const { seconds, name } of parsedAnchors) {
    const speaker = findSegmentSpeakerAt(segments, seconds);
    if (speaker && isGenericSpeakerLabel(speaker)) {
      labelMap[speaker] = name;
      sources[speaker] = "anchor";
    }
  }

  if (
    remembered &&
    transcriptHash &&
    remembered.transcriptHash === transcriptHash &&
    remembered.mappings &&
    typeof remembered.mappings === "object"
  ) {
    for (const [speaker, name] of Object.entries(remembered.mappings)) {
      if (
        !labelMap[speaker] &&
        isGenericSpeakerLabel(speaker) &&
        typeof name === "string" &&
        name.trim()
      ) {
        labelMap[speaker] = name.trim();
        sources[speaker] = "remembered";
      }
    }
  }

  if (inferred && typeof inferred === "object") {
    for (const [speaker, candidate] of Object.entries(inferred)) {
      if (labelMap[speaker] || !isGenericSpeakerLabel(speaker)) continue;
      const name =
        typeof candidate?.name === "string" ? candidate.name.trim() : "";
      const confidence = Number(candidate?.confidence);
      if (
        name &&
        Number.isFinite(confidence) &&
        confidence >= confidenceThreshold
      ) {
        labelMap[speaker] = name;
        sources[speaker] = "inferred";
      }
    }
  }

  return { labelMap, sources };
}

export function applySpeakerNames(segments, labelMap = {}) {
  if (!Array.isArray(segments)) return [];
  return segments.map((segment) => {
    const rawSpeaker = segment.speaker || "Speaker unknown";
    const resolved = labelMap[rawSpeaker];
    return resolved ? { ...segment, speaker: resolved } : { ...segment };
  });
}

export function formatIdentifiedTranscript(segments, labelMap = {}) {
  const namedSegments = applySpeakerNames(segments, labelMap);
  const lines = [];
  let lastSpeaker = null;
  for (const seg of namedSegments) {
    const text = String(seg.text || "").trim();
    if (!text) continue;
    const start = Math.max(0, Number(seg.start) || 0);
    const speaker = seg.speaker || "Speaker unknown";
    const prefix =
      speaker !== lastSpeaker
        ? `[${formatSecondsAsTimestamp(start)}] ${speaker}: `
        : "";
    if (prefix) lastSpeaker = speaker;
    lines.push(`${prefix}${text}`);
  }
  return lines.join("\n").trim();
}
