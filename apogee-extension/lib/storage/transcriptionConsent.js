import { createLock } from "../util/mutex.js";
import { UserFacingError } from "../util/userError.js";
import { t } from "../util/i18n.js";

import { getTranscriptionProvider } from "../engines/transcriptionProviders.js";

const STORAGE_PREFIX = "transcriptionConsent:";
const activeRequests = new Map();
const consentLock = createLock("apogee-transcription-consent");

const TRANSCRIPTION_DATA_PERMISSIONS = [
  "authenticationInfo",
  "websiteContent",
  "personalCommunications",
];

function consentKey(provider) {
  getTranscriptionProvider(provider);
  return `${STORAGE_PREFIX}${provider}`;
}

export async function hasTranscriptionConsent(provider) {
  const key = consentKey(provider);
  const stored = await chrome.storage.local.get(key);

  return stored[key] === true;
}

export async function grantTranscriptionConsent(
  provider,
  validate = async () => {},
) {
  const key = consentKey(provider);
  const release = await consentLock({ timeout: 5000 });

  try {
    await validate();

    await chrome.storage.local.set({
      [key]: true,
    });
  } finally {
    release();
  }
}

export async function updateTranscriptionCredentials(provider, update) {
  const key = consentKey(provider);

  abortTranscriptionRequests(provider);

  const release = await consentLock({ timeout: 5000 });

  try {
    await chrome.storage.local.remove(key);
    await update();
  } finally {
    abortTranscriptionRequests(provider);
    release();
  }
}

export async function revokeTranscriptionConsent(provider) {
  await updateTranscriptionCredentials(provider, async () => {});
}

export async function requireTranscriptionConsent(provider) {
  if (!(await hasTranscriptionConsent(provider))) {
    throw new UserFacingError(t("transcriptionCloudConsentRequired"));
  }
}

function transcriptionPermissions(provider) {
  const { origin } = getTranscriptionProvider(provider);

  const permissions = {
    origins: [`${origin}/*`],
  };

  if (process.env.TARGET_BROWSER === "firefox") {
    permissions.data_collection = TRANSCRIPTION_DATA_PERMISSIONS;
  }

  return permissions;
}

export async function requestTranscriptionPermission(provider) {
  if (!chrome.permissions?.request) {
    return false;
  }

  return chrome.permissions.request(transcriptionPermissions(provider));
}

export async function hasTranscriptionPermission(provider) {
  if (!chrome.permissions?.contains) {
    return false;
  }

  return chrome.permissions.contains(transcriptionPermissions(provider));
}

export async function requireTranscriptionAuthorization(provider) {
  await requireTranscriptionConsent(provider);

  if (!(await hasTranscriptionPermission(provider))) {
    throw new UserFacingError(t("transcriptionCloudPermissionRequired"));
  }
}

export async function startAuthorizedTranscription(
  provider,
  startRequest,
  signal,
) {
  const release = await consentLock({
    timeout: 5000,
    signal,
  });

  try {
    signal?.throwIfAborted();

    await requireTranscriptionAuthorization(provider);

    signal?.throwIfAborted();

    return startRequest();
  } finally {
    release();
  }
}

function permissionRemovalAffectsProvider(removed, provider) {
  if (!removed || typeof removed !== "object") return true;

  const expected = transcriptionPermissions(provider);
  const origins = Array.isArray(removed.origins) ? removed.origins : [];

  if (origins.some((origin) => expected.origins.includes(origin))) {
    return true;
  }

  const dataCollection = Array.isArray(removed.data_collection)
    ? removed.data_collection
    : [];
  const expectedData = expected.data_collection || [];

  return dataCollection.some((permission) => expectedData.includes(permission));
}

export function registerTranscriptionRequest(provider) {
  getTranscriptionProvider(provider);

  const controller = new AbortController();

  const permissionEvent = globalThis.chrome?.permissions?.onRemoved;

  const onPermissionRemoved = (removed) => {
    if (permissionRemovalAffectsProvider(removed, provider)) {
      controller.abort();
    }
  };

  permissionEvent?.addListener(onPermissionRemoved);

  if (!activeRequests.has(provider)) {
    activeRequests.set(provider, new Set());
  }

  activeRequests.get(provider).add(controller);

  return {
    signal: controller.signal,

    release() {
      permissionEvent?.removeListener?.(onPermissionRemoved);
      const requests = activeRequests.get(provider);

      requests?.delete(controller);

      if (requests?.size === 0) {
        activeRequests.delete(provider);
      }
    },
  };
}

export function abortTranscriptionRequests(provider) {
  const requests = activeRequests.get(provider);

  if (!requests) return;

  for (const controller of requests) {
    controller.abort();
  }

  activeRequests.delete(provider);
}

globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
  if (area !== "local") return;

  for (const [key, change] of Object.entries(changes)) {
    if (key.startsWith(STORAGE_PREFIX) && change.newValue !== true) {
      const provider = key.slice(STORAGE_PREFIX.length);

      abortTranscriptionRequests(provider);
    }
  }
});
