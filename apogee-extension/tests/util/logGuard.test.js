import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PAGE_DERIVED_DENYLIST = [
  "title",
  "pageTitle",
  "text",
  "pageText",
  "content",
  "html",
  "innerHTML",
  "innerText",
  "textContent",
  "selection",
  "selectedText",
  "url",
  "pageUrl",
  "href",
  "document.title",
  "location.href",
  "body",
  "excerpt",
  "article",
  "summary",
  "extractedText",
  "pageContent",
  "outerHTML",
  "transcript",
  "prompt",
  "chunk",
  "chunks",
];

const SOURCE_DIRS = ["background", "ui", "offscreen", "lib"];
const SKIPPED_FILES = new Set(["content/Readability.js"]);
const LOG_CALL_RE =
  /(?<![.\w$])(debugLog|console\.(?:log|info|warn|error|debug))\s*\(/g;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DENYLIST_PATTERN = new RegExp(
  `(?<![\\w$])(?:${PAGE_DERIVED_DENYLIST.map(escapeRegex).join("|")})(?![\\w$])`,
  "g",
);

const DENYLIST_LENGTH_PATTERN = new RegExp(
  `(?<![\\w$])(?:${PAGE_DERIVED_DENYLIST.map(escapeRegex).join("|")})\\.length(?![\\w$])`,
  "g",
);

/**
 * Scan JS source skipping string literals, comments, and template static text
 * while preserving template `${...}` expressions so paren depth and identifiers
 * inside interpolations are still inspected.
 */
function scanJsSegments(source) {
  const segments = [];
  let codeStart = 0;
  let i = 0;
  const n = source.length;
  const templateBraceStack = [];

  const flushCode = (end) => {
    if (end > codeStart) {
      segments.push({ type: "code", start: codeStart, end });
    }
  };

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    // Line comment
    if (ch === "/" && next === "/") {
      flushCode(i);
      i += 2;
      while (i < n && source[i] !== "\n") i++;
      codeStart = i;
      continue;
    }

    // Block comment
    if (ch === "/" && next === "*") {
      flushCode(i);
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) i++;
      i = Math.min(i + 2, n);
      codeStart = i;
      continue;
    }

    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      flushCode(i);
      const quote = ch;
      i++;
      while (i < n) {
        if (source[i] === "\\") {
          i += 2;
        } else if (source[i] === quote) {
          i++;
          break;
        } else {
          i++;
        }
      }
      codeStart = i;
      continue;
    }

    // Template literal
    if (ch === "`") {
      flushCode(i);
      i++;
      while (i < n) {
        if (source[i] === "\\") {
          i += 2;
        } else if (source[i] === "$" && source[i + 1] === "{") {
          i += 2;
          templateBraceStack.push(1);
          codeStart = i;
          break;
        } else if (source[i] === "`") {
          i++;
          codeStart = i;
          break;
        } else {
          i++;
        }
      }
      continue;
    }

    // Track braces inside template `${...}` expressions
    if (templateBraceStack.length > 0) {
      if (ch === "{") {
        templateBraceStack[templateBraceStack.length - 1]++;
      } else if (ch === "}") {
        templateBraceStack[templateBraceStack.length - 1]--;
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          flushCode(i);
          i++;
          // Resume scanning the rest of the template literal
          while (i < n) {
            if (source[i] === "\\") {
              i += 2;
            } else if (source[i] === "$" && source[i + 1] === "{") {
              i += 2;
              templateBraceStack.push(1);
              codeStart = i;
              break;
            } else if (source[i] === "`") {
              i++;
              codeStart = i;
              break;
            } else {
              i++;
            }
          }
          continue;
        }
      }
    }

    i++;
  }

  flushCode(n);
  return segments;
}

/**
 * Given `source` and the index of `(`, return the index of the matching `)`,
 * skipping strings and comments.
 */
function findMatchingParen(source, openParenIdx, codeSegments) {
  let depth = 0;
  for (const seg of codeSegments) {
    if (seg.end <= openParenIdx) continue;
    const from = Math.max(seg.start, openParenIdx);
    for (let i = from; i < seg.end; i++) {
      const ch = source[i];
      if (ch === "(") depth++;
      else if (ch === ")") {
        depth--;
        if (depth === 0) return i;
      }
    }
  }
  return -1;
}

/**
 * Extract only the code portions (excluding string literals & comments)
 * within [start, end).
 */
function extractCodeOnly(source, start, end, codeSegments) {
  let out = "";
  for (const seg of codeSegments) {
    if (seg.end <= start) continue;
    if (seg.start >= end) break;
    const from = Math.max(seg.start, start);
    const to = Math.min(seg.end, end);
    if (out.length > 0) out += " ";
    out += source.slice(from, to);
  }
  return out;
}

/**
 * Remove `sanitizeLogMessage(...)` calls (with balanced parens) from a code-only string.
 */
function stripSanitizeLogCalls(code) {
  const re = /(?<![.\w$])sanitizeLogMessage\s*\(/g;
  let result = "";
  let lastIndex = 0;
  let match;

  while ((match = re.exec(code)) !== null) {
    result += code.slice(lastIndex, match.index);
    const openIdx = match.index + match[0].length - 1;
    let depth = 1;
    let i = openIdx + 1;
    while (i < code.length && depth > 0) {
      if (code[i] === "(") depth++;
      else if (code[i] === ")") depth--;
      i++;
    }
    lastIndex = i;
    re.lastIndex = i;
  }

  result += code.slice(lastIndex);
  return result;
}

function lineNumberAt(source, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source[i] === "\n") line++;
  }
  return line;
}

export function findUnsanitizedLogCalls(source, filePath = "<input>") {
  const codeSegments = scanJsSegments(source);
  const violations = [];

  for (const seg of codeSegments) {
    const chunk = source.slice(seg.start, seg.end);
    LOG_CALL_RE.lastIndex = 0;
    let match;

    while ((match = LOG_CALL_RE.exec(chunk)) !== null) {
      const callStart = seg.start + match.index;
      const openParenIdx = seg.start + match.index + match[0].length - 1;
      const closeParenIdx = findMatchingParen(
        source,
        openParenIdx,
        codeSegments,
      );
      if (closeParenIdx === -1) continue;

      const argsCode = extractCodeOnly(
        source,
        openParenIdx + 1,
        closeParenIdx,
        codeSegments,
      );
      const withoutSanitize = stripSanitizeLogCalls(argsCode);
      const withoutLengths = withoutSanitize.replace(
        DENYLIST_LENGTH_PATTERN,
        "",
      );

      const matches = [...withoutLengths.matchAll(DENYLIST_PATTERN)].map(
        (m) => m[0],
      );
      if (matches.length > 0) {
        violations.push({
          file: filePath,
          line: lineNumberAt(source, callStart),
          callee: match[1],
          identifiers: [...new Set(matches)],
        });
      }
    }
  }

  return violations;
}

function walkJsFiles(rootDir, relDir) {
  const fullDir = path.join(rootDir, relDir);
  if (!fs.existsSync(fullDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const relPath = path.posix.join(relDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsFiles(rootDir, relPath));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      if (SKIPPED_FILES.has(relPath)) continue;
      results.push(relPath);
    }
  }
  return results;
}

test("log calls in background, ui, offscreen, and lib do not pass raw page-derived values (#749)", () => {
  const extensionRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const files = SOURCE_DIRS.flatMap((dir) => walkJsFiles(extensionRoot, dir));
  assert.ok(files.length > 0, "expected JS source files to scan");

  const violations = [];
  for (const relPath of files) {
    const source = fs.readFileSync(path.join(extensionRoot, relPath), "utf-8");
    violations.push(...findUnsanitizedLogCalls(source, relPath));
  }

  assert.strictEqual(
    violations.length,
    0,
    "Found log calls passing raw page-derived values without sanitizeLogMessage():\n" +
      violations
        .map(
          (v) =>
            `  - ${v.file}:${v.line} (${v.callee}) references [${v.identifiers.join(", ")}] — wrap the value in sanitizeLogMessage(...)`,
        )
        .join("\n"),
  );
});

test("logGuard flags raw page-derived values in single-line and multi-line log calls", () => {
  const fixture = [
    `debugLog(title);`,
    `console.warn("x", page.textContent);`,
    `console.error(`,
    `  "Failed for",`,
    `  pageUrl,`,
    `  summary,`,
    `);`,
    `debugLog(prompt);`,
  ].join("\n");

  const violations = findUnsanitizedLogCalls(fixture, "fixture.js");
  assert.strictEqual(violations.length, 4);
  assert.deepStrictEqual(
    violations.map((v) => ({
      line: v.line,
      callee: v.callee,
      identifiers: v.identifiers,
    })),
    [
      { line: 1, callee: "debugLog", identifiers: ["title"] },
      { line: 2, callee: "console.warn", identifiers: ["textContent"] },
      { line: 3, callee: "console.error", identifiers: ["pageUrl", "summary"] },
      { line: 8, callee: "debugLog", identifiers: ["prompt"] },
    ],
  );
});

test("logGuard allows sanitized values, .length, static strings, and err?.message", () => {
  const fixture = [
    `debugLog(sanitizeLogMessage(title));`,
    `debugLog(text.length);`,
    `debugLog(prompt.length);`,
    `console.info("Loaded page title and url successfully");`,
    `debugLog("[transformers] idle disposal failed:", err?.message);`,
    `// debugLog(title) inside comment`,
    `/* console.error(html) inside block comment */`,
    `debugLog("subtitleKey:", subtitleKey);`,
  ].join("\n");

  const violations = findUnsanitizedLogCalls(fixture, "safe-fixture.js");
  assert.deepStrictEqual(violations, []);
});
