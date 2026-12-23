import { MAX_UPLOAD_FILE_BYTES } from "../extract/fileLimits.js";
import { sha256Hex } from "../util/hash.js";
import { createLock } from "../util/mutex.js";
import { isPrivateUrl } from "./pageCache.js";

export const MEDIA_CACHE_DB_NAME = "apogee-media-cache";
export const MEDIA_CACHE_DB_VERSION = 1;
export const MEDIA_CACHE_STORE = "entries";

export const MEDIA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const MEDIA_CACHE_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
export const MEDIA_CACHE_MAX_ENTRY_BYTES = MAX_UPLOAD_FILE_BYTES;

const acquireMediaCacheLock = createLock("apogee-media-cache");

export function isCacheableCacheControl(cacheControl) {
  if (typeof cacheControl !== "string" || !cacheControl.trim()) return true;
  const lower = cacheControl.toLowerCase();
  return !/\bno-store\b/.test(lower) && !/\bprivate\b/.test(lower);
}

async function hashBytesSha256(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest("SHA-256", view);
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(view).digest("hex");
}

function openMediaCacheDb() {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_CACHE_DB_NAME, MEDIA_CACHE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_CACHE_STORE)) {
        db.createObjectStore(MEDIA_CACHE_STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error("Failed to open media cache DB"));
  });
}

function idbRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error("IndexedDB request failed"));
  });
}

export function createIndexedDbBackend() {
  return {
    async get(key) {
      const db = await openMediaCacheDb();
      if (!db) return null;
      try {
        const tx = db.transaction(MEDIA_CACHE_STORE, "readonly");
        return (
          (await idbRequest(tx.objectStore(MEDIA_CACHE_STORE).get(key))) || null
        );
      } finally {
        db.close();
      }
    },
    async put(entry) {
      const db = await openMediaCacheDb();
      if (!db) return false;
      try {
        const tx = db.transaction(MEDIA_CACHE_STORE, "readwrite");
        await idbRequest(tx.objectStore(MEDIA_CACHE_STORE).put(entry));
        return true;
      } finally {
        db.close();
      }
    },
    async delete(key) {
      const db = await openMediaCacheDb();
      if (!db) return;
      try {
        const tx = db.transaction(MEDIA_CACHE_STORE, "readwrite");
        await idbRequest(tx.objectStore(MEDIA_CACHE_STORE).delete(key));
      } finally {
        db.close();
      }
    },
    async list() {
      const db = await openMediaCacheDb();
      if (!db) return [];
      try {
        const tx = db.transaction(MEDIA_CACHE_STORE, "readonly");
        return (
          (await idbRequest(tx.objectStore(MEDIA_CACHE_STORE).getAll())) || []
        );
      } finally {
        db.close();
      }
    },
    async clear() {
      const db = await openMediaCacheDb();
      if (!db) return 0;
      try {
        const tx = db.transaction(MEDIA_CACHE_STORE, "readwrite");
        const store = tx.objectStore(MEDIA_CACHE_STORE);
        const count = await idbRequest(store.count());
        await idbRequest(store.clear());
        return count;
      } finally {
        db.close();
      }
    },
  };
}

let defaultBackend = createIndexedDbBackend();

export function createMediaCache({
  backend = defaultBackend,
  ttlMs = MEDIA_CACHE_TTL_MS,
  maxBytes = MEDIA_CACHE_MAX_BYTES,
  maxEntryBytes = MEDIA_CACHE_MAX_ENTRY_BYTES,
  isPrivate = isPrivateUrl,
  now = () => Date.now(),
} = {}) {
  async function get(url) {
    if (!url || typeof url !== "string") return null;
    if (await isPrivate(url)) return null;

    const key = await sha256Hex(url);
    const release = await acquireMediaCacheLock();
    try {
      const entry = await backend.get(key);
      if (!entry) return null;

      const currentTime = now();
      if (
        typeof entry.timestamp !== "number" ||
        currentTime - entry.timestamp > ttlMs
      ) {
        await backend.delete(key);
        return null;
      }

      const rawBytes =
        entry.bytes instanceof Uint8Array
          ? entry.bytes
          : entry.bytes instanceof ArrayBuffer
            ? new Uint8Array(entry.bytes)
            : null;

      if (
        !rawBytes ||
        rawBytes.byteLength === 0 ||
        rawBytes.byteLength !== entry.size ||
        typeof entry.sha256 !== "string"
      ) {
        await backend.delete(key);
        return null;
      }

      const actualHash = await hashBytesSha256(rawBytes);
      if (actualHash !== entry.sha256) {
        await backend.delete(key);
        return null;
      }

      // Update LRU access timestamp
      const touched = {
        ...entry,
        bytes: rawBytes,
        lastAccessedAt: currentTime,
      };
      await backend.put(touched).catch(() => {});

      return {
        url: entry.url,
        contentType: entry.contentType || "application/octet-stream",
        size: entry.size,
        timestamp: entry.timestamp,
        bytes: rawBytes,
      };
    } catch {
      return null;
    } finally {
      release();
    }
  }

  async function put(
    url,
    { bytes, contentType = "application/octet-stream", cacheControl = "" } = {},
  ) {
    if (!url || typeof url !== "string") return false;
    if (await isPrivate(url)) return false;
    if (!isCacheableCacheControl(cacheControl)) return false;

    const view =
      bytes instanceof Uint8Array
        ? bytes
        : bytes instanceof ArrayBuffer
          ? new Uint8Array(bytes)
          : null;
    if (!view || view.byteLength === 0) return false;
    if (view.byteLength > maxEntryBytes || view.byteLength > maxBytes) {
      return false;
    }

    const key = await sha256Hex(url);
    const sha256 = await hashBytesSha256(view);
    const currentTime = now();

    const release = await acquireMediaCacheLock();
    try {
      const existing = await backend.list();
      let totalSize = 0;
      const validOthers = [];

      for (const item of existing) {
        if (item.key === key) {
          await backend.delete(item.key);
          continue;
        }
        if (
          typeof item.timestamp !== "number" ||
          currentTime - item.timestamp > ttlMs
        ) {
          await backend.delete(item.key);
          continue;
        }
        const itemSize = typeof item.size === "number" ? item.size : 0;
        totalSize += itemSize;
        validOthers.push(item);
      }

      // LRU eviction: oldest lastAccessedAt first
      validOthers.sort(
        (a, b) =>
          (a.lastAccessedAt ?? a.timestamp ?? 0) -
          (b.lastAccessedAt ?? b.timestamp ?? 0),
      );

      while (totalSize + view.byteLength > maxBytes && validOthers.length > 0) {
        const victim = validOthers.shift();
        await backend.delete(victim.key);
        totalSize -= typeof victim.size === "number" ? victim.size : 0;
      }

      const entry = {
        key,
        url,
        contentType,
        size: view.byteLength,
        timestamp: currentTime,
        lastAccessedAt: currentTime,
        sha256,
        bytes: view,
      };

      try {
        return await backend.put(entry);
      } catch (err) {
        if (err?.name === "QuotaExceededError" && validOthers.length > 0) {
          // Evict half of remaining LRU entries and retry once
          const evictCount = Math.max(1, Math.ceil(validOthers.length / 2));
          for (let i = 0; i < evictCount; i++) {
            const victim = validOthers.shift();
            if (victim) await backend.delete(victim.key);
          }
          return await backend.put(entry).catch(() => false);
        }
        return false;
      }
    } finally {
      release();
    }
  }

  async function clear() {
    const release = await acquireMediaCacheLock();
    try {
      return await backend.clear();
    } finally {
      release();
    }
  }

  return { get, put, clear };
}

const defaultCache = createMediaCache();

export function getCachedMedia(url) {
  return defaultCache.get(url);
}

export function putCachedMedia(url, payload) {
  return defaultCache.put(url, payload);
}

export function clearMediaCache() {
  return defaultCache.clear();
}
