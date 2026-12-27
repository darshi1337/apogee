import { getSettings } from "./settings.js";
import { createLock } from "../util/mutex.js";
import {
  SHA256_HEX_RE,
  isGenericSpeakerLabel,
  normalizeSpeakerProfiles,
  sanitizeSpeakerName,
} from "../extract/speakerIdentity.js";

const MAPPINGS_KEY = "speakerMappings";
const PROFILES_KEY = "speakerProfiles";
const MAX_SPEAKER_MAPPINGS = 200;
const MAX_SPEAKER_PROFILES = 100;

const acquireSpeakerLock = createLock("apogee-speaker-profiles");

async function withSpeakerLock(fn) {
  const release = await acquireSpeakerLock();
  try {
    return await fn();
  } finally {
    release();
  }
}

function sanitizeMappings(raw) {
  const clean = {};
  if (!raw || typeof raw !== "object") return clean;
  for (const [speaker, rawName] of Object.entries(raw)) {
    if (!isGenericSpeakerLabel(speaker)) continue;
    const name = sanitizeSpeakerName(rawName);
    if (name) clean[speaker] = name;
  }
  return clean;
}

function readMappingsMap(stored) {
  return stored && typeof stored === "object" && !Array.isArray(stored)
    ? stored
    : {};
}

export async function getRememberedSpeakerMapping(transcriptHash) {
  if (
    typeof transcriptHash !== "string" ||
    !SHA256_HEX_RE.test(transcriptHash)
  ) {
    return null;
  }
  const result = await chrome.storage.local.get(MAPPINGS_KEY);
  const all = readMappingsMap(result?.[MAPPINGS_KEY]);
  const entry = all[transcriptHash];
  if (!entry || typeof entry !== "object") return null;
  const mappings = sanitizeMappings(entry.mappings);
  if (Object.keys(mappings).length === 0) return null;
  return {
    transcriptHash,
    mappings,
    updatedAt: Number(entry.updatedAt) || 0,
  };
}

export async function saveRememberedSpeakerMapping(
  transcriptHash,
  mappings,
  { now = Date.now() } = {},
) {
  if (
    typeof transcriptHash !== "string" ||
    !SHA256_HEX_RE.test(transcriptHash)
  ) {
    return false;
  }
  const settings = await getSettings();
  if (settings.saveHistory === false) {
    return false;
  }
  const clean = sanitizeMappings(mappings);
  if (Object.keys(clean).length === 0) {
    return false;
  }

  return withSpeakerLock(async () => {
    const result = await chrome.storage.local.get(MAPPINGS_KEY);
    const next = { ...readMappingsMap(result?.[MAPPINGS_KEY]) };
    next[transcriptHash] = {
      mappings: clean,
      updatedAt: Number.isFinite(now) ? now : Date.now(),
    };

    const entries = Object.entries(next);
    if (entries.length > MAX_SPEAKER_MAPPINGS) {
      entries.sort(
        (a, b) =>
          (Number(a[1]?.updatedAt) || 0) - (Number(b[1]?.updatedAt) || 0),
      );
      const keep = entries.slice(entries.length - MAX_SPEAKER_MAPPINGS);
      const trimmed = {};
      for (const [hash, value] of keep) trimmed[hash] = value;
      await chrome.storage.local.set({ [MAPPINGS_KEY]: trimmed });
    } else {
      await chrome.storage.local.set({ [MAPPINGS_KEY]: next });
    }
    return true;
  });
}

export async function deleteRememberedSpeakerMapping(transcriptHash) {
  if (
    typeof transcriptHash !== "string" ||
    !SHA256_HEX_RE.test(transcriptHash)
  ) {
    return;
  }
  await withSpeakerLock(async () => {
    const result = await chrome.storage.local.get(MAPPINGS_KEY);
    const next = { ...readMappingsMap(result?.[MAPPINGS_KEY]) };
    if (!Object.hasOwn(next, transcriptHash)) return;
    delete next[transcriptHash];
    await chrome.storage.local.set({ [MAPPINGS_KEY]: next });
  });
}

export async function listSpeakerProfiles() {
  const result = await chrome.storage.local.get(PROFILES_KEY);
  return normalizeSpeakerProfiles(result?.[PROFILES_KEY], MAX_SPEAKER_PROFILES);
}

export async function saveSpeakerProfiles(input) {
  const profiles = normalizeSpeakerProfiles(input, MAX_SPEAKER_PROFILES);
  await withSpeakerLock(async () => {
    await chrome.storage.local.set({ [PROFILES_KEY]: profiles });
  });
  return profiles;
}

export async function clearSpeakerMappings() {
  await withSpeakerLock(async () => {
    await chrome.storage.local.remove(MAPPINGS_KEY);
  });
}

export async function clearSpeakerIdentityData() {
  await withSpeakerLock(async () => {
    await chrome.storage.local.remove([MAPPINGS_KEY, PROFILES_KEY]);
  });
}
