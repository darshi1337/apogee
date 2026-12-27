import { getMaxChunkChars } from "../engines/modelLimits.js";

export const MAX_DOM_SNAPSHOT_CHARS = 12000;

// Fraction of a model's chunk budget reserved for the snapshot so page
// content and snapshot together stay inside the existing context allowance.
const SNAPSHOT_BUDGET_SHARE = 0.2;

// Approximate characters added by the snapshot label and fence markers.
const SNAPSHOT_PROMPT_OVERHEAD_CHARS = 400;

const MIN_CONTENT_CHUNK_CHARS = 512;

const TRUNCATION_NOTE = "\n[...snapshot truncated...]";

export function truncateDomSnapshot(value, maxChars = MAX_DOM_SNAPSHOT_CHARS) {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || maxChars <= 0) return "";
  if (trimmed.length <= maxChars) return trimmed;

  const room = maxChars - TRUNCATION_NOTE.length;
  if (room <= 0) return trimmed.slice(0, maxChars).trimEnd();
  return `${trimmed.slice(0, room).trimEnd()}${TRUNCATION_NOTE}`;
}

export function planDomSnapshot(value, { model, maxChunkChars } = {}) {
  const baseChunkChars =
    Number.isFinite(maxChunkChars) && maxChunkChars > 0
      ? maxChunkChars
      : getMaxChunkChars(model);
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    return { snapshot: "", chunkChars: baseChunkChars };
  }

  const available =
    baseChunkChars - MIN_CONTENT_CHUNK_CHARS - SNAPSHOT_PROMPT_OVERHEAD_CHARS;
  const budget = Math.max(
    0,
    Math.min(
      MAX_DOM_SNAPSHOT_CHARS,
      Math.floor(baseChunkChars * SNAPSHOT_BUDGET_SHARE),
      available,
    ),
  );
  const snapshot = truncateDomSnapshot(text, budget);
  if (!snapshot) {
    return { snapshot: "", chunkChars: baseChunkChars };
  }

  const chunkChars = Math.max(
    MIN_CONTENT_CHUNK_CHARS,
    baseChunkChars - snapshot.length - SNAPSHOT_PROMPT_OVERHEAD_CHARS,
  );
  return { snapshot, chunkChars };
}
