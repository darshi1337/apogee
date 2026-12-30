// Security invariants test suite pinning the five invariants from the
// 2026-10-11 audit, section J item 3 (issue #750).

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSource } from "../helpers/readSource.js";
import { getSettings } from "../../lib/storage/settings.js";
import { sanitizeLogMessage } from "../../lib/util/log.js";
import { REMOTE_PROVIDER_IDS } from "../../lib/engines/remoteModels.js";

const EXTENSION_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const SOURCE_DIRS = ["background", "ui", "offscreen", "lib", "content"];
const SKIPPED_FILES = new Set(["content/Readability.js"]);

function walkJsFiles(rootDir = EXTENSION_ROOT) {
  const results = [];
  function visit(relDir) {
    const fullDir = path.join(rootDir, relDir);
    if (!fs.existsSync(fullDir)) return;
    for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
      const relPath = path.posix.join(relDir, entry.name);
      if (entry.isDirectory()) {
        if (relPath === "tests") continue;
        visit(relPath);
      } else if (entry.isFile() && entry.name.endsWith(".js")) {
        if (SKIPPED_FILES.has(relPath)) continue;
        results.push(relPath);
      }
    }
  }
  for (const dir of SOURCE_DIRS) visit(dir);
  return results.sort();
}

function lineNumberAt(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * Replace comments (and optionally string/template contents) with spaces
 * while preserving newlines so character offsets map to exact line numbers.
 */
function maskSource(source, { maskStrings = false } = {}) {
  const out = [];
  let i = 0;
  const n = source.length;
  const templateBraceStack = [];

  const pushMasked = (start, end) => {
    for (let k = start; k < end; k++) {
      out.push(source[k] === "\n" ? "\n" : " ");
    }
  };

  const pushStringSpan = (start, end) => {
    if (maskStrings) {
      pushMasked(start, end);
    } else {
      out.push(source.slice(start, end));
    }
  };

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      const start = i;
      i += 2;
      while (i < n && source[i] !== "\n") i++;
      pushMasked(start, i);
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      const start = i;
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i = Math.min(i + 2, n);
      pushMasked(start, i);
      continue;
    }

    if (ch === "'" || ch === '"') {
      const quote = ch;
      out.push(ch);
      i++;
      const start = i;
      while (i < n) {
        if (source[i] === "\\") {
          i += 2;
        } else if (source[i] === quote) {
          break;
        } else {
          i++;
        }
      }
      pushStringSpan(start, i);
      if (i < n && source[i] === quote) {
        out.push(quote);
        i++;
      }
      continue;
    }

    if (ch === "`") {
      out.push("`");
      i++;
      const start = i;
      while (i < n) {
        if (source[i] === "\\") {
          i += 2;
        } else if (source[i] === "$" && source[i + 1] === "{") {
          pushStringSpan(start, i);
          out.push("${");
          i += 2;
          templateBraceStack.push(1);
          break;
        } else if (source[i] === "`") {
          pushStringSpan(start, i);
          out.push("`");
          i++;
          break;
        } else {
          i++;
        }
      }
      continue;
    }

    if (templateBraceStack.length > 0) {
      if (ch === "{") {
        templateBraceStack[templateBraceStack.length - 1]++;
      } else if (ch === "}") {
        templateBraceStack[templateBraceStack.length - 1]--;
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          out.push("}");
          i++;
          const start = i;
          while (i < n) {
            if (source[i] === "\\") {
              i += 2;
            } else if (source[i] === "$" && source[i + 1] === "{") {
              pushStringSpan(start, i);
              out.push("${");
              i += 2;
              templateBraceStack.push(1);
              break;
            } else if (source[i] === "`") {
              pushStringSpan(start, i);
              out.push("`");
              i++;
              break;
            } else {
              i++;
            }
          }
          continue;
        }
      }
    }

    out.push(ch);
    i++;
  }

  return out.join("");
}

function extractBalancedBlock(source, openBraceIndex) {
  let depth = 0;
  for (let i = openBraceIndex; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(openBraceIndex, i + 1);
    }
  }
  return source.slice(openBraceIndex);
}

function extractBalancedParens(source, openParenIndex) {
  let depth = 0;
  for (let i = openParenIndex; i < source.length; i++) {
    if (source[i] === "(") depth++;
    else if (source[i] === ")") {
      depth--;
      if (depth === 0) return source.slice(openParenIndex + 1, i);
    }
  }
  return source.slice(openParenIndex + 1);
}

// ---------------------------------------------------------------------------
// 1. Sanitized render path
// ---------------------------------------------------------------------------
export function findRenderPathViolations(source, relPath) {
  const violations = [];
  const codeOnly = maskSource(source, { maskStrings: true });
  const noComments = maskSource(source, { maskStrings: false });

  for (const match of codeOnly.matchAll(
    /\b(outerHTML|insertAdjacentHTML)\b|\bdocument\s*\.\s*write\b/g,
  )) {
    violations.push(
      `${relPath}:${lineNumberAt(source, match.index)} uses ${match[0].replace(/\s+/g, "")}`,
    );
  }

  for (const match of codeOnly.matchAll(/\.innerHTML\s*=(?!=)/g)) {
    const afterEq = match.index + match[0].length;
    const rhsRaw = noComments.slice(afterEq);
    const semi = rhsRaw.indexOf(";");
    const rhs = (semi === -1 ? rhsRaw : rhsRaw.slice(0, semi))
      .replace(/\s+/g, " ")
      .trim();

    const allowed =
      rhs === '""' ||
      rhs === "''" ||
      /^ICONS(?:\.[A-Za-z0-9_$]+|\[[^\]]+\])(?:\s*\|\|\s*["']{2})?$/.test(
        rhs,
      ) ||
      /^icon\([^)]+\)$/.test(rhs) ||
      (relPath === "lib/util/markdown.js" &&
        rhs ===
          "stored ? renderStoredSummaryMarkdown(source) : renderMarkdown(source)") ||
      (relPath === "ui/icons.js" && rhs === "glyph") ||
      (relPath === "ui/app.js" && rhs === "original");

    if (!allowed) {
      violations.push(
        `${relPath}:${lineNumberAt(source, match.index)} disallowed innerHTML assignment: ${rhs}`,
      );
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// 2. No eval / dynamic code execution
// ---------------------------------------------------------------------------
export function findEvalViolations(source, relPath) {
  const violations = [];
  const codeOnly = maskSource(source, { maskStrings: true });
  const noComments = maskSource(source, { maskStrings: false });

  for (const match of codeOnly.matchAll(/(?<![.\w$])eval\s*\(/g)) {
    violations.push(
      `${relPath}:${lineNumberAt(source, match.index)} calls eval()`,
    );
  }

  for (const match of codeOnly.matchAll(/\bnew\s+Function\s*\(/g)) {
    violations.push(
      `${relPath}:${lineNumberAt(source, match.index)} calls new Function()`,
    );
  }

  for (const match of codeOnly.matchAll(
    /(?<![.\w$])(setTimeout|setInterval)\s*\(/g,
  )) {
    const openParen = match.index + match[0].length - 1;
    const argsRaw = noComments.slice(openParen + 1).trimStart();
    if (
      argsRaw.startsWith("'") ||
      argsRaw.startsWith('"') ||
      argsRaw.startsWith("`")
    ) {
      violations.push(
        `${relPath}:${lineNumberAt(source, match.index)} calls ${match[1]}() with a string/template first arg`,
      );
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// 3. Sender-checked message ports
// ---------------------------------------------------------------------------
// Port listeners on outbound chrome.runtime.connect() ports (e.g.
// background/streams.js, lib/engines/providers.js) are out of scope because
// the caller already initiated the connection to a known extension context.
export function findSenderCheckViolations(source, relPath) {
  // ui/mock.js is dev-only and is stripped from production bundles
  // (verified by tests/packaging/stripDevMock.test.js).
  if (relPath === "ui/mock.js") return [];

  const violations = [];
  const codeOnly = maskSource(source, { maskStrings: true });

  for (const match of codeOnly.matchAll(
    /chrome\.runtime\.(onMessage|onConnect)\.addListener\s*\(/g,
  )) {
    const braceIdx = codeOnly.indexOf("{", match.index + match[0].length);
    if (braceIdx === -1) continue;
    const body = extractBalancedBlock(codeOnly, braceIdx);
    const checksSenderId =
      /(?:port\.)?sender\??\.id\s*!==\s*chrome\.runtime\.id|chrome\.runtime\.id\s*!==\s*(?:port\.)?sender\??\.id/.test(
        body,
      );
    if (!checksSenderId) {
      violations.push(
        `${relPath}:${lineNumberAt(source, match.index)} chrome.runtime.${match[1]}.addListener missing chrome.runtime.id sender check`,
      );
    }
  }

  const noComments = maskSource(source, { maskStrings: false });
  for (const match of noComments.matchAll(
    /window\.addEventListener\s*\(\s*["']message["']\s*,/g,
  )) {
    const braceIdx = codeOnly.indexOf("{", match.index + match[0].length);
    if (braceIdx === -1) continue;
    const body = extractBalancedBlock(codeOnly, braceIdx);
    if (!/\b(?:event|e|msg)\??\.(?:origin|source)\b/.test(body)) {
      violations.push(
        `${relPath}:${lineNumberAt(source, match.index)} window message listener missing event.origin or event.source check`,
      );
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// 4. Fixed outbound allow lists
// ---------------------------------------------------------------------------
const EXPECTED_HOST_PERMISSIONS = [
  "http://127.0.0.1/*",
  "http://localhost/*",
  "https://huggingface.co/*",
  "https://*.huggingface.co/*",
  "https://*.hf.co/*",
  "https://openrouter.ai/*",
  "https://opencode.ai/*",
];

const EXPECTED_OPTIONAL_HOST_PERMISSIONS = [
  "*://*/*",
  "*://*.bilibili.com/*",
  "*://*.hdslb.com/*",
  "*://*.youtube.com/*",
  "*://*.googlevideo.com/*",
  "*://*.bsky.app/*",
  "https://sponsor.ajay.app/*",
  "https://r.jina.ai/*",
];

const EXPECTED_CSP_CONNECT_SRC = [
  "'self'",
  // Scheme sources cover user-selected direct media URLs, whose host is only
  // known at runtime. Every cross-origin request still requires a host grant.
  "http:",
  "https:",
  "http://127.0.0.1:*",
  "http://localhost:*",
  "https://huggingface.co",
  "https://*.huggingface.co",
  "https://*.hf.co",
  "https://sponsor.ajay.app",
  "https://r.jina.ai",
  "https://api.bilibili.com",
  "https://*.hdslb.com",
  "https://public.api.bsky.app",
  "https://openrouter.ai",
  "https://opencode.ai",
];

const EXPECTED_FETCH_FILES = [
  "background/service-worker.js",
  "content/extractors/bluesky.js",
  "content/extractors/reddit.js",
  "content/extractors/youtube.js",
  "lib/engines/cloudTranscription.js",
  "lib/engines/httpChatStream.js",
  "lib/engines/llamaCppClient.js",
  "lib/engines/ollamaClient.js",
  "lib/engines/onnxWasm.js",
  "lib/engines/remoteClient.js",
  "lib/extract/keylessFallback.js",
  "lib/extract/mediaTranscribe.js",
  "lib/extract/pageExtraction.js",
];

function parseConnectSrc(cspString) {
  const match = cspString.match(/connect-src\s+([^;]+)/);
  if (!match) return [];
  return match[1].trim().split(/\s+/);
}

export function findFetchCalls(source, relPath) {
  const codeOnly = maskSource(source, { maskStrings: true });
  const hits = [];
  for (const match of codeOnly.matchAll(/(?<![.\w$])fetch\s*\(/g)) {
    hits.push(`${relPath}:${lineNumberAt(source, match.index)}`);
  }
  return hits;
}

export function findEgressPolicyViolations(manifest, viteConfigSource) {
  const violations = [];
  const hostPerms = manifest.host_permissions || [];
  const optPerms = manifest.optional_host_permissions || [];
  const manifestConnectSrc = parseConnectSrc(
    manifest.content_security_policy?.extension_pages || "",
  );

  for (const entry of hostPerms) {
    if (entry === "<all_urls>" || entry === "*://*/*" || entry === "*") {
      violations.push(`host_permissions contains wildcard: ${entry}`);
    }
    const loopbackMatch = entry.match(/^http:\/\/([^/]+)\/\*$/);
    if (
      loopbackMatch &&
      !manifestConnectSrc.includes(`http://${loopbackMatch[1]}:*`) &&
      !manifestConnectSrc.includes(`http://${loopbackMatch[1]}`)
    ) {
      violations.push(
        `standing loopback host_permission ${entry} is absent from CSP connect-src`,
      );
    }
  }
  for (const entry of manifestConnectSrc) {
    if (entry === "*" || entry === "https:*" || entry === "http:*") {
      violations.push(`CSP connect-src contains wildcard: ${entry}`);
    }
  }

  if (JSON.stringify(hostPerms) !== JSON.stringify(EXPECTED_HOST_PERMISSIONS)) {
    violations.push(`host_permissions drifted: ${JSON.stringify(hostPerms)}`);
  }
  if (
    JSON.stringify(optPerms) !==
    JSON.stringify(EXPECTED_OPTIONAL_HOST_PERMISSIONS)
  ) {
    violations.push(
      `optional_host_permissions drifted: ${JSON.stringify(optPerms)}`,
    );
  }
  if (
    JSON.stringify(manifestConnectSrc) !==
    JSON.stringify(EXPECTED_CSP_CONNECT_SRC)
  ) {
    violations.push(
      `manifest connect-src drifted: ${JSON.stringify(manifestConnectSrc)}`,
    );
  }

  const viteCspMatch = viteConfigSource.match(
    /extension_pages:\s*\n?\s*"([^"]+)"/,
  );
  const viteConnectSrc = parseConnectSrc(viteCspMatch?.[1] || "");
  if (JSON.stringify(viteConnectSrc) !== JSON.stringify(manifestConnectSrc)) {
    violations.push(
      `vite.config.js connect-src differs from manifest.json: ${JSON.stringify(viteConnectSrc)}`,
    );
  }

  return violations;
}

// ---------------------------------------------------------------------------
// 5. Keys absent from logs
// ---------------------------------------------------------------------------
export function findKeyInLogViolations(source, relPath) {
  const violations = [];
  const codeOnly = maskSource(source, { maskStrings: true });

  for (const match of codeOnly.matchAll(
    /(?<![.\w$])(debugLog|console\.(?:log|info|warn|error|debug))\s*\(/g,
  )) {
    const openParen = match.index + match[0].length - 1;
    const argsText = extractBalancedParens(codeOnly, openParen);
    const hit = argsText.match(/\b(?:[a-z]*apiKey|authorization|bearer)\b/i);
    if (hit) {
      violations.push(
        `${relPath}:${lineNumberAt(source, match.index)} ${match[1]}() references "${hit[0]}"`,
      );
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
const sourceFiles = walkJsFiles();
const fileSources = sourceFiles.map((relPath) => ({
  relPath,
  source: readSource(`../../${relPath}`, import.meta.url),
}));

describe("Security Invariants (2026-10-11 audit, section J item 3)", () => {
  describe("1. Sanitized render path", () => {
    it("allows only sanitized or static-icon innerHTML writes across source", () => {
      const violations = fileSources.flatMap(({ relPath, source }) =>
        findRenderPathViolations(source, relPath),
      );
      assert.deepStrictEqual(violations, []);
    });

    it("fails when raw innerHTML, outerHTML, insertAdjacentHTML, or document.write appears", () => {
      const fixture = [
        `el.innerHTML = summaryText;`,
        `el.outerHTML = "<div>x</div>";`,
        `el.insertAdjacentHTML("beforeend", html);`,
        `document.write("<p>x</p>");`,
      ].join("\n");
      const violations = findRenderPathViolations(fixture, "ui/app.js");
      assert.strictEqual(violations.length, 4);
    });
  });

  describe("2. No eval or dynamic code execution", () => {
    it("has no eval, new Function, or string-arg setTimeout/setInterval across source", () => {
      const violations = fileSources.flatMap(({ relPath, source }) =>
        findEvalViolations(source, relPath),
      );
      assert.deepStrictEqual(violations, []);
    });

    it("fails when eval, new Function, or string-arg timer appears", () => {
      const fixture = [
        `eval("1 + 1");`,
        `const fn = new Function("return 1");`,
        `setTimeout("doThing()", 10);`,
        `setInterval(\`tick()\`, 100);`,
      ].join("\n");
      const violations = findEvalViolations(fixture, "lib/example.js");
      assert.strictEqual(violations.length, 4);
    });
  });

  describe("3. Sender-checked message ports", () => {
    it("verifies sender/origin on every runtime and window message listener across source", () => {
      const violations = fileSources.flatMap(({ relPath, source }) =>
        findSenderCheckViolations(source, relPath),
      );
      assert.deepStrictEqual(violations, []);
    });

    it("fails when a runtime or window message listener omits sender/origin checks", () => {
      const fixture = [
        `chrome.runtime.onMessage.addListener((msg, sender) => { return msg; });`,
        `chrome.runtime.onConnect.addListener((port) => { port.postMessage({}); });`,
        `window.addEventListener("message", (event) => { handle(event.data); });`,
      ].join("\n");
      const violations = findSenderCheckViolations(
        fixture,
        "background/example.js",
      );
      assert.strictEqual(violations.length, 3);
    });
  });

  describe("4. Fixed outbound allow lists", () => {
    it("pins manifest permissions, CSP connect-src, vite.config.js CSP, and fetch call-site files", () => {
      const manifest = JSON.parse(
        readSource("../../manifest.json", import.meta.url),
      );
      const viteConfig = readSource("../../vite.config.js", import.meta.url);
      assert.deepStrictEqual(
        findEgressPolicyViolations(manifest, viteConfig),
        [],
      );

      const fetchFiles = fileSources
        .filter(
          ({ relPath, source }) => findFetchCalls(source, relPath).length > 0,
        )
        .map(({ relPath }) => relPath);
      assert.deepStrictEqual(fetchFiles, EXPECTED_FETCH_FILES);
    });

    it("fails when a wildcard host, extra connect-src host, or new fetch call appears", () => {
      const badManifest = {
        host_permissions: ["<all_urls>"],
        optional_host_permissions: [],
        content_security_policy: {
          extension_pages: "connect-src 'self' https://evil.example;",
        },
      };
      const violations = findEgressPolicyViolations(
        badManifest,
        "extension_pages: \"connect-src 'self'\"",
      );
      assert.ok(violations.length > 0);

      const ipv6LoopbackManifest = {
        host_permissions: [
          "http://127.0.0.1/*",
          "http://localhost/*",
          "http://[::1]/*",
        ],
        optional_host_permissions: EXPECTED_OPTIONAL_HOST_PERMISSIONS,
        content_security_policy: {
          extension_pages: `connect-src ${EXPECTED_CSP_CONNECT_SRC.join(" ")};`,
        },
      };
      const loopbackViolations = findEgressPolicyViolations(
        ipv6LoopbackManifest,
        `extension_pages: "connect-src ${EXPECTED_CSP_CONNECT_SRC.join(" ")}"`,
      );
      assert.ok(
        loopbackViolations.some((v) =>
          v.includes("http://[::1]/* is absent from CSP connect-src"),
        ),
      );
      assert.strictEqual(
        findFetchCalls(`await fetch("https://evil.example");`, "ui/new.js")
          .length,
        1,
      );
    });
  });

  describe("5. Keys absent from logs", () => {
    it("passes no apiKey, Authorization, or Bearer identifiers to log calls across source", () => {
      const violations = fileSources.flatMap(({ relPath, source }) =>
        findKeyInLogViolations(source, relPath),
      );
      assert.deepStrictEqual(violations, []);
    });

    it("fails when a log call references apiKey, Authorization, or Bearer", () => {
      const fixture = [
        `debugLog("key:", apiKey);`,
        `console.warn("auth", { Authorization: header });`,
        `console.error("token", bearer);`,
      ].join("\n");
      const violations = findKeyInLogViolations(fixture, "lib/example.js");
      assert.strictEqual(violations.length, 3);
    });

    it("redacts remote *ApiKey fields from getSettings() and Bearer tokens in sanitizeLogMessage()", async () => {
      const prevChrome = globalThis.chrome;
      globalThis.chrome = {
        storage: {
          local: {
            get: async () => ({
              settings: {
                openrouterApiKey: "sk-or-secret-123",
                opencodeApiKey: "sk-oc-secret-456",
              },
            }),
          },
        },
      };
      try {
        const settings = await getSettings();
        for (const provider of REMOTE_PROVIDER_IDS) {
          assert.strictEqual(`${provider}ApiKey` in settings, false);
          assert.strictEqual(settings[`${provider}HasApiKey`], true);
        }
      } finally {
        if (prevChrome === undefined) delete globalThis.chrome;
        else globalThis.chrome = prevChrome;
      }

      const sanitized = sanitizeLogMessage(
        "Authorization: Bearer sk-secret-xyz",
      );
      assert.ok(!sanitized.includes("sk-secret-xyz"));
      assert.ok(sanitized.includes("[redacted"));
    });
  });
});
