import test from "node:test";
import assert from "node:assert";

import {
  hashUrl,
  getSummaryCacheKey,
  getSummaryCacheKeyForSettings,
  getPromptsCacheKey,
  getContentCacheKey,
  parseSummaryCacheKey,
  persistSummary,
  persistSummaryIfAllowed,
  persistContent,
  clearCachedPages,
  removeCachedSummary,
  getSummaryContentHash,
  findReusableSummary,
  getCachedSummary,
  sweepExpiredSummaries,
  SUMMARY_TTL_MS,
  isSensitiveUrl,
  isSensitiveTitle,
  sanitizeTitleForStorage,
  isPrivateUrl,
  parsePrivateHosts,
  matchesPrivateHost,
  shouldPersist,
  estimateByteSize,
  StorageQuotaError,
  MAX_CACHED_PAGES,
  MAX_CACHE_BYTES,
  MAX_ENTRY_BYTES,
} from "../../lib/storage/pageCache.js";

test("remote summary keys isolate providers and preserve local identities", async () => {
  const url = "https://example.com/provider-cache";
  const model = "same/model:version";
  const settings = {
    responseFormat: "bullets",
    summaryLanguage: "auto",
    translationEngine: "opus",
    customInstructions: "Explain clearly",
  };
  const local = await getSummaryCacheKeyForSettings(
    url,
    { ...settings, provider: "local" },
    model,
    "cost",
  );
  assert.strictEqual(
    local,
    await getSummaryCacheKey(
      url,
      "bullets",
      model,
      "auto",
      settings.customInstructions,
      "opus",
      "cost",
    ),
  );
  const keys = [local];
  for (const providerType of ["openrouter", "opencode"]) {
    const key = await getSummaryCacheKeyForSettings(
      url,
      { ...settings, provider: providerType },
      model,
      "cost",
    );
    keys.push(key);
    assert.deepStrictEqual(parseSummaryCacheKey(key), {
      format: "bullets",
      language: "auto",
      model,
      providerType,
    });
  }
  assert.strictEqual(new Set(keys).size, 3);
});

function installFakeStorage(initial = {}) {
  const data = { ...initial };
  globalThis.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          if (keys == null) return { ...data };
          if (typeof keys === "string") return { [keys]: data[keys] };
          if (Array.isArray(keys)) {
            const out = {};
            for (const k of keys) out[k] = data[k];
            return out;
          }
          return { ...data };
        },
        set: async (obj) => {
          Object.assign(data, obj);
        },
        remove: async (keys) => {
          for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
        },
      },
    },
  };
  return data;
}

test("hashUrl is deterministic and distinguishes different URLs", async () => {
  assert.strictEqual(
    await hashUrl("https://example.com/a"),
    await hashUrl("https://example.com/a"),
  );
  assert.notStrictEqual(
    await hashUrl("https://example.com/a"),
    await hashUrl("https://example.com/b"),
  );
});

test("hashUrl keeps no readable trace of the url it came from", async () => {
  const hash = await hashUrl("https://example.com/reset?token=hunter2");
  assert.match(hash, /^[0-9a-f]{32}$/);
  assert.ok(!hash.includes("hunter2"));
  assert.ok(!hash.includes("example"));
});

test("cache key helpers embed the hashed url and are namespaced by kind", async () => {
  const url = "https://example.com/article";
  const hash = await hashUrl(url);
  assert.strictEqual(
    await getSummaryCacheKey(url, "bullets", "model-x"),
    `summary:bullets:auto:model-x:opus:${hash}`,
  );
  assert.strictEqual(
    await getSummaryCacheKey(url, "bullets", "model-x", "es"),
    `summary:bullets:es:model-x:opus:${hash}`,
  );
  assert.strictEqual(
    await getPromptsCacheKey(url, "model-x"),
    `suggested-prompts:auto:model-x:opus:${hash}`,
  );
  assert.strictEqual(
    await getPromptsCacheKey(url, "model-x", "es"),
    `suggested-prompts:es:model-x:opus:${hash}`,
  );
  assert.strictEqual(await getContentCacheKey(url), `content:${hash}`);
});

test("parseSummaryCacheKey recovers format, language, and model", async () => {
  const url = "https://example.com/article";
  assert.deepStrictEqual(
    parseSummaryCacheKey(await getSummaryCacheKey(url, "bullets", "model-x")),
    { format: "bullets", language: "auto", model: "model-x" },
  );
  assert.deepStrictEqual(
    parseSummaryCacheKey(
      await getSummaryCacheKey(url, "bullets", "model-x", "es"),
    ),
    { format: "bullets", language: "es", model: "model-x" },
  );
});

test("parseSummaryCacheKey tolerates colons in the model and an instructions suffix", async () => {
  const url = "https://example.com/article";
  assert.deepStrictEqual(
    parseSummaryCacheKey(await getSummaryCacheKey(url, "bullets", "qwen3:8b")),
    { format: "bullets", language: "auto", model: "qwen3:8b" },
  );
  assert.deepStrictEqual(
    parseSummaryCacheKey(
      await getSummaryCacheKey(
        url,
        "bullets",
        "model-x",
        "auto",
        "Focus on the numbers",
      ),
    ),
    { format: "bullets", language: "auto", model: "model-x" },
  );
});

test("parseSummaryCacheKey falls back to empty strings for foreign keys", () => {
  const fallback = { format: "", language: "", model: "" };
  assert.deepStrictEqual(parseSummaryCacheKey("content:abc123"), fallback);
  assert.deepStrictEqual(parseSummaryCacheKey("summary:onlyone"), fallback);
  assert.deepStrictEqual(parseSummaryCacheKey(null), fallback);
  assert.deepStrictEqual(parseSummaryCacheKey(""), fallback);
});

test("cache keys change with the translation engine that shaped the output", async () => {
  const args = ["https://example.com/article", "bullets", "model-x", "bg", ""];
  // Prompts take their own argument list and read the format from context.
  const promptsKey = (translationEngine) =>
    getPromptsCacheKey(
      "https://example.com/article",
      "model-x",
      "bg",
      "",
      translationEngine,
      "",
      { responseFormat: "bullets" },
    );

  const llmSummary = await getSummaryCacheKey(...args, "llm");
  const opusSummary = await getSummaryCacheKey(...args, "opus");
  const llmPrompts = await promptsKey("llm");
  const opusPrompts = await promptsKey("opus");

  assert.notStrictEqual(llmSummary, opusSummary);
  assert.notStrictEqual(llmPrompts, opusPrompts);
  assert.match(llmSummary, /:llm:/);
  assert.match(opusSummary, /:opus:/);
});

test("cache keys change with the custom instructions that shaped the prompt", async () => {
  const url = "https://example.com/article";
  const base = await getSummaryCacheKey(url, "bullets", "model-x", "auto");
  const withInstructions = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "Focus on the numbers",
  );
  const withOtherInstructions = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "Focus on the argument",
  );

  assert.notStrictEqual(base, withInstructions);
  assert.notStrictEqual(withInstructions, withOtherInstructions);
  assert.strictEqual(
    withInstructions,
    await getSummaryCacheKey(
      url,
      "bullets",
      "model-x",
      "auto",
      "Focus on the numbers",
    ),
  );

  assert.notStrictEqual(
    await getPromptsCacheKey(url, "model-x", "auto", "Focus on the numbers"),
    await getPromptsCacheKey(url, "model-x", "auto"),
  );
});

test("empty or whitespace-only instructions omit the instructions suffix", async () => {
  const url = "https://example.com/article";
  const hash = await hashUrl(url);

  for (const instructions of [undefined, "", "   \n  "]) {
    assert.strictEqual(
      await getSummaryCacheKey(url, "bullets", "model-x", "auto", instructions),
      `summary:bullets:auto:model-x:opus:${hash}`,
    );
    assert.strictEqual(
      await getPromptsCacheKey(url, "model-x", "auto", instructions),
      `suggested-prompts:auto:model-x:opus:${hash}`,
    );
  }
});

test("suggested-prompts keys differ by provider", async () => {
  const url = "https://example.com/article";

  const localKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { providerType: "local", pageType: "article" },
  );
  const webllmKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { providerType: "webllm", pageType: "article" },
  );

  assert.notStrictEqual(localKey, webllmKey);
});

test("suggested-prompts keys differ by page type", async () => {
  const url = "https://example.com/article";

  const articleKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { providerType: "local", pageType: "article" },
  );
  const selectionKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { providerType: "local", pageType: "selection" },
  );

  assert.notStrictEqual(articleKey, selectionKey);
});

test("suggested-prompts keys differ by selected text without exposing it", async () => {
  const url = "https://example.com/article";
  const context = {
    providerType: "local",
    pageType: "selection",
  };

  const firstText = "The first selected paragraph";
  const secondText = "A completely different paragraph";

  const firstKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { ...context, selectionText: firstText },
  );
  const secondKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { ...context, selectionText: secondText },
  );

  assert.notStrictEqual(firstKey, secondKey);
  assert.ok(!firstKey.includes(firstText));
  assert.ok(!secondKey.includes(secondText));
});

test("suggested-prompts keys differ by the response format that shaped the summary (#498)", async () => {
  const url = "https://example.com/article";

  const bulletsKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { responseFormat: "bullets" },
  );
  const proseKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { responseFormat: "prose" },
  );

  assert.notStrictEqual(bulletsKey, proseKey);
  assert.match(bulletsKey, /^suggested-prompts:bullets:/);
  assert.match(proseKey, /^suggested-prompts:prose:/);
});

test("a non-string selectionText cannot throw or scope a key (#497)", async () => {
  const url = "https://example.com/article";
  const context = { providerType: "local", pageType: "selection" };

  const emptyKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { ...context, selectionText: "" },
  );
  const numericKey = await getPromptsCacheKey(
    url,
    "model-x",
    "auto",
    "",
    undefined,
    "",
    { ...context, selectionText: 42 },
  );

  assert.strictEqual(numericKey, emptyKey);
});

test("cache keys keep no readable trace of the instructions they came from", async () => {
  const key = await getSummaryCacheKey(
    "https://example.com/article",
    "bullets",
    "model-x",
    "auto",
    "always mention hunter2",
  );
  assert.ok(!key.includes("hunter2"));
  assert.match(key, /:i[0-9a-f]{12}$/);
});

test("cache keys change with the focus keyword that shaped the prompt (#161)", async () => {
  const url = "https://example.com/article";
  const base = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "",
    "opus",
  );
  const withKeyword = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "",
    "opus",
    "battery pricing",
  );
  const withOtherKeyword = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "",
    "opus",
    "safety recalls",
  );

  assert.notStrictEqual(base, withKeyword);
  assert.notStrictEqual(withKeyword, withOtherKeyword);
  assert.strictEqual(
    withKeyword,
    await getSummaryCacheKey(
      url,
      "bullets",
      "model-x",
      "auto",
      "",
      "opus",
      "battery pricing",
    ),
  );

  assert.notStrictEqual(
    await getPromptsCacheKey(
      url,
      "model-x",
      "auto",
      "",
      "opus",
      "battery pricing",
    ),
    await getPromptsCacheKey(url, "model-x", "auto", "", "opus"),
  );
});

test("empty or whitespace-only focus keyword omits the keyword suffix (#161)", async () => {
  const url = "https://example.com/article";
  const hash = await hashUrl(url);

  for (const focusKeyword of [undefined, "", "   \n  "]) {
    assert.strictEqual(
      await getSummaryCacheKey(
        url,
        "bullets",
        "model-x",
        "auto",
        "",
        "opus",
        focusKeyword,
      ),
      `summary:bullets:auto:model-x:opus:${hash}`,
    );
  }
});

test("custom instructions and a focus keyword produce independent, combinable cache-key suffixes (#161)", async () => {
  const url = "https://example.com/article";
  const both = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "Focus on the numbers",
    "opus",
    "battery pricing",
  );
  assert.match(both, /:i[0-9a-f]{12}:k[0-9a-f]{12}$/);

  // Changing only the keyword leaves the instructions segment identical.
  const otherKeyword = await getSummaryCacheKey(
    url,
    "bullets",
    "model-x",
    "auto",
    "Focus on the numbers",
    "opus",
    "safety recalls",
  );
  const [bothInstructionsPart] = both.match(/:i[0-9a-f]{12}/);
  assert.ok(otherKeyword.includes(bothInstructionsPart));
  assert.notStrictEqual(both, otherKeyword);
});

test("parseSummaryCacheKey round-trips a key carrying a focus-keyword suffix, with and without instructions (#161)", async () => {
  const url = "https://example.com/article";
  const expected = { format: "bullets", language: "auto", model: "qwen3:8b" };

  assert.deepStrictEqual(
    parseSummaryCacheKey(
      await getSummaryCacheKey(
        url,
        "bullets",
        "qwen3:8b",
        "auto",
        "",
        "opus",
        "battery pricing",
      ),
    ),
    expected,
  );
  assert.deepStrictEqual(
    parseSummaryCacheKey(
      await getSummaryCacheKey(
        url,
        "bullets",
        "qwen3:8b",
        "auto",
        "Focus on the numbers",
        "opus",
        "battery pricing",
      ),
    ),
    expected,
  );
});

test("isSensitiveUrl matches known webmail/messaging hosts and their subdomains", () => {
  assert.ok(isSensitiveUrl("https://mail.google.com/mail/u/0/"));
  assert.ok(isSensitiveUrl("https://web.whatsapp.com/"));
  assert.ok(isSensitiveUrl("https://foo.teams.live.com/"));
  assert.ok(!isSensitiveUrl("https://example.com/"));
  assert.ok(!isSensitiveUrl("not a url at all"));
});

test("shouldPersist respects saveHistory for a non-sensitive host", async () => {
  installFakeStorage({ settings: { saveHistory: false } });
  assert.strictEqual(await shouldPersist("https://example.com/"), false);

  installFakeStorage({ settings: { saveHistory: true } });
  assert.strictEqual(await shouldPersist("https://example.com/"), true);
});

test("URL-less summaries can be persisted without throwing", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });

  assert.strictEqual(await shouldPersist(""), true);
  assert.strictEqual(
    await persistSummaryIfAllowed(
      "",
      "summary:local-paste",
      "suggested-prompts:local-paste",
      "A pasted summary.",
      "Pasted Text",
      null,
      { embedTextsFn: null },
    ),
    true,
  );
  assert.strictEqual(data["summary:local-paste"], "A pasted summary.");
});

test("shouldPersist is always false for a sensitive host, regardless of saveHistory", async () => {
  installFakeStorage({ settings: { saveHistory: true } });
  assert.strictEqual(await shouldPersist("https://mail.google.com/"), false);
});

test("parsePrivateHosts accepts the shapes people actually paste", () => {
  assert.deepStrictEqual(
    parsePrivateHosts("mail.example.com\nportal.myclinic.org"),
    ["mail.example.com", "portal.myclinic.org"],
  );
  assert.deepStrictEqual(parsePrivateHosts("https://mail.example.com/inbox"), [
    "mail.example.com",
  ]);
  assert.deepStrictEqual(parsePrivateHosts("*.example.com, www.example.org"), [
    "example.com",
    "example.org",
  ]);
  assert.deepStrictEqual(parsePrivateHosts("  \n  "), []);
  assert.deepStrictEqual(parsePrivateHosts(undefined), []);
  // A bare word is a typo, not a host, and must not match everything.
  assert.deepStrictEqual(parsePrivateHosts("localhost\nexample"), []);
});

test("private host entries tolerate pasted ports", () => {
  assert.deepStrictEqual(parsePrivateHosts("example.com:8443"), [
    "example.com",
  ]);
  assert.deepStrictEqual(parsePrivateHosts("https://example.com:8443/inbox"), [
    "example.com",
  ]);
  assert.ok(matchesPrivateHost("https://example.com/page", "example.com:8443"));
  assert.ok(
    matchesPrivateHost("https://mail.example.com/page", "example.com:8443"),
  );
  assert.ok(
    matchesPrivateHost(
      "https://example.com/page",
      "https://example.com:8443/inbox",
    ),
  );
  assert.ok(
    !matchesPrivateHost("https://notexample.com/page", "example.com:8443"),
  );
  assert.ok(
    !matchesPrivateHost(
      "https://example.com.evil.test/page",
      "example.com:8443",
    ),
  );
});

test("matchesPrivateHost covers subdomains but not lookalike hosts", () => {
  const list = "example.com";
  assert.ok(matchesPrivateHost("https://example.com/page", list));
  assert.ok(matchesPrivateHost("https://mail.example.com/page", list));
  assert.ok(!matchesPrivateHost("https://notexample.com/page", list));
  assert.ok(!matchesPrivateHost("https://example.com.evil.test/", list));
  assert.ok(!matchesPrivateHost("not a url", list));
  assert.ok(!matchesPrivateHost("https://example.com/", ""));
});

test("shouldPersist is false for a host the user marked private", async () => {
  installFakeStorage({
    settings: { saveHistory: true, privateHosts: "myclinic.org" },
  });
  assert.strictEqual(
    await shouldPersist("https://portal.myclinic.org/results"),
    false,
  );
  assert.strictEqual(await shouldPersist("https://example.com/"), true);
});

test("isPrivateUrl covers both lists and takes settings when given", async () => {
  installFakeStorage({ settings: { privateHosts: "myclinic.org" } });
  assert.strictEqual(await isPrivateUrl("https://mail.google.com/"), true);
  assert.strictEqual(await isPrivateUrl("https://portal.myclinic.org/"), true);
  assert.strictEqual(await isPrivateUrl("https://example.com/"), false);

  // Passing settings avoids a second storage read, and must behave the same.
  assert.strictEqual(
    await isPrivateUrl("https://portal.myclinic.org/", {
      privateHosts: "myclinic.org",
    }),
    true,
  );
});

test("persistSummary evicts the oldest entry once the FIFO cap is exceeded", async () => {
  const data = installFakeStorage();

  for (let i = 0; i < MAX_CACHED_PAGES + 1; i++) {
    await persistSummary(
      `summary-key-${i}`,
      `prompts-key-${i}`,
      `text ${i}`,
      `Title ${i}`,
    );
  }

  assert.strictEqual(data.cacheOrder.length, MAX_CACHED_PAGES);
  assert.ok(!data.cacheOrder.some((e) => e.s === "summary-key-0"));
  assert.strictEqual(data["summary-key-0"], undefined);
  assert.strictEqual(data["prompts-key-0"], undefined);
  assert.strictEqual(
    data[`summary-key-${MAX_CACHED_PAGES}`],
    `text ${MAX_CACHED_PAGES}`,
  );
});

test("persistSummary rolls back the write and keeps eviction targets when afterCommit fails", async () => {
  const data = installFakeStorage();
  for (let i = 0; i < MAX_CACHED_PAGES; i++) {
    await persistSummary(
      `summary-key-${i}`,
      `prompts-key-${i}`,
      `text ${i}`,
      `Title ${i}`,
    );
  }
  const beforeOrder = data.cacheOrder.map((entry) => ({ ...entry }));
  const beforeText = Object.fromEntries(
    beforeOrder.map((entry) => [entry.s, data[entry.s]]),
  );

  await assert.rejects(
    persistSummary("new-key", "new-prompts", "new text", "New", null, {
      afterCommit: () => {
        throw new Error("Revoked");
      },
    }),
    /Revoked/,
  );

  assert.strictEqual(data["new-key"], undefined);
  assert.deepStrictEqual(data.cacheOrder, beforeOrder);
  for (const [key, text] of Object.entries(beforeText)) {
    assert.strictEqual(data[key], text);
  }
  assert.strictEqual(data["summary-key-0"], "text 0");
});

test("persistSummary re-persisting the same cacheKey doesn't duplicate its order entry", async () => {
  const data = installFakeStorage();

  await persistSummary("k1", "p1", "first", "Title", null, {
    embedTextsFn: null,
  });
  await persistSummary("k1", "p1", "updated", "Title", null, {
    embedTextsFn: null,
  });

  assert.strictEqual(data.cacheOrder.length, 1);
  assert.strictEqual(data.k1, "updated");
});

test("persistSummary saves without a vector or embedder by default", async () => {
  const data = installFakeStorage();

  await persistSummary("k1", "p1", "summary text", "Title 1");

  assert.strictEqual(data.k1, "summary text");
  assert.strictEqual(data.cacheOrder.length, 1);
  assert.deepStrictEqual(data.cacheOrder[0], {
    s: "k1",
    p: "p1",
    t: "Title 1",
    at: data.cacheOrder[0].at,
    type: "",
    b: estimateByteSize("summary text") + estimateByteSize("Title 1"),
  });
});

test("persistSummary saves the page type in the index entry", async () => {
  const data = installFakeStorage();

  await persistSummary("k1", "p1", "summary text", "Title 1", null, {
    pageType: "wikipedia",
  });

  assert.strictEqual(data.cacheOrder[0].type, "wikipedia");
});

test("persistSummary never calls an embedder supplied in options", async (t) => {
  const data = installFakeStorage();
  const embedTextsFn = t.mock.fn(async () => [[0.1, 0.2, 0.3]]);

  await persistSummary("k1", "p1", "summary text", "Private title", null, {
    embedTextsFn,
    sensitive: true,
  });

  assert.strictEqual(embedTextsFn.mock.callCount(), 0);
  assert.strictEqual(data.k1, "summary text");
  assert.strictEqual(data.cacheOrder[0].t, "");
  assert.ok(!Object.hasOwn(data.cacheOrder[0], "v"));
});

test("persistSummary stores and accounts for a supplied vector", async () => {
  const data = installFakeStorage();
  const vector = [0.5, 0.6];

  await persistSummary("k1", "p1", "summary text", "Title 1", vector);

  assert.deepStrictEqual(data.cacheOrder[0].v, vector);
  assert.strictEqual(
    data.cacheOrder[0].b,
    estimateByteSize("summary text") +
      estimateByteSize("Title 1") +
      estimateByteSize(vector),
  );
});

test("persistSummary discards a stale vector when overwriting without one", async () => {
  const data = installFakeStorage();
  await persistSummary("k1", "p1", "first summary", "Title 1", [0.5, 0.6]);

  await persistSummary("k1", "p1", "updated summary", "Title 2");

  assert.strictEqual(data.k1, "updated summary");
  assert.strictEqual(data.cacheOrder.length, 1);
  assert.deepStrictEqual(data.cacheOrder[0], {
    s: "k1",
    p: "p1",
    t: "Title 2",
    at: data.cacheOrder[0].at,
    type: "",
    b: estimateByteSize("updated summary") + estimateByteSize("Title 2"),
  });
});

test("clearCachedPages removes stored history and leaves settings alone", async () => {
  const settings = { saveHistory: true, responseFormat: "bullets" };
  const data = installFakeStorage({ settings });

  await persistSummary(
    "summary:bullets:auto:m:abc",
    "suggested-prompts:auto:m:abc",
    "The board approved the merger.",
    "Board notes",
  );
  await chrome.storage.local.set({
    "suggested-prompts:auto:m:abc": ["What did they decide?"],
  });
  await persistContent("https://example.com/article", {
    title: "Board notes",
    content: "The board met on Tuesday.",
    type: "article",
  });

  const removed = await clearCachedPages();

  assert.ok(removed > 0);
  assert.deepStrictEqual(
    Object.keys(data).filter(
      (k) =>
        k.startsWith("summary:") ||
        k.startsWith("suggested-prompts:") ||
        k.startsWith("content:"),
    ),
    [],
  );
  assert.strictEqual(data.cacheOrder, undefined);
  assert.strictEqual(data.contentCacheOrder, undefined);
  assert.deepStrictEqual(data.settings, settings);
});

test("clearCachedPages on an empty store removes nothing", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });

  assert.strictEqual(await clearCachedPages(), 0);
  assert.deepStrictEqual(Object.keys(data), ["settings"]);
});

test("persistSummaryIfAllowed writes while history is still on", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });

  const saved = await persistSummaryIfAllowed(
    "https://example.com/article",
    "summary:k",
    "suggested-prompts:k",
    "Body",
    "Title",
  );

  assert.strictEqual(saved, true);
  assert.strictEqual(data["summary:k"], "Body");
});

test("persistSummaryIfAllowed drops the write when history goes off mid-job", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });
  const url = "https://example.com/article";

  // What the job captured when it started, a minute of generation ago.
  assert.strictEqual(await shouldPersist(url), true);
  // The user opens settings and turns history off while it is still running.
  data.settings = { saveHistory: false };

  const saved = await persistSummaryIfAllowed(
    url,
    "summary:k",
    "suggested-prompts:k",
    "Body",
    "Title",
  );

  assert.strictEqual(saved, false);
  assert.strictEqual(data["summary:k"], undefined);
  assert.strictEqual(data.cacheOrder, undefined);
});

test("persistSummaryIfAllowed drops the write when the host is marked private mid-job", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });
  const url = "https://portal.myclinic.org/results";

  assert.strictEqual(await shouldPersist(url), true);
  data.settings = { saveHistory: true, privateHosts: "myclinic.org" };

  assert.strictEqual(
    await persistSummaryIfAllowed(
      url,
      "summary:k",
      "suggested-prompts:k",
      "Body",
      "Title",
    ),
    false,
  );
  assert.strictEqual(data["summary:k"], undefined);
});

test("isSensitiveTitle detects sensitive page title patterns and excludes them from storage index", async () => {
  assert.strictEqual(isSensitiveTitle("Gmail - Inbox (3)"), true);
  assert.strictEqual(isSensitiveTitle("Bank Account Statement Summary"), true);
  assert.strictEqual(
    isSensitiveTitle("Patient Portal - Medical Records"),
    true,
  );
  assert.strictEqual(
    isSensitiveTitle("Understanding Quantum Computing"),
    false,
  );

  assert.strictEqual(await sanitizeTitleForStorage("Gmail - Inbox (3)"), "");
  assert.strictEqual(
    await sanitizeTitleForStorage("Understanding Quantum Computing"),
    "Understanding Quantum Computing",
  );

  const data = installFakeStorage({ settings: { saveHistory: true } });
  await persistSummary("k1", "p1", "summary body", "Gmail - Inbox", null, {});
  assert.strictEqual(data.cacheOrder[0].t, "");

  await persistSummary(
    "k2",
    "p2",
    "summary body 2",
    "Public Research Article",
    null,
    {},
  );
  assert.strictEqual(data.cacheOrder[1].t, "Public Research Article");
});

test("persistSummary evicts by bytes when a few large entries exceed the budget (#312)", async () => {
  const data = installFakeStorage();
  const big = "x".repeat(1_500_000); // ~1.5 MB each

  for (let i = 0; i < 4; i++) {
    await persistSummary(
      `big-key-${i}`,
      `big-prompts-${i}`,
      `${big}${i}`,
      `Title ${i}`,
      null,
      {
        embedTextsFn: null,
      },
    );
  }

  // 4 x ~1.5 MB clears the 4 MB budget with the count cap untouched.
  assert.ok(data.cacheOrder.length < 4);
  let total = 0;
  for (const e of data.cacheOrder) total += e.b;
  assert.ok(total <= MAX_CACHE_BYTES);
  assert.strictEqual(data["big-key-0"], undefined);
  assert.strictEqual(data["big-prompts-0"], undefined);
});

test("persistSummary rejects an entry over the per-entry byte cap with a user-visible error (#312)", async () => {
  installFakeStorage();
  const huge = "x".repeat(MAX_ENTRY_BYTES + 1);

  await assert.rejects(
    persistSummary("huge-key", "huge-prompts", huge, "Title", null, {
      embedTextsFn: null,
    }),
    (err) => err instanceof StorageQuotaError && /too large/.test(err.message),
  );
});

test("persistSummary maps a quota throw to a user-visible StorageQuotaError (#312)", async () => {
  installFakeStorage();
  const realSet = globalThis.chrome.storage.local.set;
  globalThis.chrome.storage.local.set = async () => {
    throw new Error("Quota exceeded");
  };
  try {
    await assert.rejects(
      persistSummary("k", "p", "text", "Title", null, {
        embedTextsFn: null,
      }),
      (err) =>
        err instanceof StorageQuotaError && /not saved/.test(err.message),
    );
  } finally {
    globalThis.chrome.storage.local.set = realSet;
  }
});

test("persistSummary measures legacy entries without sizes natively when available (#312)", async () => {
  const data = installFakeStorage({
    "legacy-key": "x".repeat(4_200_000),
    cacheOrder: [{ s: "legacy-key", p: null, t: "Legacy" }],
  });
  globalThis.chrome.storage.local.getBytesInUse = async (keys) => {
    const list = Array.isArray(keys) ? keys : [keys];
    return list.reduce(
      (n, k) => n + (typeof data[k] === "string" ? data[k].length : 0),
      0,
    );
  };

  await persistSummary("new-key", "new-prompts", "small", "New", null, {
    embedTextsFn: null,
  });

  // 4.2 MB legacy + small clears the budget with only 2 entries stored.
  assert.ok(!data.cacheOrder.some((e) => e.s === "legacy-key"));
  assert.strictEqual(data["legacy-key"], undefined);
  assert.strictEqual(data["new-key"], "small");
});

test("removeCachedSummary deletes keys and the index entry together (#313)", async () => {
  const data = installFakeStorage();
  await persistSummary("k1", "p1", "first", "One", null, {
    embedTextsFn: null,
  });
  await persistSummary("k2", "p2", "second", "Two", null, {
    embedTextsFn: null,
  });

  assert.strictEqual(await removeCachedSummary("k1"), true);
  assert.strictEqual(data.k1, undefined);
  assert.strictEqual(data.p1, undefined);
  assert.ok(!data.cacheOrder.some((e) => e.s === "k1"));
  assert.strictEqual(data.k2, "second");
  assert.strictEqual(await removeCachedSummary("missing"), false);
});

test("a delete racing a write leaves the index consistent (#313)", async () => {
  const data = installFakeStorage();
  await persistSummary("old", "old-p", "old text", "Old", null, {
    embedTextsFn: null,
  });

  await Promise.all([
    persistSummary("fresh", "fresh-p", "fresh text", "Fresh", null, {
      embedTextsFn: null,
    }),
    removeCachedSummary("old"),
  ]);

  for (const e of data.cacheOrder) {
    assert.ok(data[e.s] !== undefined, `index entry ${e.s} has its value`);
  }
  assert.ok(!data.cacheOrder.some((e) => e.s === "old"));
  assert.strictEqual(data.old, undefined);
});

test("clearCachedPages removes only indexed keys without a full-store scan (#312)", async () => {
  const data = installFakeStorage({ settings: { saveHistory: true } });
  await persistSummary(
    "summary:k",
    "suggested-prompts:k",
    "Body",
    "Title",
    null,
    {
      embedTextsFn: null,
    },
  );
  await persistContent("https://example.com/a", {
    title: "A",
    content: "text",
    type: "article",
  });

  let scanned = false;
  const realGet = globalThis.chrome.storage.local.get;
  globalThis.chrome.storage.local.get = async (keys) => {
    if (keys == null) scanned = true;
    return realGet(keys);
  };
  try {
    assert.ok((await clearCachedPages()) > 0);
  } finally {
    globalThis.chrome.storage.local.get = realGet;
  }

  assert.strictEqual(scanned, false);
  assert.deepStrictEqual(data.settings, { saveHistory: true });
});

test("estimateByteSize counts UTF-8 bytes, not characters", () => {
  assert.strictEqual(estimateByteSize("abc"), 3);
  assert.strictEqual(estimateByteSize("ä"), 2);
  assert.ok(estimateByteSize({ a: "x".repeat(100) }) > 100);
});

const HASH_SETTINGS = {
  responseFormat: "bullets",
  summaryLanguage: "auto",
  translationEngine: "opus",
  customInstructions: "",
};
const HASH_JOB = { provider: "local", model: "m", pageType: "article" };

test("sweepExpiredSummaries drops entries at the TTL and keeps younger ones (#862)", async () => {
  const now = Date.now();
  const data = installFakeStorage({
    old: "old text",
    "old-p": ["q"],
    fresh: "fresh text",
    cacheOrder: [
      { s: "old", p: "old-p", t: "", b: 1, at: now - SUMMARY_TTL_MS },
      { s: "fresh", p: null, t: "", b: 1, at: now - SUMMARY_TTL_MS + 60_000 },
    ],
  });

  const live = await sweepExpiredSummaries();

  assert.deepStrictEqual(
    live.map((e) => e.s),
    ["fresh"],
  );
  assert.deepStrictEqual(data.cacheOrder, live);
  assert.strictEqual(data.old, undefined);
  assert.strictEqual(data["old-p"], undefined);
  assert.strictEqual(data.fresh, "fresh text");
});

test("legacy entries without a timestamp start their TTL at the first sweep (#862)", async () => {
  const data = installFakeStorage({
    legacy: "legacy text",
    cacheOrder: [{ s: "legacy", p: null, t: "Legacy" }],
  });

  await sweepExpiredSummaries();
  assert.strictEqual(data.legacy, "legacy text");
  assert.ok(Date.now() - data.cacheOrder[0].at < 60_000);

  data.cacheOrder[0].at -= SUMMARY_TTL_MS;
  assert.deepStrictEqual(await sweepExpiredSummaries(), []);
  assert.strictEqual(data.legacy, undefined);
});

test("persistSummary sweeps expired entries on write (#862)", async () => {
  const data = installFakeStorage();
  await persistSummary("k1", "p1", "first", "One");
  data.cacheOrder[0].at -= SUMMARY_TTL_MS;

  await persistSummary("k2", "p2", "second", "Two");

  assert.deepStrictEqual(
    data.cacheOrder.map((e) => e.s),
    ["k2"],
  );
  assert.strictEqual(data.k1, undefined);
});

test("a failed cleanup write still hides expired summaries (#862)", async (t) => {
  t.mock.method(console, "warn", () => {});
  installFakeStorage({
    old: "old text",
    cacheOrder: [{ s: "old", at: Date.now() - SUMMARY_TTL_MS }],
  });
  chrome.storage.local.set = async () => {
    throw new Error("Quota exceeded");
  };
  assert.deepStrictEqual(await sweepExpiredSummaries(), []);
  assert.strictEqual(await getCachedSummary("old"), null);
});

test("getCachedSummary returns a live summary and drops an expired one (#862)", async () => {
  const data = installFakeStorage();
  await persistSummary("k1", "p1", "summary", "One");
  assert.strictEqual(await getCachedSummary("k1"), "summary");
  assert.strictEqual(await getCachedSummary("missing"), null);

  data.cacheOrder[0].at -= SUMMARY_TTL_MS;
  assert.strictEqual(await getCachedSummary("k1"), null);
  assert.strictEqual(data.k1, undefined);
});

test("content hash ignores whitespace and separates every input that shapes a summary (#862)", async () => {
  const hash = (content, settings = {}, job = {}) =>
    getSummaryContentHash(
      content,
      { ...HASH_SETTINGS, ...settings },
      { ...HASH_JOB, ...job },
    );
  const base = await hash("Some  article\n\ntext ");
  assert.strictEqual(await hash("Some article text"), base);

  const variants = await Promise.all([
    hash("Other article text"),
    hash("Some article text", { responseFormat: "tldr" }),
    hash("Some article text", { summaryLanguage: "fr" }),
    hash("Some article text", { translationEngine: "llm" }),
    hash("Some article text", { customInstructions: "Be brief" }),
    hash("Some article text", {}, { focusKeyword: "cost" }),
    hash("Some article text", {}, { model: "m2" }),
    hash("Some article text", {}, { pageType: "youtube" }),
    hash("Some article text", {}, { provider: "webllm" }),
    hash("Some article text", {}, { provider: "openrouter" }),
    hash("Some article text", {}, { provider: "opencode" }),
  ]);
  assert.strictEqual(new Set([base, ...variants]).size, variants.length + 1);
});

test("findReusableSummary matches other URLs only, and never expired entries (#862)", async () => {
  const data = installFakeStorage();
  const contentHash = await getSummaryContentHash(
    "Body",
    HASH_SETTINGS,
    HASH_JOB,
  );
  await persistSummary("legacy", "p0", "no hash", "Legacy");
  await persistSummary("k1", "p1", "summary", "One", null, { contentHash });
  const { at } = data.cacheOrder[1];

  assert.deepStrictEqual(await findReusableSummary("k2", contentHash), {
    text: "summary",
    createdAt: at,
  });
  // The page's own summary means the user asked for a new one.
  assert.strictEqual(await findReusableSummary("k1", contentHash), null);
  assert.strictEqual(await findReusableSummary("k2", undefined), null);
  assert.strictEqual(await findReusableSummary("k2", "other"), null);

  data.cacheOrder[1].at -= SUMMARY_TTL_MS;
  assert.strictEqual(await findReusableSummary("k2", contentHash), null);
});
