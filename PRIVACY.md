# Apogee Privacy and Security Architecture

Apogee uses local generation by default: page content, summaries, and answers stay on your device through WebGPU, WebAssembly, or local loopback to Ollama or llama.cpp (`http://127.0.0.1`). If you separately enable and explicitly select remote generation, the selected provider receives your input and returns the generated response.

The details below state which network requests happen and what stays on disk. B2 supports optional remote catalogs, explicit Summary and Ask, and separately authorized background and selected-tab summaries. Catalog access and generation require separate consent. There is no automatic remote selection or fallback.

## Where Inference Happens

- **In-Browser mode**: Tokenization and inference run fully on your local device. They run on the GPU through WebGPU (WebLLM, default on Chrome and Edge). They also run on the CPU through WebAssembly (Transformers.js, default on Firefox and opt-in on Chrome and Edge). Your page content and summaries never go anywhere.

- **Local llama.cpp mode**: Page content travels only over local loopback (`http://127.0.0.1`) to your own `llama-server` process. It never reaches the cloud. Local Ollama mode works the same way. Apogee refuses any host other than `127.0.0.1` or `localhost`.

  You cannot set a remote llama.cpp server, even on purpose. If the server started with `--api-key`, the key stays with your other settings. Apogee sends it only to that loopback address. Diagnostics show it as `set` or `unset`, never by value.

- **Local Ollama mode**: Page content travels only over local loopback (`http://127.0.0.1`) straight to your own Ollama instance HTTP API. It never reaches the cloud. No middle backend sits in the path. The extension is the only client-side hop to Ollama.

## Outbound Network Connection Details

Apogee makes only a small set of outbound network requests:

- **Model Weight Downloads**: Hugging Face supplies model weights once in in-browser mode. Ollama pulls them in local mode. Apogee caches them and reuses them offline. This sends no page content, only the model weight files.

- **YouTube Transcripts**: On a YouTube page, the content-script extractor fetches the caption track of that video from YouTube endpoints (`youtube.com` or `googlevideo.com`). You already opened that site. The transcript feeds the model. The fetch stays strictly limited to real YouTube hosts.

  It runs in the content script (the context of the page itself, same-origin with the video page). The fetch answers to two gates: `optional_host_permissions` (`*://*.youtube.com/*`, `*://*.googlevideo.com/*`, asked on demand) and `activeTab`. The extension-pages `connect-src` list below does not cover it.

- **Direct Media URL Transcription**: When you explicitly summarize a supported direct audio/video file URL (for example, an MP3 or MP4), Apogee fetches that file from the URL in the extension page. If the current tab grant does not cover the media host, Apogee requests a one-site runtime grant for that hostname before downloading. The request uses `GET`, omits cookies (`credentials: "omit"`), disables cache, rejects redirects, and stops at the 100 MB file limit. Audio decoding, transcription, and speaker diarization run locally in the browser; the original media bytes are not sent to a transcription service. Only the resulting transcript is passed to the selected summarization engine, which follows the existing local/remote generation consent rules. Local transcription is limited to 10 minutes.

- **Optional Cloud Transcription**: Uploaded media is transcribed locally by default. Cloud transcription is disabled by default and requires a saved provider credential, browser permission, provider-specific consent, and explicit approval before each upload.

  Approved uploads send the original media file, filename, model identifier, and matching API credential to the selected provider at `https://api.openai.com/v1/audio/transcriptions` or `https://api.groq.com/openai/v1/audio/transcriptions`. Uploads are limited to 25 MiB.

  Credentials remain in extension-local storage, which is not encrypted at rest. Revoking consent prevents future uploads and aborts active requests but cannot recall transmitted data. Providers handle uploaded media under their own privacy policies. Direct media URL transcription remains local-only.

- **Podcast and Feed Transcripts**: Apogee fetches the feed XML when you summarize an RSS or Atom feed or a podcast episode page. It also fetches any published transcript files (JSON, WebVTT, SRT, or plain text) from the feed host and the transcript hosts. Requests use `GET` with cookies omitted. If no published transcript exists, Apogee falls back to the show notes or to local media transcription.

- **Social Video Media Download**: On tweet, broadcast, and Loom pages, Apogee downloads the media URL when you choose the media source. It then transcribes the media locally like a direct media file. The same runtime host grant and generation consent rules apply.

- **Bilibili Subtitles**: On a Bilibili page, the extractor fetches video subtitle metadata from the Bilibili API (`api.bilibili.com`). It fetches the subtitle track itself from the `hdslb.com` CDN. Both requests omit session cookies (`credentials: "omit"`).

  The metadata request carries only the video's public IDs—not page text or cookies. Subtitle content downloads from `hdslb.com` also leave out session cookies (`credentials: "omit"`). Videos without public subtitles fall back to a description-only summary.

- **Bluesky Thread Fetch**: On a Bluesky (`bsky.app`) post page, the extractor fetches this thread URL.

  `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread`

  It gets the fully nested reply tree without auth. Like the YouTube transcript fetch, this runs in the content script. The fetch answers to two gates: `optional_host_permissions` (`*://*.bsky.app/*`, which covers `public.api.bsky.app`, asked on demand) and `activeTab`.

  The request carries only the public `at://` URI of the post (taken from the URL you already view). It falls back to local DOM parsing when offline, blocked, or denied permission. It sends no cookies and no page content beyond the post ID.

- **Reddit Thread JSON (same-origin page context)**: On a Reddit comments page, the content-script extractor fetches the thread JSON of that page. The address is `{page origin}{page path}.json`, same origin as the comments page you already opened. It gets the fully nested reply tree without auth. Like the YouTube transcript fetch, this runs in the content script in the context of the page itself.

  It reaches no host other than the Reddit page itself. Only `activeTab` covers it. Neither `optional_host_permissions` nor the extension-pages `connect-src` list below covers it. The request sends no cookies (`credentials: "omit"`). It carries no page content beyond the viewed URL. It returns `null` when offline or blocked, and falls back to the generic extractor.

- **YouTube Sponsor Segment Lookup (SponsorBlock)**: When summarizing a YouTube video, Apogee asks the crowdsourced SponsorBlock API (`sponsor.ajay.app`) about sponsor reads and self-promotion. It cuts them from the transcript. This uses the SponsorBlock privacy-saving k-anonymity endpoint. Only the first 4 hex chars of the SHA-256 hash of the video ID go out.

  The video ID, URL, and page content never go out. Apogee picks the match locally. If the lookup fails, or the video has no SponsorBlock data, a local phrase heuristic runs instead. It makes no network call at all.

  The lookup is on by default. Turn it off in Settings under SponsorBlock ("Disable SponsorBlock requests"). Then no SponsorBlock request goes out, and the local heuristic strips sponsor reads on its own. Explicit remote catalog refreshes and generation are independent of this switch.

- **Optional Keyless Fallback for Blocked Pages**: This option is off by default. To enable it, turn it on in Settings and grant the optional `https://r.jina.ai/*` host permission. Apogee then sends the URL of a public `http` or `https` page to `https://r.jina.ai/` only when direct extraction fails or returns no content. Apogee strips URL fragments before it sends the request and omits cookies (`credentials: "omit"`). It skips PDFs, sensitive sites, hosts in your Private hosts list, local or private IP addresses, and URLs with credentials. When a summary uses this fallback, the extractor chip displays `r.jina.ai`.

- **Optional Remote Catalog Refresh**: Only after explicit opt-in, Settings can refresh model metadata from `https://openrouter.ai/api/v1/models` or `https://opencode.ai/inference/v1/models`. The providers receive the request, ordinary connection metadata such as your IP address, and the provider API key when authentication is used. Keys stay in extension-local settings (not sync storage) and go only to the matching fixed provider origin. Browser extension storage is not encrypted at rest, so protect access to your browser profile. Keys are available only through the worker credential helper and are redacted from public settings, configuration exports, and diagnostics. Firefox additionally requests the optional `authenticationInfo` data permission before sending a key.

  OpenRouter uses the `https://openrouter.ai/api/v1` API base; its free preset requires fresh catalog validation with all advertised prices explicitly zero. Generation sets `allow_fallbacks: false`. OpenCode Console / Go uses `https://opencode.ai/inference/openai/v1` for chat and the separate catalog endpoint above. It uses paid credits/Go access; the client excludes free models from this preset. Catalog results are metadata, not model weights or executable code.

- **Optional Remote Generation (B2)**: After separate generation consent, explicitly choosing a remote provider and clicking Summary or Ask sends page text, selected text, pasted text, or locally extracted uploaded-file text, the title and URL when present, the question, custom instructions, and generated intermediate text needed for the job. Chat requests go only to `https://openrouter.ai/api/v1/chat/completions` or `https://opencode.ai/inference/openai/v1/chat/completions`, with the matching saved credential. Long inputs can require multiple map/reduce calls; language handling can require additional calls. Background/context-menu and selected-tab summaries require an additional default-off provider consent and an explicit user start. Sending generated summary text for follow-up questions requires a separate default-off suggestions consent. Automatic suggestions follow only a newly requested summary; restoring a summary never starts remote generation. Remote providers never enter automatic selection or fallback.

  Firefox requests optional `authenticationInfo`, `websiteContent`, `browsingActivity`, and `personalCommunications` data permissions from the generation consent gesture. Consent and permission are checked before transmission. Revoking consent or permission stops future transmissions and aborts active requests, but cannot recall data already sent. The selected provider and any upstream model provider handle transmitted data under their own policies. Local history exclusions control storage; they do not prevent an explicitly requested remote send.

- **Enforced Connection Policy**: The `connect-src` directives in `apogee-extension/manifest.json` and `apogee-extension/vite.config.js` allow HTTP(S) connections from extension pages. This scheme-level allowance is needed because a direct media URL's host is not known until the user chooses the URL. It does not grant standing access to every host: browser host permissions still gate cross-origin requests, and direct media extraction requests only the media URL's hostname at runtime when the current tab grant is insufficient. Fixed model/provider destinations remain listed explicitly. Content-script fetches (YouTube transcripts and Reddit's same-origin thread JSON) run in the page context and are separately constrained by the extractor host allow-list, `optional_host_permissions`, and `activeTab`.

  The single shared loopback validator `validateLoopbackUrl` in `apogee-extension/lib/util/ollamaHost.js` serves the settings UI, the service worker, and the diagnostics display. It limits local links to loopback hosts only (`http://127.0.0.1` or `http://localhost`). It checks ports strictly (default port 11434 for Ollama, 8080 for llama.cpp).

## Executable Code and WASM Runtime Security

Each piece of runnable code, JavaScript and WebAssembly alike, ships inside the extension package. That includes the `onnxruntime-web` WASM runtime (used by the Ask local embedding model and the Transformers.js engine). It also includes WebLLM per-model WASM kernels. Apogee downloads the kernels and SHA-256 checks them at build time (see `apogee-extension/scripts/model-libs.mjs`). It never fetches them from a CDN or GitHub at runtime. Only model weights (data files, not runnable code) come from Hugging Face at runtime, as stated above.

## Client-Side PDF Text Parsing

PDF text extraction runs fully client-side with `pdf.js`, bundled directly into the extension. A PDF opened in a tab downloads through the network context of that tab. Apogee reads a PDF picked or dropped into the popup directly from the local `File` object. Only pulled text reaches the model. The file itself never passes through any other process.

## Client-Side DOCX and Text Input

The popup parses DOCX files picked or dropped into it locally from their ZIP/XML structure. No document-conversion service or heavy parser dep takes part. Apogee also reads text, Markdown, MDX, LaTeX, JSON, HTML, CSV, TSV, RTF, and ODT files locally, plus pasted text. Picked files cap at 50 MB.

Pasted, selected, or plain-text input caps at 100,000 characters. A note tells you when truncation happens. These inputs reach the selected local engine or, after separate remote generation consent and an explicit user action, the selected remote provider. Original file bytes stay local; extracted text can be transmitted.

## Local Ollama Connection Architecture

To reach Ollama, Apogee strips the `Origin` header from its own loopback requests. It registers a session-scoped `declarativeNetRequest` rule at runtime targeting `localhost` and `127.0.0.1`. The rule matches only requests initiated by Apogee itself from no tab at all (`TAB_ID_NONE`), with loopback initiators excluded. Ollama then accepts them with no `OLLAMA_ORIGINS` env var setup.

Website pages, website service workers, and pages open from a local dev server always keep their `Origin` header. The CSRF guards of your other local services stay intact. Apogee ships no broad static fallback rule.

This is a local on-device request path, not a data path to any third party. Ollama itself binds to `127.0.0.1` by default. No host on your network reaches it.

## Telemetry and Analytics Policy

Apogee ships no Google Analytics, Mixpanel, crash-reporting SDKs, or telemetry of any kind. Apogee collects no usage data and no perf metrics.

## Activity & Privacy Audit View

Settings includes an **Activity & Privacy Audit** panel. It gives full visual insight into local runs:

- **Network Egress**: The badge describes enabled features, not measured traffic. With SponsorBlock and remote access off it reads **100% local**; documented weight and extractor downloads still apply. Catalog consent with a saved key reads **Local inference + remote model catalog**. Separate generation consent with catalog consent and a saved key reads **Opt-in remote generation + remote model catalog**. SponsorBlock is appended when enabled; alone it reads **Local + SponsorBlock API**. These labels indicate available network features, not whether a request occurred or a model is currently eligible.

- **Pages processed**: It shows how many recent page extractions the capped log holds. The log lists title, URL, content char length, page type, and timestamp.

- **Cached items**: It shows the number of cached summary and page-text entries.

## Local Data Storage Controls

- **Cached Summaries and Page Text**: A local cache makes popup reopens fast. Apogee keeps it in extension storage (`chrome.storage.local`). It holds summaries, suggested prompts, pulled page text for articles, and your recent questions and answers. The data stays on your device. Summaries expire after 30 days. If another page has the same content and you use the same settings, model, and provider, Apogee reuses the saved summary. A one-way hash of the content finds the match. Sensitive sites never take part. When the cache is full, it deletes the oldest entries first. Entry-count and byte budgets apply. Each entry has a size cap. If the disk is full, you get a message. Web content keys come from a truncated SHA-256 of the URL.

  Pasted and local-file summaries use a content-derived local identity. They invent no web origin. Reopened past summaries show no clickable links. With no page context to check a link against, every link stays plain text.

- **Sensitive Sites Exclusion List**: Apogee never caches sensitive sites. Pages on known webmail and messaging hosts stay short-lived, no matter your settings.

  The list: Gmail, Outlook, Proton Mail, Yahoo Mail, Google Messages, WhatsApp Web, Telegram Web, Slack, Discord, Microsoft Teams.

  This is a fixed list, not content detection. Under Settings, then Privacy, name your own hosts (one per line) for the same treatment.

  Examples: a bank, a health portal, your own mail server, or a smaller webmail provider. A host you add also covers its subdomains. Anything on neither list follows normal caching, unless you pick `"Don't save, delete history"`.

- **Session-Only Storage and On-Demand Clearing**: Under Settings, then Privacy, pick `"Don't save, delete history"`. Then no page-derived data reaches disk. Click `"Clear cached data"` to wipe all cached content on demand. Your prefs stay.

- **Configuration Download**: Settings has a **Download configuration** action. It saves `apogee-config.json` on your device with the extension version, browser, WebGPU state, redacted settings, and the keys that still hold their default values. Custom instructions, private hosts, API keys, and custom hosts appear as a shape, not their contents. Nothing is uploaded.

- **Exports**: Apogee builds an export on your device, only when you ask for one, and saves no transcript or page text for it. A full transcript export uses only what the popup or side panel still holds. For PDF, Apogee hands the document in memory to its own print tab. The tab has a generic title, and its address carries nothing about the page.

- **Model Weights Storage**: Model weights stay in standard browser cache structures locally. They never go out.

## Browser Permission Sandboxing

Apogee asks for a tight set of browser permissions to enforce security sandboxes:

- **`activeTab` and `scripting`**: Apogee cannot read your browsing history. It reads the current active tab only when you click Summarize or Ask, right-click and pick "Summarize this page", or use the keyboard shortcut. When you choose "Summarize with Apogee" for selected tabs, it reads the tabs you have highlighted in the current window.

  The popup reads local files and pasted text only after you pick or give them there.

- **`storage`**: It holds your prefs, provider keys and separate consent choices, plus the local cache stated above. Provider keys are local credentials, sent only to their fixed provider origin for explicitly requested authenticated catalog refresh or authorized generation.

- **`tabs`**: It lets the side panel see which tab is active so it re-renders on tab switches. For an explicit multi-tab summary it finds the tabs highlighted in the current window. It reads only tab ids, URLs, and titles. It reads no browsing history.

- **`unlimitedStorage`**: It lifts the default quota on `chrome.storage.local`. Cached summaries and page text survive normal storage pressure. It grants access to nothing beyond that cache.

- **`offscreen` (Chrome and Edge only)**: It runs the in-browser WebLLM engine in a hidden document. A service worker cannot reach WebGPU directly. It also runs the Transformers.js engine there when picked. A service worker cannot load it reliably either.

  The Firefox build neither uses nor asks for it. Transformers.js runs directly in the background page there instead.

- **`sidePanel` (Chrome and Edge only)**: It keeps the current Apogee local interface open next to the page instead of in the short-lived toolbar popup. It grants no page or network access. The Firefox build does not ask for it.

- **`alarms`**: It schedules the housekeeping timers. They close the idle in-browser model and clean up finished request buffers. These timers live on when the background worker pauses between uses. No user data takes part.

- **`declarativeNetRequestWithHostAccess`**: It backs the runtime session rule that strips the `Origin` header from Apogee's own loopback Ollama and llama.cpp requests (`127.0.0.1` and `localhost`). The rule is scoped to Apogee's own extension initiator domain and non-tab requests (`TAB_ID_NONE`), with no static fallback.

  Website pages, website workers, and local dev servers keep their `Origin` headers. It rewrites headers only on hosts the extension already reaches.

- **Host & Optional Host Permissions**: Apogee installs with standing host access only to local loopback hosts (`http://127.0.0.1/*` and `http://localhost/*`) for your local Ollama and llama.cpp servers, plus the fixed model and provider origins. Extension pages need that host access to download model weights from `https://huggingface.co/*`, `https://*.huggingface.co/*`, and `https://*.hf.co/*`, and to reach the selected remote provider at `https://openrouter.ai/*` or `https://opencode.ai/*`. Those are the same fixed origins as the extension-pages `connect-src` list, not broad web access.

  Apogee does not hold a standing all-sites grant. The optional all-sites entry (`*://*/*`) only lets the browser ask at runtime, after the temporary `activeTab` grant is gone. That happens when the persistent side panel stays open across a tab switch, or when you summarize selected tabs: the panel outlives the tab grant, and a selected-tab summary reads tabs other than the active one. The side panel requests only the site's own origin (`*://hostname/*`). A selected-tab summary cannot scope individual origins before reading the highlighted tabs, and Chrome drops the click gesture once the listener awaits, so it asks once for `*://*/*` first. Turning on **Summarize on tab switch** (off by default) also asks for `*://*/*`, because a tab switch is not a click that could prompt. While it is on and the side panel is open, Apogee reads and summarizes a tab you switch to that has no saved summary. It skips sensitive sites and your private hosts, and never runs with a remote provider. All these requests are made only from your click: the popup path keeps using `activeTab` without a prompt. Otherwise page text is read only when you ask for processing. The temporary tab grant expires on navigation.

  Site-specific cross-origin domains stay listed as `optional_host_permissions` in `manifest.json`, because each feature asks for its own surface on demand: `*://*.bilibili.com/*` and `*://*.hdslb.com/*` for Bilibili subtitle metadata and tracks, `*://*.youtube.com/*` and `*://*.googlevideo.com/*` for YouTube caption tracks, `*://*.bsky.app/*` for the public Bluesky thread endpoint (`public.api.bsky.app`), `https://sponsor.ajay.app/*` for the SponsorBlock lookup, and `https://r.jina.ai/*` for the opt-in keyless fallback for blocked pages. Where the browser has no permissions API, these gates stay denied instead of failing open.

  Verbatim, the manifest holds `http://127.0.0.1/*`, `http://localhost/*`, `https://huggingface.co/*`, `https://*.huggingface.co/*`, `https://*.hf.co/*`, `https://openrouter.ai/*`, and `https://opencode.ai/*` as standing hosts. It holds `*://*/*`, `*://*.bilibili.com/*`, `*://*.hdslb.com/*`, `*://*.youtube.com/*`, `*://*.googlevideo.com/*`, `*://*.bsky.app/*`, `https://sponsor.ajay.app/*`, and `https://r.jina.ai/*` as optional hosts. Catalog consent, generation consent, and Firefox optional data permissions remain separate gates.

- **`contextMenus`**: It adds the "Summarize this page" right-click menu entry. It sees no more of your browsing than the page you right-clicked. `activeTab` already covers that page.

- **`notifications`**: It shows a local OS note when a summary started by right-click or keyboard shortcut ends or fails. You know it is ready without keeping the popup open. Purely local UI. No data leaves your device to show it.
