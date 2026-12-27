# Apogee Developer Setup and Contribution Guide

This guide explains the Apogee codebase layout and repo folder structure. It covers testing steps. It shows how to contribute to each folder in the project.

## Prerequisites

- **Node.js**: Version 24.0.0 or newer. The repo `.nvmrc` pins Node 24.
- **Package Manager**: npm version 10 or newer.
- **Supported Browsers**: Chrome 116+, Edge 116+, Firefox 140+ on desktop, or Firefox for Android 142+ for extension testing.

## Local Environment Setup

1. Clone the repo to your local machine:
   ```bash
   git clone https://github.com/darshi1337/apogee.git
   cd apogee
   ```
2. Install extension dependencies:
   ```bash
   npm run install:extension
   ```

### Dev Container

VS Code and GitHub Codespaces users can skip the manual install. Open the repo in a Dev Container or a Codespace. `.devcontainer/` pins Node 24 and installs the extension dependencies when it starts.

The container builds and tests the extension. It does not run a browser or a local model server. Load the built extension in your host browser.

### Dependency overrides

`apogee-extension/package.json` pins eleven transitive deps above the ranges their parents declare. Each pin holds a patched release, so do not loosen one without checking `npm audit` first:

- `adm-zip@^0.6.1` (`onnxruntime-node` asks for `^0.5.16`). GHSA-xcpc-8h2w-3j85 covers a crafted ZIP that triggers a multi-gigabyte allocation. Fixed in 0.6.0.

- `sharp@^0.35.5` (`@huggingface/transformers` asks for `^0.34.5`). GHSA-f88m-g3jw-g9cj covers libvips flaws up to High severity. GHSA-wq5f-xc86-pv6w covers a flaw in the SVG rendering library. The pin holds both fixes.

- `brace-expansion@^5.0.12` (old `minimatch@3` asks for `^1.1.7`). GHSA-rgw5-rvv9-x895 and earlier brace-expansion DoS advisories apply. The override forces the patched 5.x line even where old minimatch asks for 1.x.

- `css-what@^8.1.0` (`cheerio-select` and `css-select@5` ask for `^6.1.0`; `css-select@7` asks for `^8.0.0`). GHSA-4x64-245j-54h4 covers raw selector delimiters escaping into stylesheets; GHSA-2xp8-p559-r942 and GHSA-9j36-46c5-8qff cover parser and serializer stack overflows. Fixed in 8.1.0.

- `shell-quote@^1.12.0` (`fx-runner` asks for `1.10.0`). GHSA-pqg4-j6r4-53mv is a critical command-injection advisory. Fixed in 1.11.0.

- `fast-uri@^4.2.3` (transitive). GHSA-58mr-gqgx-xq4g covers host confusion from a crafted URI. The 4.x line carries the fix.

- `js-yaml@^4.3.2` (transitive). Keeps the parser on the patched 4.x line.

- `minimatch@^11.0.1` (transitive). GHSA-g3hv-75wg-m249 covers denial of service from glob-pattern amplification. The 11.x line carries the fix.

- `multimatch@^8.0.0` (`web-ext` asks for `6.0.0`). The override follows `minimatch@11`, which no longer provides the default export that `multimatch@6` imports; version 8 uses the named export.

- `node-forge@^1.4.4` (`web-ext` via `@devicefarmer/adbkit` asks for `1.4.3`). Dependabot alert #48 covers a low-severity advisory patched in 1.4.4.
- **Accepted dev-only advisory:** GHSA-86w9-cpqp-85rv / CVE-2026-85393 affects RSA PKCS#1 v1.5 signature verification in `node-forge`, reached through the development-only chain `web-ext` → `@devicefarmer/adbkit` → `node-forge`. This chain is not included in `dist/`, and `npm audit --omit=dev` is clean. The CI package job also runs its existing `Verify vulnerable dev-only packages never ship in dist` guard. The `node-forge@^1.4.4` override carries the fix; do not lower it.

- **Accepted dev-only advisories:** GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w, and GHSA-pvqx-4ghw-x6gp cover quadratic CPU use in `domutils` `removeSubsets()`, `find()`/`findAll()`, and document-position comparison. The fixes are in 4.1.0. The dev-only chain runs through `addons-linter` → `cheerio@1.2.0` (`domutils@3.2.2`) and `linkedom` → `css-select@7` (`domutils@4.0.2`). `cheerio@1.2.0` does not work with `domutils` 4: forcing `domutils@4.1.2` makes `npm run lint:webext` fail with `adapter.isTag is not a function`. Neither chain ships in `dist/`, and `addons-linter` reads only local extension output. Keep the Dependabot alerts dismissed as tolerable risk, and re-test when `cheerio` supports `domutils` 4.1.0.

- `undici@^8.12.3` (transitive). Keeps the HTTP client on the patched 8.x line.

## Development and Build Commands

Run `install:extension`, `build`, `test`, `lint`, `format`, `build:watch`, and `package` from the repo root or inside the `apogee-extension` directory. `check:consistency` runs from the repo root only. The rest (`format:check`, `build:chrome`, `build:firefox`, `start:firefox`, `start:chrome`, `lint:webext`) live only inside `apogee-extension/`.

- **Watch Mode (Development)**:

  ```bash
  npm run build:watch
  ```

  Rebuilds both `dist/chrome` and `dist/firefox` output folders on their own whenever source files change.

- **Production Build**:

  ```bash
  npm run build
  ```

  Builds clean production bundles for Chromium (`dist/chrome`) and Firefox (`dist/firefox`).

- **Single Target Builds**:

  ```bash
  npm run build:chrome
  npm run build:firefox
  ```

- **Local Browser Runner (Interactive Testing)**:

  ```bash
  npm run start:firefox
  npm run start:chrome
  ```

  Opens a separate browser instance (Firefox or Chromium) pre-loaded with the local Apogee extension build. Use it for live debugging and hands-on testing.

- **Windows Build Notes**: Build scripts use POSIX env var syntax. If you use native Windows CMD or PowerShell, run build commands inside **Git Bash** or **WSL**. Then the POSIX syntax works.

## Repository Folder Guide and Contribution Rules

The repository root keeps project-wide policy and community docs (`README.md`, `CONTRIBUTING.md`, `PRIVACY.md`, `SECURITY.md`, `SUPPORT.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`). General guides live in `docs/`, the GitHub Pages site in `site/`, and repo automation in `scripts/`. The Apogee extension code lives in `apogee-extension/`. Below is what each extension folder holds, what files it has, and how to contribute to it. File lists are a snapshot; `ls` is the source of truth when they differ.

### 1. `content/` (Tab Context Extractor Scripts)

- **What it holds**: `content.js` (main injection script). `Readability.js` (bundled article parser from Mozilla). `highlight.js` (in-page passage highlight overlay). Site-specific extractors live in `content/extractors/`: `arxiv.js`, `bilibili.js`, `bluesky.js`, `devto.js`, `discourse.js`, `generic.js` (Readability fallback), `github.js`, `gitlab.js`, `gmail.js`, `hackernews.js`, `lemmy.js`, `lobsters.js`, `mastodon.js`, `reddit.js`, `stackoverflow.js`, `wikipedia.js`, and `youtube.js`. Shared helpers live in `thread.js` (page text, reply trees, page render) and `video.js` (timestamps, transcripts). `thread.js` loads first. Every extractor can call its helpers.

- **How to contribute**: Add a new extractor file in `content/extractors/` that reads DOM nodes cleanly without touching global window scope. Register your extractor in `lib/extract/pageExtraction.js`. Add a static HTML test fixture in `tests/extractors/fixtures/`. Add unit test cases in `tests/extractors/`.

### 2. `lib/` (Core Application Libraries)

The `lib/` folder holds plain JavaScript logic split into clean functional folders:

#### `lib/engines/` (AI Model Runtime Adapters)

- **What it holds**: `providers.js` (engine registry, ordered fallback chain, extracted-text fallback). `engineRules.js` (rules-based engine selection by input kind and context size). `ollamaClient.js` (Local Ollama HTTP streaming client). `llamaCppClient.js` (local llama.cpp SSE client). `transformersEngine.js` (WebAssembly CPU engine) and `idleDisposer.js` (shared 60-second idle teardown that frees the cached engine). `transformersLib.js` and `onnxWasm.js` (model lib loading). `embeddings.js` (on-device embedding client). `httpChatStream.js` (shared chat-completions streaming scaffold). `modelLimits.js` (per-engine chunk budgets). `remoteClient.js`, `remoteCredentials.js`, and `remoteModels.js` (opt-in catalog and generation client, consent and credential checks, and model allow-lists).

- **How to contribute**: Add new model configs to `providers.js` or improve token streaming handlers inside the provider clients and engine adapters. New engines plug into the `resolveEngineChain` order once instead of once per call site. Keep local inference on-device. Remote requests use the opt-in catalog client and separately authorized generation client. Both use fixed provider origins and separate consent. Catalog refresh sends the key. Generation also sends page, selected, pasted, or extracted text, title and URL, questions, and instructions.

#### `lib/extract/` (Text Extraction Routers)

- **What it holds**: `pageExtraction.js` (tab extraction router). `pdfExtract.js` (client-side PDF parsing with pdf.js). `docxExtract.js` (dep-free DOCX ZIP/XML parsing). `documentExtract.js` (dispatch for the other document types: `rtfExtract.js`, `odtExtract.js`, `latexExtract.js`, `mdxExtract.js`, `tableExtract.js` for CSV and TSV). `selection.js` (selected-text capture and length gating). `fileLimits.js` (upload and payload size caps).

- **How to contribute**: Add routing rules for new extractors or improve fallback text extraction for complex page layouts.

#### `lib/language/` (Detection and Translation)

- **What it holds**: `detectLanguage.js` (page and summary language detection). `languageOutput.js` (target-language generation and fallbacks). `opusTranslate.js` plus `opusTranslateEngine.js` (on-device OPUS translation).

- **How to contribute**: Extend language coverage or improve translation fallback handling.

#### `lib/retrieval/` (On-Device RAG and Semantic Search)

- **What it holds**: `rag.js` (on-device passage chunking, embedding with `all-MiniLM-L6-v2`, and vector similarity retrieval). `pastSummariesSearch.js` (on-device vector search across saved past summaries). `passageMatch.js` (summary-to-source passage grounding for highlight-in-page).

- **How to contribute**: Tune cosine similarity limits, passage overlap values, or improve vector search index speed.

#### `lib/storage/` (Extension Local Storage Managers)

- **What it holds**: `pageCache.js` (summary cache, SHA-256 page-address keys, 30-day expiry, content-hash reuse across URLs, sensitive-site exclusions, byte-budget eviction, atomic delete helper). `viewState.js` (per-tab popup state, byte-budget eviction). `activityAudit.js` (privacy audit log, order-index storage counts). `settings.js` (user preference storage and defaults). `remoteSettings.js` (remote catalog and generation consent, saved credentials, and request hold/abort wiring).

- **How to contribute**: Add user prefs or improve sensitive host exclusion patterns to guard user privacy.

#### `lib/summarize/` (Prompt Engineering and Chunking)

- **What it holds**: `prompts.js` (prompt template builders for articles, videos, and Q&A, plus the focus-keyword cap). `chunk.js` (dynamic token and character chunker). `cleaner.js` (model-output cleanup). `sections.js` (section-aware splitting). `mapReduce.js` (hierarchical map-reduce with tree-folding and OOM-safe fallbacks). `progress.js` (shared summarize progress tracker). `ollamaSummarize.js` (map-reduce pipeline runner and translation directives). `youtubeSummarize.js` plus `youtubeChapters.js` and `timestamps.js` (video transcript path). `questions.js` (suggested-question parsing).

- **How to contribute**: Improve prompt templates for clarity, improve hierarchical map-reduce chunking and tree-reduction, or improve target language translation handling.

#### `lib/util/` (Shared Helper Utilities)

- **What it holds**: error surfacing (`userError.js`, `connectionError.js`, `errorHelp.js`, `messages.js`), streaming plumbing (`streamState.js`, `streamBroadcast.js`, `streamExpiry.js`, `retry.js`, `withTimeout.js`), concurrency and locking (`mutex.js`), loopback networking (`ollamaHost.js`, `loopbackCors.js`), rendering and text (`markdown.js`, `i18n.js`, `a11y.js`, `exportFormat.js`, `readingTime.js`, `throughput.js`, `hash.js`, `url.js`), and extension plumbing (`permissions.js`, `log.js`, `diagnostics.js`, `notificationTargets.js`).

- **Cross-context and local locks (`mutex.js`)**: `createLock()` returns an `acquire(options)` function (with `tryAcquire()`, `pendingCount()` and `isLocked()` attached) that acts as a FIFO mutex.
  - **When to use a named lock (`createLock("name")`)**: use a named lock when multiple extension contexts (service worker, popup/side panel, offscreen document) read-modify-write shared `chrome.storage.local` keys or indexes. Named locks queue in-heap first and then serialize across contexts via the Web Locks API (`navigator.locks.request`), falling back to local-only when `navigator.locks` is unavailable (e.g. Node tests). Because cross-context state cannot be checked synchronously, `tryAcquire()` always returns `null` for named locks.
  - **When a local lock (`createLock()`) is enough**: omit the name for state confined to one JS heap or written by a single context without a shared index—specifically the in-memory engine singletons in `lib/engines/transformersEngine.js` (`acquireLock`, `acquireTranslatorLock`) and `offscreen/offscreen.js` (`acquireLock`), and single-context standalone-key writes in `persistSuggestedQuestionsIfAllowed` (`lib/storage/pageCache.js`, called only from `background/suggestQuestions.js`).
  - **Named locks in use**:
    - `apogee-page-cache` (`lib/storage/pageCache.js`): serializes `cacheOrder`, `contentCacheOrder`, and summary/content writes and evictions (`persistSummary`, `persistContent`, `sweepExpiredSummaries`, `removeCachedSummary`, `clearCachedPages`) across the service worker and popup.
    - `apogee-view-state` (`lib/storage/viewState.js`): serializes `viewStateOrder` and per-tab `popupViewState:<tabId>` writes, evictions, and cleanup (`saveViewState`, `saveViewStateIfJobMatches`, `clearAllViewStates`, `removeViewState`, `cleanupOrphanedViewStates`) across the service worker and popup.
    - `apogee-settings` (`lib/storage/settings.js`): serializes `settings` writes (`writeSettings`) across contexts using `navigator.locks.request` directly (with an in-heap promise chain) rather than `createLock()`.

- **How to contribute**: Add friendly user error mappers or shared util functions used across extension background scripts and popups.

### 3. `background/` (Service Worker Architecture)

- **What it holds**: `service-worker.js`, the Manifest V3 message router. It keeps routing, engine-running (`startLocalHttpStream`, `startTransformersStream`, `createBufferedStream`), background summarize/extract, lookups, and alarms. Five modules carry the rest: `streams.js` (stream registry, sliding expiry, offscreen relay, keep-alive), `finalize.js` (trusted finalize rebuild, summary persistence, notifications, preserved-text retry store), `suggestQuestions.js` (follow-up-question job plus its generation helpers), `loopbackProviders.js` (Ollama/llama.cpp host validation and provider descriptors), and `remoteGeneration.js` (authorized remote Summary, Ask, background, and multi-tab runs).

- **How to contribute**: Change service worker message listeners, improve token buffer streaming, or improve background idle timers. Put new stream lifecycle in `streams.js`, new persist/notify work in `finalize.js`, and new background jobs beside `suggestQuestions.js` — not inline in the router.

### 4. `offscreen/` (Chromium Inference Sandbox)

- **What it holds**: `offscreen.html` and `offscreen.js` give an offscreen document context on Chromium browsers. It runs WebLLM WebGPU and Transformers.js WebAssembly models outside service worker limits.

- **How to contribute**: Update offscreen message handlers, manage WebGPU device startup, or handle ONNX model weight caching.

### 5. `ui/` (Popup and Side Panel Interface)

- **What it holds**: `app.js` renders the shared popup and side-panel interface (Home, Summary, Ask, local file upload, Past Summaries search, Settings views). `app.html`, `app.css`, and `icons.js` (inline SVG icons) support it. `mock.js` stands in for `chrome` in non-extension contexts.

  Eleven modules carry the testable logic:

  - `jobs.js` owns the streaming-job runner (`runStreamingJob`) and the pre-stream double-click gate (`createJobStartGate`): start, view state, cancel, consume, and engine fallback.
  - `focusKeyword.js` handles keyword gating and page-change tracking.
  - `cappedInputs.js` handles input caps, counters, and autosave wiring.
  - `llamaModelPicker.js` handles the router-mode model list and field sync.
  - `effectiveConfig.js` builds the redacted configuration download.
  - `exportDialog.js` drives the export dialog.
  - `printHandoff.js` passes a PDF export to the `print.html` tab, which prints it.
  - `pastSummaries.js` owns past-summary search, debounce, and rendering.
  - `promptsContext.js` resolves summary and suggested-prompt cache keys.
  - `remoteSettings.js` wires the remote catalog and generation consent controls.
  - `summaryStream.js` renders incoming summary tokens with throttled redraws.

- **How to contribute**: Improve UI parts, update theme styles, improve accessibility, or add interactive controls while keeping extension design standards. Put new job flows through `runStreamingJob` and take the start gate (see **Start gate** below). Put new pure UI logic in an importable module with direct unit tests — not inline in `app.js`.

- **Start gate**: any action that does async setup before it starts a stream must take a `createJobStartGate()` token via `tryStart()` before its first `await`, return if it gets `null`, and `release(token)` in both `onStreamStart` and `finally`. Actions that start the same kind of run share one gate instance (`summaryStartGate` for summarize flows, `askStartGate` for ask); only add a new gate for a new kind of run. `runStreamingJob` does not take the gate for you, so skipping it lets a quick second click race an existing run.

### 6. `scripts/` (Build Automation and Verification)

- **What it holds**: Node scripts such as `model-libs.mjs` fetch and check model WebAssembly binary libs.

- **How to contribute**: Add automation scripts for build checks, dep checks, or asset updates.

### 7. `tests/` (Unit Test Suite and HTML Fixtures)

- **What it holds**: Dep-free unit tests run on the Node built-in test runner (`node --test`). They group into folders matching lib modules: `tests/background/`, `tests/content/`, `tests/engines/`, `tests/extract/`, `tests/extractors/`, `tests/helpers/`, and `tests/language/`. They also cover `tests/retrieval/`, `tests/storage/`, `tests/summarize/`, `tests/ui/`, and `tests/util/`. The suite adds `tests/manifest.test.js` plus static HTML fixtures in `tests/extractors/fixtures/`.

- **How to contribute**: Add unit test files matching `.test.js` naming, add realistic HTML fixtures for new extractors, and cover edge cases.

## Testing Workflows and Quality Assurance

Before you open a pull request, run the full tests and quality checks:

- **Run Unit Tests**:

  ```bash
  npm test
  ```

  Runs the full unit test suite across extractors, local file parsing, engines, retrieval, storage, prompts, chunking, permissions, and error handlers.

- **Run Linter Checks**:

  ```bash
  npm run lint
  ```

  Runs ESLint across the full codebase to enforce code quality standards.

- **Check Code Formatting**:

  ```bash
  npm run format:check
  ```

  Checks that JavaScript and Markdown files follow Prettier formatting rules.

- **Check Repo Consistency**:

  ```bash
  npm run check:consistency
  ```

  Run from the repo root. Verifies version sync across the four release files, the release badge, the store-listing stamp, required store assets, and that permissions match `PRIVACY.md` and `docs/STORE-LISTING.md`.

- **Package Store Artifacts**:

  ```bash
  npm run package
  ```

  Builds both browser targets and the Chrome ZIP and Firefox XPI. CI runs this on every pull request, including an artifact-name and manifest-transform check.

CI also runs CodeQL, dependency review, secret scanning, and workflow linting. A pull request must pass all required checks before it can merge.

## Browser Automation & E2E Testing

Tools such as **Playwright** or **Puppeteer** load and drive Apogee in automated browser test suites. Because Chromium extension APIs need headful runs, set `headless: false` when running browser automation.

### 1. Playwright (Chromium) Integration Example

Launch Playwright with the unpacked `dist/chrome` build preloaded:

```javascript
const { chromium } = require("playwright");
const path = require("path");

(async () => {
  const extensionPath = path.resolve("./apogee-extension/dist/chrome");

  const context = await chromium.launchPersistentContext("", {
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });

  const page = await context.newPage();
  await page.goto("https://en.wikipedia.org/wiki/Artificial_intelligence");

  // Trigger background summarize via keyboard shortcut (Alt+Shift+U)
  await page.keyboard.press("Alt+Shift+U");

  // Wait for processing and inspect storage
  await page.waitForTimeout(5000);
  const serviceWorker = context.serviceWorkers()[0];
  const storageData = await serviceWorker.evaluate(() =>
    chrome.storage.local.get(null),
  );
  console.log("Cached Summaries:", storageData);

  await context.close();
})();
```

### 2. Puppeteer (Chromium) Integration Example

```javascript
const puppeteer = require("puppeteer");
const path = require("path");

(async () => {
  const extensionPath = path.resolve("./apogee-extension/dist/chrome");

  const browser = await puppeteer.launch({
    headless: false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });

  const page = await browser.newPage();
  await page.goto("https://en.wikipedia.org/wiki/Artificial_intelligence");

  // Trigger background summarize via shortcut
  await page.keyboard.down("Alt");
  await page.keyboard.down("Shift");
  await page.keyboard.press("KeyU");
  await page.keyboard.up("Shift");
  await page.keyboard.up("Alt");

  await browser.close();
})();
```

### 3. Programmatic Service Worker Messaging

For custom test runners, call background service worker actions straight with WebExtension messaging:

```javascript
// Programmatically trigger background page summarization
chrome.runtime.sendMessage({
  type: "BACKGROUND_SUMMARIZE",
  tabId: activeTab.id,
});
```

## Guidelines for Pull Requests

- Keep PRs focused on a single feature, site extractor, or bug fix.
- Make sure all unit tests pass (`npm test`) and no new linter warnings appear (`npm run lint`).
- Run `npm run check:consistency` from the repo root.
- Keep on-device privacy promises by keeping all data handling and inference on your local machine.

Background/context-menu and selected-tab summaries require an additional default-off provider consent and an explicit user start. Sending generated summary text for follow-up questions requires a separate default-off suggestions consent. Automatic suggestions follow only a newly requested summary; restoring a summary never starts remote generation. Remote providers never enter automatic selection or fallback.
