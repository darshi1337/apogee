import test from "node:test";
import assert from "node:assert";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, loadConfigFromFile } from "vite";
import { WEBLLM_MODELS } from "../../lib/constants.js";
import { ensureModelLibs } from "../../scripts/model-libs.mjs";

const extensionDir = fileURLToPath(new URL("../..", import.meta.url));

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fakeModelFixtures() {
  const bytesByFile = new Map();
  const expectedHashes = {};
  for (const model of WEBLLM_MODELS) {
    const bytes = Buffer.from(`fake-wasm:${model.lib}`);
    bytesByFile.set(model.lib, bytes);
    expectedHashes[model.lib] = createHash("sha256")
      .update(bytes)
      .digest("hex");
  }
  return { bytesByFile, expectedHashes };
}

function okResponse(bytes) {
  return {
    ok: true,
    status: 200,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

function fileFromUrl(url) {
  return url.slice(url.lastIndexOf("/") + 1);
}

test("ensureModelLibs retries transient HTTP and network failures", async (t) => {
  const cacheDir = tempDir(t, "apogee-model-libs-retry-");
  const { bytesByFile, expectedHashes } = fakeModelFixtures();
  const attemptsByFile = new Map();
  const delays = [];

  const libs = await ensureModelLibs({
    cacheDir,
    expectedHashes,
    maxAttempts: 4,
    baseDelayMs: 100,
    timeoutMs: 0,
    sleepFn: async (ms) => delays.push(ms),
    logFn: () => {},
    fetchFn: async (url) => {
      const file = fileFromUrl(url);
      const count = (attemptsByFile.get(file) ?? 0) + 1;
      attemptsByFile.set(file, count);
      if (file === WEBLLM_MODELS[0].lib && count === 1) {
        return { ok: false, status: 429 };
      }
      if (file === WEBLLM_MODELS[0].lib && count === 2) {
        throw new TypeError("fetch failed");
      }
      if (file === WEBLLM_MODELS[1].lib && count === 1) {
        return { ok: false, status: 503 };
      }
      return okResponse(bytesByFile.get(file));
    },
  });

  assert.strictEqual(libs.length, WEBLLM_MODELS.length);
  assert.strictEqual(attemptsByFile.get(WEBLLM_MODELS[0].lib), 3);
  assert.strictEqual(attemptsByFile.get(WEBLLM_MODELS[1].lib), 2);
  assert.deepStrictEqual(delays, [100, 200, 100]);
});

test("ensureModelLibs fails immediately on non-retryable HTTP errors", async (t) => {
  const cacheDir = tempDir(t, "apogee-model-libs-404-");
  let attempts = 0;

  await assert.rejects(
    ensureModelLibs({
      cacheDir,
      maxAttempts: 4,
      baseDelayMs: 10,
      timeoutMs: 0,
      sleepFn: async () => {
        throw new Error("sleep must not be called for HTTP 404");
      },
      logFn: () => {},
      fetchFn: async () => {
        attempts += 1;
        return { ok: false, status: 404 };
      },
    }),
    /HTTP 404/,
  );

  assert.strictEqual(attempts, 1);
});

test("ensureModelLibs rejects integrity mismatches without caching bad bytes", async (t) => {
  const cacheDir = tempDir(t, "apogee-model-libs-sha-");
  const badFile = WEBLLM_MODELS[0].lib;
  const badBytes = Buffer.from("corrupted wasm payload");
  const expectedBadHash = createHash("sha256").update(badBytes).digest("hex");

  await assert.rejects(
    ensureModelLibs({
      cacheDir,
      maxAttempts: 3,
      baseDelayMs: 10,
      timeoutMs: 0,
      sleepFn: async () => {
        throw new Error("sleep must not be called for integrity failures");
      },
      logFn: () => {},
      fetchFn: async () => okResponse(badBytes),
    }),
    new RegExp(`Integrity check FAILED for ${badFile}:.*${expectedBadHash}`),
  );

  assert.strictEqual(existsSync(resolve(cacheDir, badFile)), false);
});

test("ensureModelLibs throws after exhausting maxAttempts", async (t) => {
  const cacheDir = tempDir(t, "apogee-model-libs-exhaust-");
  const delays = [];
  let attempts = 0;

  await assert.rejects(
    ensureModelLibs({
      cacheDir,
      maxAttempts: 3,
      baseDelayMs: 50,
      timeoutMs: 0,
      sleepFn: async (ms) => delays.push(ms),
      logFn: () => {},
      fetchFn: async () => {
        attempts += 1;
        return { ok: false, status: 503 };
      },
    }),
    /after 3 attempts:.*HTTP 503/,
  );

  assert.strictEqual(attempts, 3);
  assert.deepStrictEqual(delays, [50, 100]);
});

test("ensureModelLibs reuses verified cached files without fetching", async (t) => {
  const cacheDir = tempDir(t, "apogee-model-libs-cache-");
  const { bytesByFile, expectedHashes } = fakeModelFixtures();
  for (const [file, bytes] of bytesByFile) {
    writeFileSync(resolve(cacheDir, file), bytes);
  }

  let attempts = 0;
  const libs = await ensureModelLibs({
    cacheDir,
    expectedHashes,
    timeoutMs: 0,
    logFn: () => {},
    fetchFn: async () => {
      attempts += 1;
      throw new Error("fetch must not be called when cache is valid");
    },
  });

  assert.strictEqual(libs.length, WEBLLM_MODELS.length);
  assert.strictEqual(attempts, 0);
});

test("copy-static skips closeBundle when an earlier plugin fails buildStart", async (t) => {
  const outDir = tempDir(t, "apogee-copy-static-fail-");
  const loaded = await loadConfigFromFile(
    { command: "build", mode: "chrome" },
    resolve(extensionDir, "vite.config.js"),
    extensionDir,
    "silent",
    undefined,
    "bundle",
  );
  assert.ok(loaded, "vite.config.js must load");

  const copyStatic = loaded.config.plugins.find(
    (plugin) => plugin?.name === "copy-static",
  );
  assert.ok(copyStatic, "vite.config.js must register copy-static");

  await assert.rejects(
    build({
      configFile: false,
      root: extensionDir,
      build: {
        outDir,
        emptyOutDir: true,
        rollupOptions: {
          input: resolve(extensionDir, "ui/app.js"),
        },
      },
      plugins: [
        copyStatic,
        {
          name: "fail-build-start",
          buildStart() {
            throw new Error("simulated download failure");
          },
        },
      ],
      logLevel: "silent",
    }),
    /simulated download failure/,
  );

  assert.strictEqual(existsSync(resolve(outDir, "manifest.json")), false);
});
