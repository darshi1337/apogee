import {
  formatSecondsAsTimestamp,
  timestampToSeconds,
} from "../summarize/timestamps.js";

export const DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD = 0.8;
export const DEFAULT_MAX_ANCHOR_DISTANCE_SECONDS = 5;
export const MAX_SPEAKER_NAME_CHARS = 80;
export const MAX_SPEAKER_TRANSCRIPT_CHARS = 500 * 1024;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

const GENERIC_SPEAKER_RE = /^Speaker\s+\d+$/i;
const STRICT_TIMESTAMP_RE = /^\d+:[0-5]\d(?::[0-5]\d)?$/;

export function isGenericSpeakerLabel(label) {
  return typeof label === "string" && GENERIC_SPEAKER_RE.test(label.trim());
}

export function sanitizeSpeakerName(name) {
  if (typeof name !== "string") return "";
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_SPEAKER_NAME_CHARS);
}

export function normalizeSpeakerProfiles(input, maxProfiles = 100) {
  const rawList = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/[,\n;]+/)
      : [];
  const seen = new Set();
  const profiles = [];
  for (const item of rawList) {
    const clean = sanitizeSpeakerName(String(item ?? ""));
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    profiles.push(clean);
    if (profiles.length >= maxProfiles) break;
  }
  return profiles;
}

export function parseSpeakerAnchors(input) {
  if (!input) return [];
  const entries = Array.isArray(input) ? input : String(input).split(/[,\n;]+/);
  const anchors = [];

  for (const raw of entries) {
    const line = String(raw ?? "").trim();
    if (!line) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const timeStr = line.slice(0, eqIndex).trim();
    if (!STRICT_TIMESTAMP_RE.test(timeStr)) continue;
    const name = sanitizeSpeakerName(line.slice(eqIndex + 1));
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

function findSegmentSpeakerAt(
  segments,
  seconds,
  maxDistanceSeconds = DEFAULT_MAX_ANCHOR_DISTANCE_SECONDS,
) {
  if (!Array.isArray(segments) || !segments.length) return null;
  for (const seg of segments) {
    const start = Number(seg?.start ?? 0);
    const end = Number(seg?.end ?? start);
    if (seconds >= start && seconds <= end) {
      return seg.speaker || null;
    }
  }
  const maxDist =
    Number.isFinite(maxDistanceSeconds) && maxDistanceSeconds >= 0
      ? maxDistanceSeconds
      : DEFAULT_MAX_ANCHOR_DISTANCE_SECONDS;
  let closest = null;
  let minDist = Infinity;
  for (const seg of segments) {
    const start = Number(seg?.start ?? 0);
    const end = Number(seg?.end ?? start);
    const dist = Math.min(Math.abs(seconds - start), Math.abs(seconds - end));
    if (dist <= maxDist && dist < minDist) {
      minDist = dist;
      closest = seg.speaker || null;
    }
  }
  return closest;
}

function normalizeThreshold(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD;
  if (num < 0) return 0;
  if (num > 1) return 1;
  return num;
}

export function resolveSpeakerLabels({
  segments = [],
  transcriptHash = "",
  anchors = [],
  remembered = null,
  inferred = null,
  confidenceThreshold = DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD,
  maxAnchorDistanceSeconds = DEFAULT_MAX_ANCHOR_DISTANCE_SECONDS,
} = {}) {
  const parsedAnchors = Array.isArray(anchors)
    ? anchors
        .map((a) => ({
          seconds: Number(a?.seconds),
          name: sanitizeSpeakerName(a?.name),
        }))
        .filter((a) => Number.isFinite(a.seconds) && a.seconds >= 0 && a.name)
    : parseSpeakerAnchors(anchors);

  const labelMap = {};
  const sources = {};
  const conflicts = [];

  for (const { seconds, name } of parsedAnchors) {
    const speaker = findSegmentSpeakerAt(
      segments,
      seconds,
      maxAnchorDistanceSeconds,
    );
    if (!speaker || !isGenericSpeakerLabel(speaker)) continue;
    if (Object.hasOwn(labelMap, speaker)) {
      if (labelMap[speaker] !== name) {
        conflicts.push({
          speaker,
          kept: labelMap[speaker],
          ignored: name,
          seconds,
        });
      }
      continue;
    }
    labelMap[speaker] = name;
    sources[speaker] = "anchor";
  }

  if (
    remembered &&
    typeof transcriptHash === "string" &&
    SHA256_HEX_RE.test(transcriptHash) &&
    remembered.transcriptHash === transcriptHash &&
    remembered.mappings &&
    typeof remembered.mappings === "object"
  ) {
    for (const [speaker, rawName] of Object.entries(remembered.mappings)) {
      if (Object.hasOwn(labelMap, speaker) || !isGenericSpeakerLabel(speaker)) {
        continue;
      }
      const name = sanitizeSpeakerName(rawName);
      if (name) {
        labelMap[speaker] = name;
        sources[speaker] = "remembered";
      }
    }
  }

  const threshold = normalizeThreshold(confidenceThreshold);
  if (inferred && typeof inferred === "object") {
    for (const [speaker, candidate] of Object.entries(inferred)) {
      if (Object.hasOwn(labelMap, speaker) || !isGenericSpeakerLabel(speaker)) {
        continue;
      }
      const name = sanitizeSpeakerName(candidate?.name);
      const confidence = Number(candidate?.confidence);
      if (
        name &&
        Number.isFinite(confidence) &&
        confidence >= 0 &&
        confidence <= 1 &&
        confidence >= threshold
      ) {
        labelMap[speaker] = name;
        sources[speaker] = "inferred";
      }
    }
  }

  return { labelMap, sources, conflicts };
}

export function applySpeakerNames(segments, labelMap = {}) {
  if (!Array.isArray(segments)) return [];
  return segments.map((segment) => {
    const rawSpeaker = segment.speaker || "Speaker unknown";
    const resolved = Object.hasOwn(labelMap, rawSpeaker)
      ? labelMap[rawSpeaker]
      : null;
    return resolved ? { ...segment, speaker: resolved } : { ...segment };
  });
}

export function formatSpeakerTranscript(
  segments,
  { intervalSeconds = 30, maxChars = MAX_SPEAKER_TRANSCRIPT_CHARS } = {},
) {
  if (!Array.isArray(segments) || !segments.length) return "";
  let lastMarked = -Infinity;
  let lastSpeaker = null;
  const lines = [];
  let totalChars = 0;

  for (const segment of segments) {
    const text = String(segment.text || "").trim();
    if (!text) continue;
    const start = Math.max(0, Number(segment.start) || 0);
    const speaker = segment.speaker || "Speaker unknown";
    const needsTimestamp =
      Number.isFinite(intervalSeconds) &&
      intervalSeconds > 0 &&
      start - lastMarked >= intervalSeconds;
    const speakerChanged = speaker !== lastSpeaker;
    const prefix =
      needsTimestamp || speakerChanged
        ? `[${formatSecondsAsTimestamp(start)}] ${speaker}: `
        : "";
    if (prefix) {
      lastMarked = start;
      lastSpeaker = speaker;
    }
    const line = `${prefix}${text}`;
    if (totalChars + line.length + 1 > maxChars) break;
    lines.push(line);
    totalChars += line.length + 1;
  }
  return lines.join("\n").trim();
}

export function formatIdentifiedTranscript(segments, labelMap = {}, options) {
  return formatSpeakerTranscript(
    applySpeakerNames(segments, labelMap),
    options,
  );
}

export function collectGenericSpeakers(segments) {
  if (!Array.isArray(segments)) return [];
  const seen = new Set();
  for (const seg of segments) {
    const speaker = typeof seg?.speaker === "string" ? seg.speaker.trim() : "";
    if (isGenericSpeakerLabel(speaker)) seen.add(speaker);
  }
  return [...seen];
}

export function buildSpeakerInferencePrompt(
  transcript,
  unresolvedSpeakers = [],
  profiles = [],
) {
  const names = normalizeSpeakerProfiles(profiles);
  const profileHint = names.length
    ? `Known speaker names: ${names.join(", ")}.`
    : "No known speaker profile list was provided.";
  return [
    "Identify only the following generic speaker labels from explicit self-introductions or direct address in the transcript.",
    `Labels to identify: ${unresolvedSpeakers.join(", ")}.`,
    profileHint,
    'Return strict JSON mapping each confident label to {"name": "...", "confidence": 0.0-1.0}. Omit uncertain labels.',
    "",
    String(transcript ?? "").slice(0, 24000),
  ].join("\n");
}

export function parseInferredSpeakerResponse(
  rawText,
  unresolvedSpeakers = null,
) {
  if (typeof rawText !== "string" || !rawText.trim()) return {};
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateText = (fenced ? fenced[1] : rawText).trim();
  const start = candidateText.indexOf("{");
  const end = candidateText.lastIndexOf("}");
  if (start === -1 || end <= start) return {};
  let parsed;
  try {
    parsed = JSON.parse(candidateText.slice(start, end + 1));
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {};
  }
  const allowed = Array.isArray(unresolvedSpeakers)
    ? new Set(unresolvedSpeakers)
    : null;
  const result = {};
  for (const [speaker, entry] of Object.entries(parsed)) {
    if (!isGenericSpeakerLabel(speaker)) continue;
    if (allowed && !allowed.has(speaker)) continue;
    const name = sanitizeSpeakerName(entry?.name);
    const confidence = Number(entry?.confidence);
    if (
      name &&
      Number.isFinite(confidence) &&
      confidence >= 0 &&
      confidence <= 1
    ) {
      result[speaker] = { name, confidence };
    }
  }
  return result;
}

export async function identifySpeakersInTranscript({
  transcript = "",
  segments = [],
  anchors = [],
  profiles = [],
  remembered = null,
  inferFn = null,
  confidenceThreshold = DEFAULT_INFERENCE_CONFIDENCE_THRESHOLD,
  maxAnchorDistanceSeconds = DEFAULT_MAX_ANCHOR_DISTANCE_SECONDS,
} = {}) {
  const genericSpeakers = collectGenericSpeakers(segments);
  const transcriptHash = await hashDiarizedTranscript(transcript);

  let resolved = resolveSpeakerLabels({
    segments,
    transcriptHash,
    anchors,
    remembered,
    confidenceThreshold,
    maxAnchorDistanceSeconds,
  });

  let unresolved = genericSpeakers.filter(
    (speaker) => !Object.hasOwn(resolved.labelMap, speaker),
  );

  if (typeof inferFn === "function" && unresolved.length > 0) {
    const prompt = buildSpeakerInferencePrompt(
      transcript,
      unresolved,
      profiles,
    );
    const rawResponse = await inferFn(prompt, unresolved);
    const inferred =
      typeof rawResponse === "string"
        ? parseInferredSpeakerResponse(rawResponse, unresolved)
        : rawResponse;
    resolved = resolveSpeakerLabels({
      segments,
      transcriptHash,
      anchors,
      remembered,
      inferred,
      confidenceThreshold,
      maxAnchorDistanceSeconds,
    });
    unresolved = genericSpeakers.filter(
      (speaker) => !Object.hasOwn(resolved.labelMap, speaker),
    );
  }

  const changed = Object.keys(resolved.labelMap).length > 0;
  const namedSegments = changed
    ? applySpeakerNames(segments, resolved.labelMap)
    : segments.map((s) => ({ ...s }));
  const namedTranscript = changed
    ? formatSpeakerTranscript(namedSegments)
    : String(transcript ?? "");

  return {
    transcriptHash,
    labelMap: resolved.labelMap,
    sources: resolved.sources,
    conflicts: resolved.conflicts,
    unresolved,
    segments: namedSegments,
    transcript: namedTranscript,
    changed,
  };
}
