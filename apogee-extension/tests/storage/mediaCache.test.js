import test from "node:test";
import assert from "node:assert/strict";
import {
  createMediaCache,
  isCacheableCacheControl,
} from "../../lib/storage/mediaCache.js";
import { isSensitiveUrl } from "../../lib/storage/pageCache.js";

function createMemoryBackend() {
  const map = new Map();
  return {
    map,
    async get(key) {
      return map.get(key) || null;
    },
    async put(entry) {
      map.set(entry.key, entry);
      return true;
    },
    async delete(key) {
      map.delete(key);
    },
    async list() {
      return [...map.values()];
    },
    async clear() {
      const count = map.size;
      map.clear();
      return count;
    },
  };
}

test("mediaCache hits on second read with matching metadata and bytes", async () => {
  const backend = createMemoryBackend();
  let clock = 1000;
  const cache = createMediaCache({
    backend,
    isPrivate: async () => false,
    now: () => clock,
  });

  const url = "https://example.com/paper.pdf";
  const payload = new Uint8Array([1, 2, 3, 4, 5]);
  const stored = await cache.put(url, {
    bytes: payload,
    contentType: "application/pdf",
    cacheControl: "public, max-age=3600",
  });
  assert.equal(stored, true);

  clock = 2000;
  const hit = await cache.get(url);
  assert.ok(hit);
  assert.equal(hit.url, url);
  assert.equal(hit.contentType, "application/pdf");
  assert.equal(hit.size, 5);
  assert.equal(hit.timestamp, 1000);
  assert.deepEqual([...hit.bytes], [1, 2, 3, 4, 5]);
});

test("mediaCache expires entries past TTL and deletes them", async () => {
  const backend = createMemoryBackend();
  let clock = 1000;
  const cache = createMediaCache({
    backend,
    ttlMs: 5000,
    isPrivate: async () => false,
    now: () => clock,
  });

  const url = "https://example.com/slides.pdf";
  await cache.put(url, { bytes: new Uint8Array([10, 20, 30]) });

  clock = 6001;
  const expired = await cache.get(url);
  assert.equal(expired, null);
  assert.equal(backend.map.size, 0);
});

test("mediaCache enforces size cap with LRU eviction", async () => {
  const backend = createMemoryBackend();
  let clock = 100;
  const cache = createMediaCache({
    backend,
    maxBytes: 10,
    maxEntryBytes: 10,
    isPrivate: async () => false,
    now: () => clock,
  });

  await cache.put("https://example.com/a.pdf", {
    bytes: new Uint8Array(4).fill(1),
  });
  clock = 200;
  await cache.put("https://example.com/b.pdf", {
    bytes: new Uint8Array(4).fill(2),
  });

  // Touch a.pdf so b.pdf becomes least recently used
  clock = 300;
  assert.ok(await cache.get("https://example.com/a.pdf"));

  // Adding c.pdf (4 bytes) exceeds 10 bytes (4 + 4 + 4 = 12), so b.pdf must be evicted
  clock = 400;
  await cache.put("https://example.com/c.pdf", {
    bytes: new Uint8Array(4).fill(3),
  });

  assert.equal(await cache.get("https://example.com/b.pdf"), null);
  assert.ok(await cache.get("https://example.com/a.pdf"));
  assert.ok(await cache.get("https://example.com/c.pdf"));
});

test("mediaCache detects corrupt bytes and falls back to miss", async () => {
  const backend = createMemoryBackend();
  const cache = createMediaCache({
    backend,
    isPrivate: async () => false,
  });

  const url = "https://example.com/corrupt.pdf";
  await cache.put(url, { bytes: new Uint8Array([7, 8, 9]) });

  // Tamper with stored bytes without updating sha256
  const [storedEntry] = [...backend.map.values()];
  storedEntry.bytes = new Uint8Array([7, 8, 99]);

  const result = await cache.get(url);
  assert.equal(result, null);
  assert.equal(backend.map.size, 0);
});

test("mediaCache excludes sensitive hosts and no-store/private responses", async () => {
  const backend = createMemoryBackend();
  const cache = createMediaCache({
    backend,
    isPrivate: async (u) => isSensitiveUrl(u),
  });

  const sensitiveResult = await cache.put(
    "https://mail.google.com/secret.pdf",
    {
      bytes: new Uint8Array([1, 2, 3]),
    },
  );
  assert.equal(sensitiveResult, false);
  assert.equal(await cache.get("https://mail.google.com/secret.pdf"), null);

  assert.equal(isCacheableCacheControl("no-store, max-age=0"), false);
  assert.equal(isCacheableCacheControl("private, max-age=60"), false);
  assert.equal(isCacheableCacheControl("public, max-age=60"), true);

  const noStoreResult = await cache.put("https://example.com/no-store.pdf", {
    bytes: new Uint8Array([1, 2, 3]),
    cacheControl: "no-store",
  });
  assert.equal(noStoreResult, false);
});

test("mediaCache clears all entries on clear()", async () => {
  const backend = createMemoryBackend();
  const cache = createMediaCache({
    backend,
    isPrivate: async () => false,
  });

  await cache.put("https://example.com/1.pdf", { bytes: new Uint8Array([1]) });
  await cache.put("https://example.com/2.pdf", { bytes: new Uint8Array([2]) });
  assert.equal(backend.map.size, 2);

  const cleared = await cache.clear();
  assert.equal(cleared, 2);
  assert.equal(backend.map.size, 0);
});
