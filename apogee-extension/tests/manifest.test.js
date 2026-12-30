import test from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOWED_OLLAMA_HOSTS } from "../lib/util/ollamaHost.js";
import { LOOPBACK_HOSTS } from "../lib/util/loopbackCors.js";

const manifestFile = fileURLToPath(
  new URL("../manifest.json", import.meta.url),
);
const manifestDir = dirname(manifestFile);
const manifestRaw = readFileSync(manifestFile, "utf8");
const manifest = JSON.parse(manifestRaw);

test("store listing compares 3 to 5 named alternatives with sources and check dates (#672)", () => {
  const listing = readFileSync(
    new URL("../../docs/STORE-LISTING.md", import.meta.url),
    "utf8",
  );
  const section = listing.match(
    /^## Alternative comparison[ \t]*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m,
  );
  assert.ok(
    section,
    "Store listing must have an Alternative comparison section",
  );
  const tableLines = section[1]
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith("|"));
  assert.ok(
    tableLines.length >= 6,
    "Comparison table must include header, divider, Apogee, and 3 to 5 alternatives",
  );
  const headerCells = tableLines[0]
    .split("|")
    .slice(1, -1)
    .map((cell) => cell.trim());
  assert.deepStrictEqual(headerCells, [
    "Product",
    "Data path",
    "Engine",
    "Account or key",
    "Price",
  ]);
  const dataRows = tableLines.slice(2);
  const competitorRows = dataRows.filter(
    (row) => !/^\|\s*\*\*Apogee\*\*\s*\|/i.test(row),
  );
  assert.ok(
    competitorRows.length >= 3 && competitorRows.length <= 5,
    `Expected 3 to 5 named alternatives, found ${competitorRows.length}`,
  );
  for (const row of competitorRows) {
    const cells = row
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    assert.strictEqual(cells.length, 5, `Row must have 5 columns: ${row}`);
    for (const claimCell of cells.slice(1)) {
      assert.match(
        claimCell,
        /\[[^\]]+\]\(https:\/\/[^)]+\)/,
        `Competitor claim must link to a source: ${claimCell}`,
      );
      assert.match(
        claimCell,
        /checked \d{4}-\d{2}-\d{2}/,
        `Competitor claim must carry a check date: ${claimCell}`,
      );
    }
  }
  const description = listing.match(
    /^### Description[ \t]*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m,
  );
  assert.ok(description, "Store listing must have a Description section");
  assert.match(
    description[1],
    /^HOW APOGEE COMPARES$/m,
    "Store description must include a short comparison block",
  );
  assert.ok(
    description[1].length <= 10000,
    `Store description is ${description[1].length} characters (max 10,000 for Edge)`,
  );
});

test("store listing documents Edge submission and assets (#645)", () => {
  const listing = readFileSync(
    new URL("../../docs/STORE-LISTING.md", import.meta.url),
    "utf8",
  );
  const edge = listing.match(
    /^## Microsoft Edge Add-ons listing[ \t]*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m,
  );
  assert.ok(edge, "Store listing must have a Microsoft Edge Add-ons section");
  for (const [topic, pattern] of [
    ["submission steps", /Partner Center[\s\S]*?upload[\s\S]*?submit/i],
    ["asset requirements", /logo[\s\S]*?screenshots[\s\S]*?promotional/i],
    [
      "official source",
      /https:\/\/learn\.microsoft\.com\/en-us\/microsoft-edge\/extensions\/publish\/publish-extension/,
    ],
  ]) {
    assert.match(edge[1], pattern, `Edge section must cover ${topic}`);
  }
  for (const [store, pattern] of [
    ["Chrome", /1280x800[^\n]*440x280[^\n]*1400x560/],
    ["Firefox", /2400x1800/],
    ["Edge", /1280x800[^\n]*128x128/],
  ]) {
    const row = edge[1].match(new RegExp(`^\\|\\s*${store}\\s*\\|(.+)$`, "m"));
    assert.ok(row, `Edge section must have a ${store} comparison row`);
    assert.match(
      row[1],
      pattern,
      `${store} comparison row must cover its assets`,
    );
  }
});

test("manifest.json conforms to Manifest V3 requirements", () => {
  assert.strictEqual(manifest.manifest_version, 3);
  assert.strictEqual(manifest.name, "Apogee – Local AI Page Summarizer");
  assert.ok(manifest.version, "Manifest must have a version property");
  assert.ok(manifest.description, "Manifest must have a description");
});

test("store title states the job, fits the 45-character limit, and matches the manifest (#668)", () => {
  const listing = readFileSync(
    new URL("../../docs/STORE-LISTING.md", import.meta.url),
    "utf8",
  );
  const title = listing.match(/^- \*\*Title:\*\* (.+)$/m);
  assert.ok(title, "Store listing must contain a title");
  const storeTitle = title[1].trim();
  assert.ok(
    storeTitle.length <= 45,
    `Store title is ${storeTitle.length} characters (max 45)`,
  );
  assert.match(storeTitle, /^Apogee\b/, "Store title must keep the brand");
  assert.match(storeTitle, /Summarizer/i, "Store title must state the job");
  assert.match(
    storeTitle,
    /Local|On-device|in-browser/i,
    "Store title must state local operation",
  );
  assert.strictEqual(
    manifest.name,
    storeTitle,
    "Manifest name must match the store title",
  );

  const messages = JSON.parse(
    readFileSync(
      new URL("../_locales/en/messages.json", import.meta.url),
      "utf8",
    ),
  );
  assert.strictEqual(
    messages.appName.message,
    storeTitle,
    "The en appName message must match the extension name",
  );

  for (const store of [
    "Chrome Web Store",
    "Firefox Add-ons",
    "Microsoft Edge Add-ons",
  ]) {
    const row = listing.match(
      new RegExp(`^\\|\\s*${store}\\s*\\|\\s*(.+?)\\s*\\|$`, "m"),
    );
    assert.ok(row, `Store listing must have a ${store} name row`);
    assert.strictEqual(
      row[1],
      storeTitle,
      `${store} listing name must match the store title`,
    );
  }
});

test("store summary and manifest description fit Chrome's 132 character limit", () => {
  const listing = readFileSync(
    new URL("../../docs/STORE-LISTING.md", import.meta.url),
    "utf8",
  );
  const summary = listing.match(/^- \*\*Summary:\*\* (.+)$/m);
  assert.ok(summary, "Store listing must contain a summary");
  for (const [name, text] of [
    ["Store summary", summary[1]],
    ["Manifest description", manifest.description],
  ]) {
    assert.ok(
      text.length <= 132,
      `${name} is ${text.length} characters (max 132)`,
    );
  }
});

test("manifest.json declares valid background service worker", () => {
  assert.ok(manifest.background, "Manifest must declare a background script");
  assert.strictEqual(
    manifest.background.service_worker,
    "background/service-worker.js",
  );
  assert.strictEqual(manifest.background.type, "module");
  assert.ok(
    existsSync(resolve(manifestDir, "background/service-worker.js")),
    "Background service worker file must exist",
  );
});

test("manifest.json exposes the popup UI as a Chrome side panel", () => {
  assert.ok(
    Number(manifest.minimum_chrome_version) >= 116,
    "Programmatic side panel opening requires Chrome 116 or newer",
  );
  assert.ok(
    manifest.permissions.includes("sidePanel"),
    "Manifest must declare the sidePanel permission",
  );
  assert.strictEqual(
    manifest.side_panel?.default_path,
    "ui/app.html?surface=side-panel",
  );
  assert.strictEqual(manifest.action?.default_popup, "ui/app.html");
});

test("manifest.json permissions enforce local-first privacy boundary", () => {
  const permissions = manifest.permissions || [];
  const hostPermissions = manifest.host_permissions || [];
  const optionalHostPermissions = manifest.optional_host_permissions || [];

  assert.ok(
    permissions.includes("storage"),
    "Manifest must declare storage permission",
  );
  assert.ok(
    permissions.includes("unlimitedStorage"),
    "Manifest must declare unlimitedStorage for cached summaries and page text",
  );
  assert.ok(
    permissions.includes("activeTab"),
    "Manifest must declare activeTab permission",
  );

  // Standing hosts stay local (loopback) or fixed model/provider origins.
  // All-sites stays optional so the side panel can ask one site at a time.
  const standingHosts = new Set([
    "http://127.0.0.1/*",
    "http://localhost/*",
    "https://huggingface.co/*",
    "https://*.huggingface.co/*",
    "https://*.hf.co/*",
    "https://openrouter.ai/*",
    "https://opencode.ai/*",
  ]);
  hostPermissions.forEach((host) => {
    assert.ok(
      standingHosts.has(host),
      `Standing host permission ${host} must be loopback or a fixed model/provider origin`,
    );
  });
  assert.ok(
    !hostPermissions.includes("*://*/*"),
    "All-sites stays optional; it must not be a standing host permission",
  );
  assert.ok(
    optionalHostPermissions.includes("*://*/*"),
    "All-sites must be optional so a one-site runtime grant can be requested",
  );

  // Verify site-specific cross-origin hosts are declared in optional_host_permissions
  assert.ok(
    optionalHostPermissions.includes("*://*.youtube.com/*"),
    "YouTube host permission must be optional",
  );
  assert.ok(
    optionalHostPermissions.includes("*://*.bilibili.com/*"),
    "Bilibili host permission must be optional",
  );
  assert.ok(
    optionalHostPermissions.includes("https://sponsor.ajay.app/*"),
    "SponsorBlock host permission must be optional",
  );
});

test("manifest permissions exactly match the documented set (#182)", () => {
  // Every permission below is justified in PRIVACY.md ("Browser Permission
  // Sandboxing") and docs/STORE-LISTING.md (permission justifications), including
  // unlimitedStorage for the cached model weights. Fail-closed exact match
  // so docs and manifest cannot drift apart again.
  assert.deepStrictEqual(
    new Set(manifest.permissions || []),
    new Set([
      "activeTab",
      "scripting",
      "storage",
      "tabs",
      "unlimitedStorage",
      "offscreen",
      "sidePanel",
      "alarms",
      "contextMenus",
      "notifications",
      "declarativeNetRequestWithHostAccess",
    ]),
    "manifest permissions must exactly match the documented permission set",
  );
});

test("manifest declares no unscoped static declarativeNetRequest fallback rules (#726)", () => {
  // Every supported browser (Chrome 116+, Firefox 140+) supports session-scoped
  // declarativeNetRequest rules, so no broad static fallback ruleset is needed.
  assert.strictEqual(
    manifest.declarative_net_request,
    undefined,
    "Manifest must not declare a static declarative_net_request fallback ruleset",
  );
  assert.strictEqual(
    existsSync(resolve(manifestDir, "rules/ollama-cors.json")),
    false,
    "Static rules/ollama-cors.json fallback must not be bundled",
  );
  assert.ok(
    (manifest.permissions || []).includes(
      "declarativeNetRequestWithHostAccess",
    ),
    "Manifest must keep declarativeNetRequestWithHostAccess for runtime session rules",
  );
  assert.ok(
    Number(manifest.minimum_chrome_version) >= 116,
    "Chrome 90+ (manifest pins 116+) is required for updateSessionRules",
  );
  assert.ok(
    Number.parseFloat(
      manifest.browser_specific_settings.gecko.strict_min_version,
    ) >= 140,
    "Firefox 113+ (manifest pins 140+) is required for updateSessionRules",
  );
});

test("declared network egress matches the documented allow-list (#180)", () => {
  // Every external host below is documented in PRIVACY.md ("Outbound Network
  // Connection Details") and README/STORE-LISTING permission justifications.
  // This test fails closed: adding a new destination requires updating the
  // docs and this list together. HTTP(S) scheme sources are reserved for
  // user-selected direct media URLs and remain gated by runtime host grants.
  // Dynamic direct-media URLs require scheme sources because the hostname is
  // only known after the user chooses a URL. Cross-origin requests are still
  // gated by runtime host permissions. Loopback stays on IPv4 and localhost.
  const documentedConnectSrc = new Set([
    "'self'",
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
  ]);

  const csp = manifest.content_security_policy?.extension_pages || "";
  const connectSrc = csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("connect-src "));
  assert.ok(connectSrc, "extension_pages CSP must declare connect-src");
  const declared = connectSrc
    .replace(/^connect-src\s+/, "")
    .split(/\s+/)
    .filter(Boolean);
  assert.deepStrictEqual(
    new Set(declared),
    documentedConnectSrc,
    "connect-src must match documented destinations and gated HTTP(S) media schemes",
  );

  assert.deepStrictEqual(
    new Set(manifest.host_permissions || []),
    new Set([
      "http://127.0.0.1/*",
      "http://localhost/*",
      "https://huggingface.co/*",
      "https://*.huggingface.co/*",
      "https://*.hf.co/*",
      "https://openrouter.ai/*",
      "https://opencode.ai/*",
    ]),
    "standing host_permissions must stay loopback plus fixed model/provider origins",
  );
  assert.deepStrictEqual(
    new Set(manifest.optional_host_permissions || []),
    new Set([
      "*://*/*",
      "*://*.bilibili.com/*",
      "*://*.hdslb.com/*",
      "*://*.youtube.com/*",
      "*://*.googlevideo.com/*",
      "*://*.bsky.app/*",
      "https://sponsor.ajay.app/*",
      "https://r.jina.ai/*",
    ]),
    "optional_host_permissions must exactly match the documented set",
  );
});

test("standing all-sites grant is optional and both docs explain the runtime ask (#722)", () => {
  assert.ok(
    !(manifest.host_permissions || []).includes("*://*/*"),
    "manifest must not keep a standing all-sites grant",
  );
  assert.ok(
    (manifest.optional_host_permissions || []).includes("*://*/*"),
    "manifest must declare all-sites as optional for runtime prompts",
  );

  for (const [file, text] of [
    [
      "PRIVACY.md",
      readFileSync(new URL("../../PRIVACY.md", import.meta.url), "utf8"),
    ],
    [
      "docs/STORE-LISTING.md",
      readFileSync(
        new URL("../../docs/STORE-LISTING.md", import.meta.url),
        "utf8",
      ),
    ],
  ]) {
    assert.match(
      text,
      /persistent side panel/i,
      `${file} must explain the persistent side-panel reason`,
    );
    assert.match(
      text,
      /selected[- ]tabs?/i,
      `${file} must explain the selected-tab reason`,
    );
    for (const host of manifest.host_permissions || []) {
      assert.ok(text.includes(host), `${file} must name standing host ${host}`);
    }
  }
});

test("extractor fetch hosts are declared and documented (#185)", () => {
  // The YouTube transcript fetch runs in the content script (page context),
  // so extension_pages connect-src does not bind it; what binds it is the
  // extractor's own host allow-list plus optional_host_permissions. Both
  // directions are pinned here: every host the extractor accepts must be
  // declared, and every declared pattern must be named in the docs.
  const youtubeSource = readFileSync(
    resolve(manifestDir, "content/extractors/youtube.js"),
    "utf8",
  );
  const suffixDecl = youtubeSource.match(/allowedSuffixes\s*=\s*\[([^\]]*)\]/);
  assert.ok(suffixDecl, "youtube.js must declare allowedSuffixes");
  const suffixes = [...suffixDecl[1].matchAll(/"(\.[^"]+)"/g)].map((m) => m[1]);
  assert.ok(suffixes.length > 0, "allowedSuffixes must not be empty");

  const optional = new Set(manifest.optional_host_permissions || []);
  for (const suffix of suffixes) {
    const pattern = `*://*${suffix}/*`;
    assert.ok(
      optional.has(pattern),
      `extractor-accepted host ${suffix} must be declared as ${pattern}`,
    );
  }

  const docTokens = new Set();
  for (const doc of ["../../PRIVACY.md", "../../docs/STORE-LISTING.md"]) {
    const text = readFileSync(new URL(doc, import.meta.url), "utf8");
    for (const [, token] of text.matchAll(/`([^`]+)`/g)) docTokens.add(token);
  }
  for (const pattern of optional) {
    assert.ok(
      docTokens.has(pattern),
      `declared permission ${pattern} must be named verbatim in PRIVACY.md or docs/STORE-LISTING.md`,
    );
  }
});

test("every extractor fetch host is declared or same-origin-documented (#205)", () => {
  // Fail-closed parity: adding a new egress host to any content extractor
  // requires declaring it (connect-src / optional_host_permissions) and
  // documenting it, so an undisclosed call like the former api.github.com
  // fetch or the undocumented reddit .json fetch cannot slip back in.
  const extractorsDir = resolve(manifestDir, "content/extractors");
  const csp = manifest.content_security_policy?.extension_pages || "";
  const connectSrc = (
    csp
      .split(";")
      .map((p) => p.trim())
      .find((p) => p.startsWith("connect-src ")) || ""
  )
    .replace(/^connect-src\s+/, "")
    .split(/\s+/)
    .filter(Boolean);
  const optional = [...(manifest.optional_host_permissions || [])];
  const coversHost = (host) => {
    const h = host.toLowerCase();
    for (const entry of connectSrc) {
      const e = entry.replace(/^https?:\/\//, "");
      if (e === h) return true;
      if (e.startsWith("*.") && (h === e.slice(2) || h.endsWith(e.slice(1))))
        return true;
    }
    for (const pattern of optional) {
      const m = pattern.match(/^\*:\/\/(\*\.|)([^/]+)\/\*$/);
      if (!m) continue;
      const base = m[2].toLowerCase();
      if (m[1] ? h === base || h.endsWith(`.${base}`) : h === base) return true;
    }
    return false;
  };

  const privacyText = readFileSync(
    new URL("../../PRIVACY.md", import.meta.url),
    "utf8",
  );
  for (const file of readdirSync(extractorsDir).filter((f) =>
    f.endsWith(".js"),
  )) {
    const source = readFileSync(resolve(extractorsDir, file), "utf8");
    if (!/\bfetch\s*\(/.test(source)) continue;
    // Absolute cross-origin targets must be declared; page-derived targets
    // (caption/track URLs validated against an allow-list, same-origin URLs
    // built from location.origin) are covered by the per-extractor docs.
    const absoluteHosts = new Set(
      [...source.matchAll(/https:\/\/([A-Za-z0-9.-]+)/g)].map((m) =>
        m[1].toLowerCase(),
      ),
    );
    for (const host of absoluteHosts) {
      assert.ok(
        coversHost(host),
        `${file} fetches absolute host ${host} which must be declared in connect-src or optional_host_permissions`,
      );
    }
  }

  // The reddit .json fetch is same-origin page context: it must stay built
  // from location.origin (reaching no new host) and stay documented.
  const redditSource = readFileSync(
    resolve(extractorsDir, "reddit.js"),
    "utf8",
  );
  assert.match(
    redditSource,
    /location\.origin/,
    "reddit.js .json fetch must stay same-origin (location.origin)",
  );
  assert.match(
    privacyText,
    /Reddit Thread JSON/,
    "PRIVACY.md must document the reddit same-origin thread fetch",
  );
});

test("Firefox CSP and optional data permissions cover separately consented remote generation", () => {
  const source = readFileSync(resolve(manifestDir, "vite.config.js"), "utf8");
  const firefoxCsp = source.match(/extension_pages:\s*"([^"]+)"/);
  assert.ok(firefoxCsp, "Firefox override must declare extension_pages CSP");
  const connect = firefoxCsp[1]
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("connect-src "));
  assert.ok(connect, "Firefox CSP must declare connect-src");
  assert.deepStrictEqual(
    new Set(connect.replace(/^connect-src\s+/, "").split(/\s+/)),
    new Set([
      "'self'",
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
    ]),
    "Firefox connect-src must include the same gated HTTP(S) media schemes",
  );
  assert.deepStrictEqual(
    manifest.browser_specific_settings.gecko.data_collection_permissions,
    {
      required: ["none"],
      optional: [
        "authenticationInfo",
        "websiteContent",
        "browsingActivity",
        "personalCommunications",
      ],
    },
    "Remote generation content permissions must remain optional",
  );
  assert.strictEqual(
    manifest.browser_specific_settings.gecko.strict_min_version,
    "140.0",
    "Desktop Firefox data collection permissions require version 140",
  );
  assert.strictEqual(
    manifest.browser_specific_settings.gecko_android?.strict_min_version,
    "142.0",
    "Firefox for Android data collection permissions require version 142",
  );
});

function extractConnectSrc(cspString) {
  const directive = (cspString || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("connect-src "));
  assert.ok(directive, "extension_pages CSP must declare connect-src");
  return new Set(
    directive
      .replace(/^connect-src\s+/, "")
      .split(/\s+/)
      .filter(Boolean),
  );
}

function findMissingLoopbackConnectSrc(hostPermissions, connectSrcSet) {
  const missing = [];
  for (const permission of hostPermissions || []) {
    const match = permission.match(/^http:\/\/([^/]+)\/\*$/);
    if (!match) continue;
    const host = match[1];
    if (
      !connectSrcSet.has(`http://${host}:*`) &&
      !connectSrcSet.has(`http://${host}`)
    ) {
      missing.push(permission);
    }
  }
  return missing;
}

test("every standing loopback host permission and validator host is covered by CSP connect-src (#808)", () => {
  const manifestConnectSrc = extractConnectSrc(
    manifest.content_security_policy?.extension_pages,
  );
  const viteSource = readFileSync(
    resolve(manifestDir, "vite.config.js"),
    "utf8",
  );
  const firefoxCsp = viteSource.match(/extension_pages:\s*"([^"]+)"/);
  assert.ok(firefoxCsp, "Firefox override must declare extension_pages CSP");
  const firefoxConnectSrc = extractConnectSrc(firefoxCsp[1]);

  assert.deepStrictEqual(
    findMissingLoopbackConnectSrc(
      manifest.host_permissions,
      manifestConnectSrc,
    ),
    [],
    "every standing http:// loopback host permission must appear in manifest connect-src",
  );
  assert.deepStrictEqual(
    findMissingLoopbackConnectSrc(manifest.host_permissions, firefoxConnectSrc),
    [],
    "every standing http:// loopback host permission must appear in Firefox connect-src",
  );

  // Negative check: an unbacked standing loopback host like http://[::1]/*
  // must fail the parity check when connect-src omits it.
  assert.deepStrictEqual(
    findMissingLoopbackConnectSrc(
      [...(manifest.host_permissions || []), "http://[::1]/*"],
      manifestConnectSrc,
    ),
    ["http://[::1]/*"],
  );

  assert.deepStrictEqual(new Set(LOOPBACK_HOSTS), ALLOWED_OLLAMA_HOSTS);
  const hostPerms = new Set(manifest.host_permissions || []);
  for (const host of ALLOWED_OLLAMA_HOSTS) {
    assert.ok(
      hostPerms.has(`http://${host}/*`),
      `validator loopback host ${host} must be declared in host_permissions`,
    );
    assert.ok(
      manifestConnectSrc.has(`http://${host}:*`),
      `validator loopback host ${host} must be declared in manifest connect-src`,
    );
    assert.ok(
      firefoxConnectSrc.has(`http://${host}:*`),
      `validator loopback host ${host} must be declared in Firefox connect-src`,
    );
  }
});
