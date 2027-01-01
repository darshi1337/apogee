import test from "node:test";
import assert from "node:assert";
import {
  CUSTOM_EXTRACTORS_MAX_COUNT,
  CUSTOM_EXTRACTORS_MAX_JSON_BYTES,
  CUSTOM_EXTRACTOR_MAX_EXCLUDES,
  CUSTOM_EXTRACTOR_MAX_HOSTS,
  CUSTOM_EXTRACTOR_MAX_SELECTOR_LEN,
  parseCustomExtractorsJson,
  sanitizeCustomExtractors,
  validateCssSelector,
  validateHostPattern,
} from "../../lib/extract/customExtractors.js";

test("parseCustomExtractorsJson returns empty array for blank input", () => {
  assert.deepStrictEqual(parseCustomExtractorsJson(""), []);
  assert.deepStrictEqual(parseCustomExtractorsJson("   \n  "), []);
});

test("parseCustomExtractorsJson parses valid declarative rules", () => {
  const input = JSON.stringify([
    {
      name: "Docs",
      hosts: ["docs.example.com", "*.eng.example.org"],
      pathPrefix: "/guide/",
      contentSelector: "main article",
      titleSelector: "h1",
      authorSelector: ".author",
      dateSelector: "time",
      excludeSelectors: ["nav", ".ads"],
      type: "article",
    },
  ]);

  const result = parseCustomExtractorsJson(input);
  assert.strictEqual(result.length, 1);
  assert.deepStrictEqual(result[0], {
    name: "Docs",
    enabled: true,
    hosts: ["docs.example.com", "*.eng.example.org"],
    pathPrefix: "/guide/",
    type: "article",
    contentSelector: "main article",
    titleSelector: "h1",
    authorSelector: ".author",
    dateSelector: "time",
    excludeSelectors: ["nav", ".ads"],
  });
});

test("rejects prototype pollution keys in JSON", () => {
  const payloads = [
    '[{"__proto__":{"polluted":true},"name":"Bad","hosts":["example.com"],"contentSelector":"main"}]',
    '[{"constructor":{"prototype":{"polluted":true}},"name":"Bad","hosts":["example.com"],"contentSelector":"main"}]',
    '[{"prototype":{},"name":"Bad","hosts":["example.com"],"contentSelector":"main"}]',
  ];

  for (const payload of payloads) {
    assert.throws(
      () => parseCustomExtractorsJson(payload),
      /Forbidden property/i,
    );
  }
  assert.strictEqual({}.polluted, undefined);
});

test("rejects unsafe or overly broad host patterns", () => {
  const badHosts = [
    "",
    "*",
    "*.com",
    "com",
    "*.localhost",
    "http://example.com",
    "https://example.com/path",
    "example.com/path",
    "example.com:8080",
    "bad..example.com",
    "evil\x00.example.com",
  ];

  for (const host of badHosts) {
    assert.throws(() => validateHostPattern(host));
  }

  assert.strictEqual(validateHostPattern("LOCALHOST"), "localhost");
  assert.strictEqual(
    validateHostPattern("*.Docs.Example.COM"),
    "*.docs.example.com",
  );
});

test("rejects oversized JSON and excessive extractor counts", () => {
  const oversized = "x".repeat(CUSTOM_EXTRACTORS_MAX_JSON_BYTES + 1);
  assert.throws(() => parseCustomExtractorsJson(oversized), /exceeds/i);

  const tooMany = Array.from(
    { length: CUSTOM_EXTRACTORS_MAX_COUNT + 1 },
    (_, i) => ({
      name: `Rule ${i}`,
      hosts: ["example.com"],
      contentSelector: "main",
    }),
  );
  assert.throws(
    () => parseCustomExtractorsJson(JSON.stringify(tooMany)),
    /At most/i,
  );
});

test("rejects excessive hosts, excludeSelectors, and selector lengths", () => {
  const tooManyHosts = Array.from(
    { length: CUSTOM_EXTRACTOR_MAX_HOSTS + 1 },
    (_, i) => `h${i}.example.com`,
  );
  assert.throws(() =>
    parseCustomExtractorsJson(
      JSON.stringify([
        { name: "X", hosts: tooManyHosts, contentSelector: "main" },
      ]),
    ),
  );

  const tooManyExcludes = Array.from(
    { length: CUSTOM_EXTRACTOR_MAX_EXCLUDES + 1 },
    (_, i) => `.ex-${i}`,
  );
  assert.throws(() =>
    parseCustomExtractorsJson(
      JSON.stringify([
        {
          name: "X",
          hosts: ["example.com"],
          contentSelector: "main",
          excludeSelectors: tooManyExcludes,
        },
      ]),
    ),
  );

  const longSelector = "div".repeat(
    Math.ceil((CUSTOM_EXTRACTOR_MAX_SELECTOR_LEN + 1) / 3),
  );
  assert.throws(() =>
    validateCssSelector(longSelector, "contentSelector", { required: true }),
  );
});

test("rejects control characters, invalid pathPrefix, and disallowed types", () => {
  assert.throws(() =>
    parseCustomExtractorsJson(
      JSON.stringify([
        { name: "Bad\nName", hosts: ["example.com"], contentSelector: "main" },
      ]),
    ),
  );
  assert.throws(() =>
    parseCustomExtractorsJson(
      JSON.stringify([
        {
          name: "BadPath",
          hosts: ["example.com"],
          pathPrefix: "no-leading-slash",
          contentSelector: "main",
        },
      ]),
    ),
  );
  assert.throws(() =>
    parseCustomExtractorsJson(
      JSON.stringify([
        {
          name: "BadType",
          hosts: ["example.com"],
          type: "youtube",
          contentSelector: "main",
        },
      ]),
    ),
  );
});

test("validates CSS selector syntax when validator is provided", () => {
  assert.throws(
    () =>
      parseCustomExtractorsJson(
        JSON.stringify([
          {
            name: "BadCSS",
            hosts: ["example.com"],
            contentSelector: "div[unclosed",
          },
        ]),
        {
          validateSyntax: (sel) => {
            if (sel.includes("[")) throw new Error("unclosed bracket");
          },
        },
      ),
    /not a valid CSS selector/i,
  );
});

test("sanitizeCustomExtractors drops corrupted entries without throwing", () => {
  const clean = sanitizeCustomExtractors([
    null,
    { name: "", hosts: ["example.com"], contentSelector: "main" },
    { name: "Valid", hosts: ["example.com"], contentSelector: "article" },
    { name: "BadHost", hosts: ["*"], contentSelector: "article" },
  ]);
  assert.strictEqual(clean.length, 1);
  assert.strictEqual(clean[0].name, "Valid");
});
