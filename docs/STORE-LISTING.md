# Chrome Web Store listing

Version-controlled copy of the Apogee CWS submission fields. Update with each store submission. Version at last edit: 0.3.1<!-- x-release-please-version -->.

Packaging: upload a ZIP of the Chromium build (`dist/chrome`), not a CRX. The store repacks and signs it. `npm run package` makes the release ZIP.

## Extension name

The title "Apogee" did not say what the extension does. The store title must keep the brand and name the job. Chrome Web Store allows 45 characters.

| Candidate | Length | Assessment |
| --- | --- | --- |
| **Apogee – Local AI Page Summarizer** | 33 | Chosen. Keeps the brand, names the job, and says the work stays local. |
| Apogee – Local Page Summarizer | 30 | Clear, but omits the AI search term. |
| Apogee – On-Device Page Summarizer | 34 | Uses a less common term for local operation. |
| Apogee – Page & Video Summarizer | 32 | Does not say local. |
| Apogee – AI Summarizer for Pages | 32 | Does not say local. |
| Apogee – Summarize Pages Locally | 32 | Reads as an instruction, not a name. |

Chosen name: **Apogee – Local AI Page Summarizer** (33 characters, under the 45-character limit). The manifest `name`, the Chrome Web Store title, and the Firefox Add-ons and Microsoft Edge Add-ons listing names use this exact string. The extension ID and store URLs do not change.

| Store                  | Listing name                      |
| ---------------------- | --------------------------------- |
| Chrome Web Store       | Apogee – Local AI Page Summarizer |
| Firefox Add-ons        | Apogee – Local AI Page Summarizer |
| Microsoft Edge Add-ons | Apogee – Local AI Page Summarizer |

## Product details

- **Title:** Apogee – Local AI Page Summarizer

- **Summary:** Summarize pages and ask follow-up questions. In-browser AI needs no API key. Optional remote AI requires your own API key.

- **Category:** Productivity

- **Language:** English (United States)

- **Homepage URL:** https://darshi1337.github.io/apogee/

- **Support URL:** https://github.com/darshi1337/apogee/issues

- **Privacy policy URL:** https://github.com/darshi1337/apogee/blob/main/PRIVACY.md

- **Mature content:** No

### Description

Get the main points from a web page, a podcast or RSS feed, or a YouTube or Bilibili transcript. You can also summarize documents and media files, or paste text. Ask follow-up questions about the source when you need more detail.

By default, Apogee generates summaries and answers on your device. In-browser generation needs no API key. To use an optional remote provider, opt in separately and supply your own API key.

PRIVACY

- No cloud inference by default. Models run on your device.

- In-browser generation needs no API key, sign-in, or account. Your local llama.cpp server may require its own key. Optional remote catalogs and generation use your own provider key with separate consent.

- No analytics or tracking.

- Network access stays limited to these cases:

  - Model weight downloads from Hugging Face on first run. The dedicated translation engine uses a model from the same place, only if you opt in.

  - Your own Ollama or llama.cpp server on a local loopback address.

  - For YouTube videos, Apogee fetches the caption track of the viewed video (youtube.com / googlevideo.com). It also calls the community SponsorBlock API to skip sponsor parts. Only a k-anonymity hash prefix goes out. Opt out under Settings, then Privacy to disable the SponsorBlock lookup.

  - For Bilibili videos, Apogee fetches subtitle metadata from api.bilibili.com and the track from hdslb.com. Both requests omit cookies and send only public video IDs.
  - For podcast and RSS or Atom feeds, the extension fetches the feed URL.
  - For tweet, broadcast, and Loom pages, it also fetches page metadata and media URLs.

  - For Bluesky posts, the public AT Protocol thread endpoint (public.api.bsky.app).

  - For Reddit threads, the thread JSON of the viewed page (same-origin fetch, no extra host).

  - Explicit opt-in catalogs: `https://openrouter.ai/api/v1/models` and `https://opencode.ai/inference/v1/models`. Requests send connection metadata and the matching saved credential. Keys remain in extension-local storage, which is not encrypted at rest; only the worker credential helper reads them, and public settings, exports, and diagnostics redact them. Separate generation consent enables Summary and Ask at `https://openrouter.ai/api/v1/chat/completions` and `https://opencode.ai/inference/openai/v1/chat/completions`. These send page, selected, pasted, or extracted uploaded text, title/URL when present, questions, instructions, and needed intermediate generated text. Map/reduce and language handling can make multiple requests. OpenRouter requires fresh explicitly zero prices and `allow_fallbacks: false`; OpenCode Console / Go uses paid credits/Go models and this client preset excludes free models. Credentials go only to the matching fixed origin.

- Page content stays local for local generation. Explicit remote generation sends the input described above to your selected provider under its and any upstream model provider's policies. Revocation stops future transmissions and aborts active requests, but cannot recall data already sent. Background/context-menu and selected-tab summaries require an additional default-off provider consent and an explicit user start. Sending generated summary text for follow-up questions requires a separate default-off suggestions consent. Automatic suggestions follow only a newly requested summary; restoring a summary never starts remote generation. Remote providers never enter automatic selection or fallback.

SUPPORTED ENGINES

- In-browser generation uses WebGPU (WebLLM) by default on Chrome and Edge. WebAssembly (Transformers.js) is the Firefox default and an alternative on Chrome and Edge. The browser downloads model weights on first use and caches them for offline inference.

- Local generation can also use your own Ollama or llama.cpp server over a loopback connection.

- Optional remote generation uses OpenRouter or OpenCode with the separate permissions described above.

WHAT IT DOES

- Summarize web pages such as articles, blog posts, docs, long threads.

- Summarize documents and text files on your device, or paste text from an offline app.

- On Chrome and Edge, keep Apogee open in the side panel while reading, scrolling, or taking notes.

- Summarize YouTube and Bilibili videos from their transcript, with a "Key moments" timeline. Each link jumps the video to that moment.
- Summarize podcast episodes and RSS or Atom feeds with the same transcript-first preference.
- Transcribe local audio and video files on your device with speaker labels where they are detectable.
- See keyframe slides with transcript windows for video pages that expose them.

- Ask questions about the page or given content. Apogee reads the whole source with on-device retrieval, not just the first few thousand chars. Answers can come from deep inside a long article, PDF, or transcript.

- On Chrome and Edge, click a summary bullet to find its source passage. When Apogee finds a match, it scrolls to the passage and highlights it.

- Semantic summary search covers saved past summaries in real time. It uses on-device vector search across titles and summary bodies.

- Multiple summary formats exist: bullets, sentences, or paragraphs. Switch them right under the Summarize button.

- Custom instructions hold your standing guidance ("Explain like I'm five", "Focus on the technical details"). They apply to each summary and answer.

- Per-page focus keywords ("Focus on... (optional)", up to 200 characters) steer article, document, and pasted text summaries toward specific topics. They stay hidden on video, discussion, and multi-tab pages.

- Summaries come in your language. Pick one of 37 output languages (including English), or keep the page's own language. The summarization model itself translates. Dedicated on-device translation models offer another option.

Fast ways to summarize without opening the popup:

- Right-click a page, then "Summarize this page".

- Use the keyboard shortcut (default Alt+Shift+U). You can change it in your browser’s extension settings.

A system note tells you when the summary is ready.

HOW APOGEE COMPARES

- Data path: Local by default on your device or loopback server. Cloud summarizers route page text through vendor or model-provider servers; Apogee sends text off-device only when you opt in to OpenRouter or OpenCode.

- Engine: Runs built-in WebGPU or WebAssembly models directly in Chrome, Edge, or Firefox, and also connects to local Ollama or llama.cpp. Local-server extensions connect to a separate local server; built-in browser assistants stay tied to one browser.

- Account or key: No account or API key for in-browser models. Local llama.cpp servers may use a local key, and optional remote providers use your own API key.

- Price: Free and source-available (MITNC-1.1). Paid cloud plans or API credits apply only if you opt in to a paid remote provider.

REQUIREMENTS

- For Chromium builds, use Chrome or Edge 116+ (or another browser based on Chromium 116+).

- The default WebGPU mode on Chrome and Edge requires WebGPU support. Firefox defaults to WebAssembly.

- On Chrome or Edge without WebGPU, switch to WebAssembly in Settings or use a local server.

LICENSE

Apogee is free and source-available under the MITNC-1.1 license. Source, issues, and releases: https://github.com/darshi1337/apogee

## Alternative comparison

Factual comparison of Apogee with four current browser summarization alternatives across the points buyers check: where page text goes, which engines run, account or key requirements, and price.

| Product | Data path | Engine | Account or key | Price |
| --- | --- | --- | --- | --- |
| **Apogee** | On device for in-browser and loopback (`127.0.0.1`, `localhost`) generation; optional opt-in remote generation sends input to OpenRouter or OpenCode. | Built-in WebGPU (WebLLM) and WebAssembly (Transformers.js), local Ollama or llama.cpp, plus opt-in OpenRouter or OpenCode. | No account or key for in-browser models; optional local llama.cpp key; own provider key for opt-in remote generation. | Free, source-available (MITNC-1.1); optional remote providers use your own plan or credits. |
| **Page Assist** | Local browser to your own Ollama or OpenAI-compatible server; no Page Assist servers ([Privacy](https://docs.pageassist.xyz/privacy.html), checked 2026-11-28). | Local Ollama, LM Studio, or OpenAI-compatible local or remote APIs ([GitHub](https://github.com/n4ze3m/page-assist), [Docs](https://docs.pageassist.xyz/), checked 2026-11-28). | No Page Assist account; API key only when using a keyed OpenAI-compatible endpoint ([Docs](https://docs.pageassist.xyz/), checked 2026-11-28). | Free, open source (MIT) ([GitHub](https://github.com/n4ze3m/page-assist), checked 2026-11-28). |
| **HARPA AI** | Stays in the browser until prompted; prompts go to HARPA cloud servers (not stored) or directly to your own AI login or API provider ([Privacy](https://harpa.ai/privacy), checked 2026-11-28). | HARPA cloud models (GPT, Claude, Gemini, Grok, Perplexity), web AI logins, or own API keys ([Pricing](https://harpa.ai/pricing), [Privacy](https://harpa.ai/privacy), checked 2026-11-28). | Free tier uses your own ChatGPT, Claude, or Gemini login or API key; paid plans use a HARPA account ([Pricing](https://harpa.ai/pricing), checked 2026-11-28). | Free tier with usage limits; paid Pro, Teams, and X Lifetime plans ([Pricing](https://harpa.ai/pricing), checked 2026-11-28). |
| **Kagi Summarize** | Sends URL or text to Kagi servers; Kagi states AI requests are not saved or linked to a customer account ([Privacy](https://kagi.com/privacy), checked 2026-11-28). | Kagi hosted models (Cecil, Agnes, Muriel) via browser extension, web app, or API ([Docs](https://help.kagi.com/kagi/summarizer/), checked 2026-11-28). | Kagi account for extension and web app; API token for API access ([Docs](https://help.kagi.com/kagi/summarizer/), [API](https://help.kagi.com/kagi/api/summarizer.html), checked 2026-11-28). | Free 100-search trial, then paid membership (Starter $5/mo, Professional $10/mo, Ultimate $25/mo) or prepaid API credits ([Pricing](https://kagi.com/pricing), [API](https://help.kagi.com/kagi/api/summarizer.html), checked 2026-11-28). |
| **Brave Leo** | Sends prompt and page context to Brave Leo servers (not retained or used for training), or to your own model via Bring Your Own Model ([Overview](https://brave.com/leo/), [Privacy](https://brave.com/privacy/browser/), checked 2026-11-28). | Built into Brave browser; Brave-hosted models (Claude, Llama, Mixtral) plus Bring Your Own Model for local or remote endpoints ([Overview](https://brave.com/leo/), checked 2026-11-28). | No account or login for the free tier; Brave account for Leo Premium; own endpoint or key for Bring Your Own Model ([Overview](https://brave.com/leo/), checked 2026-11-28). | Free tier built into Brave with usage limits; paid Leo Premium subscription ([Overview](https://brave.com/leo/), [Privacy](https://brave.com/privacy/browser/), checked 2026-11-28). |

### Why named alternatives stay out of the store description

The store description above includes a short category-level `HOW APOGEE COMPARES` block instead of named competitor brands. Chrome Web Store [Listing Requirements](https://developer.chrome.com/docs/webstore/program-policies/listing-requirements) flag lists of third-party brands in extension metadata as keyword spam, and plain-text store descriptions cannot render tables or linked check dates to keep third-party plan and pricing claims verifiable over time. Re-verify the rows above against their primary sources before each release.

## Single purpose description

Apogee summarizes the web page, video, or PDF the user currently views and answers questions about that content. Both tasks use a local AI model by default through WebGPU, WebAssembly, Ollama, or llama.cpp. Explicitly selected remote generation is optional and requires separate consent.

Each permission and feature serves summarization and question-answering of content the user actively selects. Local generation keeps content on device; opt-in remote generation transmits input to the selected provider as disclosed above.

## Permission justifications

**activeTab** Apogee reads the content of the page the user actively views. It acts only when the user clearly starts it (toolbar click, right-click menu, or keyboard shortcut). It summarizes that page or answers questions about it. activeTab grants access to the current tab on user action. It avoids broad host permissions across all sites. When the persistent side panel outlives the temporary tab grant, Apogee asks for one-site access at that moment; a selected-tab summary asks once for the optional all-sites grant because the highlighted tabs' origins cannot be scoped before the click gesture ends (see Optional host permission justification below).

**scripting** On user action, Apogee injects a content script into the active tab. It pulls the readable text of the page (article body, YouTube transcript, or PDF text) to summarize. It scrolls to the source passage of a summary line and highlights it. It runs only on the tab the user started it on.

**tabs** Apogee sees which tab is active so the persistent side panel re-renders when the user switches tabs. It reads only the active tab id, URL, and title. It reads no browsing history and tracks no other tabs.

**storage** Stores local settings, the selected provider/model, summary format, provider keys, and separate catalog and generation consent choices between sessions. Credentials are sent only to their matching fixed origin for an explicitly requested catalog refresh or authorized generation. Public settings redact credentials.

**offscreen** On Chromium, the extension service worker cannot reach WebGPU. Apogee uses an offscreen document to run the in-browser AI model outside any visible tab. It runs WebLLM on WebGPU, or Transformers.js on WebAssembly. Summarization runs in the background with no dedicated page.

**sidePanel** It keeps the current Apogee local summary and Ask interface open next to the page. It offers another choice besides the short-lived toolbar popup. It grants no access to page content or any network resource.

**unlimitedStorage** In-browser AI model weights are large (about 270 MB to 2.2 GB). Apogee caches them locally, so they download only once and then run fully offline.

unlimitedStorage stops the browser default storage quota from dropping these cached model files.

**alarms** It gives stable background timing under Manifest V3. The service worker ends when idle. Apogee schedules alarms to clean up finished summary streams. It closes the idle offscreen AI document after a timeout. Plain timers would not live through worker pauses.

**declarativeNetRequestWithHostAccess** Apogee strips the `Origin` header from its own requests to the user's local Ollama or llama.cpp server on `127.0.0.1`/`localhost`. Ollama accepts them without hand-set `OLLAMA_ORIGINS`. A runtime session-scoped rule matches only requests initiated by Apogee itself from no tab (`TAB_ID_NONE`). No request from any website changes.

Apogee ships no broad static fallback rule. The rule changes nothing else. It blocks nothing else. It redirects nothing else.

**contextMenus** It adds a right-click "Summarize this page" menu item. Users start summarization straight without opening the popup.

**notifications** It shows a system note when a summary asked for with keyboard shortcut or context menu is ready. The popup often stays closed while the model generates.

**Host permission justification** (`http://127.0.0.1/*`, `http://localhost/*`, `https://huggingface.co/*`, `https://*.huggingface.co/*`, `https://*.hf.co/*`, `https://openrouter.ai/*`, `https://opencode.ai/*`) Loopback host permissions link Apogee to the user's own local Ollama and llama.cpp servers. The Hugging Face origins let extension pages download model weight files. The OpenRouter and OpenCode origins are the fixed optional catalog and generation endpoints. These are the same fixed origins as the extension-pages CSP `connect-src`, not broad web access. Catalog consent, generation consent, and Firefox optional data permissions remain separate requirements. Firefox requests `authenticationInfo`, `websiteContent`, `browsingActivity`, and `personalCommunications` from the generation consent gesture. Apogee reads page text when the user requests processing.

**Optional host permission justification** (`*://*/*`, `*://*.bilibili.com/*`, `*://*.hdslb.com/*`, `*://*.youtube.com/*`, `*://*.googlevideo.com/*`, `*://*.bsky.app/*`, `https://sponsor.ajay.app/*`, `https://r.jina.ai/*`) The manifest states these as `optional_host_permissions` in `manifest.json`; none is granted at install. `*://*/*` only lets Apogee ask at runtime after the temporary `activeTab` grant is gone. That happens when the persistent side panel stays open across a tab change, or when the user summarizes selected tabs, which read tabs other than the active one. The side panel requests only the site's own origin (`*://hostname/*`). Each feed, social video media host, or direct media file URL may need a one-site grant for its hostname. The extension page downloads files after this grant. We make that request only when the user explicitly summarizes the URL and the current tab grant is insufficient. A selected-tab summary cannot scope individual origins before reading the highlighted tabs, and Chrome drops the click gesture once the listener awaits, so it asks once for `*://*/*` first. Turning on the default-off "Summarize on tab switch" setting also asks for `*://*/*`, because a tab switch is not a gesture that could prompt. It works only while the side panel is open, skips sensitive and private hosts, and never runs with a remote provider. All requests run from the user's click: the popup path keeps using `activeTab` without a prompt.

When the user summarizes a Bilibili or YouTube video, Apogee checks granted permissions. It asks the user on demand before it fetches subtitles from the Bilibili API (`api.bilibili.com` / `hdslb.com`) or the video caption track from YouTube endpoints through the page content script (`youtube.com` / `googlevideo.com`). It fetches SponsorBlock timestamps (`sponsor.ajay.app`, opt out under Settings, then Privacy to turn the lookup off fully). It uses `https://r.jina.ai/*` only if the user turns on the blocked page fallback and grants access, and skips private hosts, sensitive sites, PDFs, and URLs with credentials. When the user summarizes a Bluesky post, Apogee fetches the thread from the public AT Protocol endpoint at `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread`. It carries only the public `at://` URI, with DOM fallback when offline. Apogee reads page text only when the user requests processing or has turned on tab-switch summaries.

## Remote code

**No, I am not using Remote code.**

Rationale: the WASM runtimes ship bundled in the package (Transformers.js WASM ships bundled. Apogee downloads WebLLM WASM kernels and SHA-256-checks them at build time and includes them in `dist/`. Nothing fetches them at runtime).

Runtime downloads include model weight files from Hugging Face, extractor data, and opt-in remote model-catalog JSON from OpenRouter and OpenCode. They are data, not JS or Wasm. The Bluesky public thread API (`public.api.bsky.app`) returns JSON discussion data, not code. No `eval`, no outside `<script>` tags, no remotely-hosted modules.

## Data usage

B2 keeps local generation as the default. Optional authenticated catalogs transmit the user's provider credential and connection metadata. Separately authorized remote generation transmits website content, title/URL (browsing activity), selected/pasted/extracted uploaded text (which may include personal communications), questions, and instructions to the selected provider and its upstream model provider. Store data-use disclosures must cover authentication information, website content, browsing activity, and personal communications for this optional flow; do not reuse a blanket no-data-transmission statement. Revocation stops future transmissions but cannot recall data already sent. There is no telemetry or automatic remote fallback.

Firefox declares no required data collection (`required: ["none"]`) and optional `authenticationInfo`, `websiteContent`, `browsingActivity`, and `personalCommunications`. Catalog-only setup requests authentication permission; generation consent requests the content-related permissions as well. The worker rechecks these permissions before sending content. See [Mozilla's data-consent documentation](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/).

Certify all three disclosures (no selling/transfer, no unrelated use, no creditworthiness use). All true.

## Graphic assets checklist

- Store icon: 128x128 PNG at `apogee-extension/assets/icon.png`. The [extension icon source](../.github/assets/apogee-extension-icon.svg) is exported at 16, 32, 48, 96, and 128 px. The popup logo (`apogee-extension/assets/logo.png`), site mark (`site/assets/orb.png`), and README logo (`.github/assets/apogee-logo.png`) are exported from the same source. Check the 16 px export at actual size on both light and dark toolbars.

- Screenshots: at least 1, 1280x800 or 640x400, PNG without alpha or JPEG

- Small promo tile (optional): 440x280

- Marquee promo tile (optional): 1400x560

### The images

Each listing image lives committed in `.github/assets/`. Each store gets the same file reviewers see here. The artwork follows the design language of the marketing site (`site/`).

The screenshot deck uses Mozilla Headline and Mozilla Text. Purple is `#5855ff`. Grounds are `#f7f7f7` and `#161616`. Cards use lilac tints. Subtle vertical grid lines tie the artwork together.

| File in `.github/assets/`         | Size      | Used for                     |
| --------------------------------- | --------- | ---------------------------- |
| `apogee-deck-1280x800-1..5.png`   | 1280x800  | Chrome Web Store screenshots |
| `apogee-deck-2400x1800-1..5.png`  | 2400x1800 | Firefox Add-ons screenshots  |
| `apogee-small-promo-440x280.png`  | 440x280   | Small promo tile             |
| `apogee-marquee-1400x560.png`     | 1400x560  | Marquee promo tile           |

### The five screenshots

Shown here at 1280x800, the size uploaded to the Chrome Web Store.

**1. Cover.** Headline, one-paragraph pitch, install CTA, and the popup with sample summaries.

![Cover slide](../.github/assets/apogee-deck-1280x800-1.png)

**2. Why Apogee.** Three differences between cloud summarizers and apogee in local mode.

![Why apogee slide](../.github/assets/apogee-deck-1280x800-2.png)

**3. How it works.** WebGPU, WebAssembly, and Ollama. The AI Provider panel shows the options for each browser.

![How it works slide](../.github/assets/apogee-deck-1280x800-3.png)

**4. In the browser.** Three cropped screenshots as a numbered flow: start the summary, read it, then ask follow-up questions.

![In the browser slide](../.github/assets/apogee-deck-1280x800-4.png)

**5. Get started.** Install CTA, shortcut and local-generation stats. The local-only claims in this image apply to local generation.

![Get started slide](../.github/assets/apogee-deck-1280x800-5.png)

The cover and walkthrough reuse the original popup artwork with the updated mark. The Chrome settings panel comes from the packaged extension. The Firefox settings panel is an illustration based on the Firefox package. Before submission, compare both decks with clean installations and review the local-only claims on the cover, closing slide and marquee. Optional remote generation sends content to the selected provider.

### Promo tiles

The 440x280 small tile uses Mozilla Headline for the headline and local-first message, which are readable at full size and at 220x140.

![Apogee. Summarize pages, videos & PDFs. Runs locally by default.](../.github/assets/apogee-small-promo-440x280.png)

Marquee, 1400x560. The wider canvas has room for the popup next to the pitch.

![Marquee promo tile](../.github/assets/apogee-marquee-1400x560.png)

### Firefox Add-ons set

The same five slides at 2400x1800, carrying the Firefox CTA instead of the Chrome CTA. Uploaded to AMO, not to the Chrome Web Store.

![Cover slide, Firefox](../.github/assets/apogee-deck-2400x1800-1.png)

![Why apogee slide, Firefox](../.github/assets/apogee-deck-2400x1800-2.png)

![How it works slide, Firefox](../.github/assets/apogee-deck-2400x1800-3.png)

![In the browser slide, Firefox](../.github/assets/apogee-deck-2400x1800-4.png)

![Get started slide, Firefox](../.github/assets/apogee-deck-2400x1800-5.png)

### Notes on the two sizes

The Chrome and Firefox sets share the same layout and use Mozilla Headline. Each set is rendered at its store export dimensions.

Each set carries only its own store install CTA, so the Chrome screenshots never advertise Firefox or the reverse.

The small tile was checked at a 220x140 preview size.

## Firefox Add-ons listing

The Firefox Add-ons (AMO) listing name is **Apogee – Local AI Page Summarizer**, the same as the manifest `name` and the Chrome Web Store title. Upload the Firefox XPI from `npm run package`. Keep the manifest `name` field and the AMO listing name identical.

Use the shared description above in the same order: what users can summarize, privacy, then supported engines. Keep the Firefox engine default and use the 2400x1800 screenshot set and applicable privacy disclosures above. The Firefox package declares the data-collection permissions listed under Data usage.

## Microsoft Edge Add-ons listing

Edge 116+ uses the Chromium build (`dist/chrome`), with the manifest minimum Chrome version of 116. Follow Microsoft's [publishing and listing guide](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) and [developer policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies).

The Edge listing name is **Apogee – Local AI Page Summarizer**, the same as the manifest `name` and the Chrome Web Store title. Keep the listing name and the manifest name identical.

### Submission steps

1. In Partner Center, create a new extension and upload the Chromium release ZIP from `npm run package`. Resolve any package validation errors.
2. Set availability and markets, then enter the category and other properties. Use the product details above where applicable.
3. Complete Privacy: single purpose, permission justifications, remote code, data usage and the privacy policy URL. Use the disclosures above, including the separately consented remote generation.
4. For each language, use the shared description in the same order: what users can summarize, privacy, then supported engines. Keep the Edge engine default. Upload the logo and any screenshots or promotional tiles, and review the fields. The short description comes from the package manifest; change it there and re-upload the package. Microsoft's guide states no separate short-description character limit; do not assume one.
5. Add optional certification notes, then click Publish to submit the extension for certification. Track the review status in Partner Center. Submission is not publication.

### Asset requirements

Microsoft requires a square logo for each language, at least 128x128, with 300x300 recommended. Screenshots are optional, up to six, at 640x480 or 1280x800. Optional promotional tiles are 440x280 (small) and 1400x560 PNG (large). The per-language description is required and must be 250 to 10,000 characters. See Microsoft's [listing details](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension#step-7-enter-store-listing-details-for-each-language).

### Chrome, Firefox, and Edge asset comparison

| Store   | Existing assets and differences |
| ------- | ------------------------------- |
| Chrome  | Five 1280x800 screenshots with Chrome install CTA; 128x128 store icon and optional 440x280 and 1400x560 promo tiles. |
| Firefox | Five 2400x1800 screenshots with Firefox install CTA. The manifest also declares 16, 32, 48, 96, and 128px icons. |
| Edge    | The 1280x800 screenshot dimensions and both promo tile dimensions match Edge's options; the 128x128 `apogee-extension/assets/icon.png` meets its logo minimum. The Chrome slides carry a Chrome install CTA, so adapt those slides for Edge before using them. The Firefox 2400x1800 slides are not an Edge screenshot size. |

The stores therefore do not have one ready-to-upload shared screenshot set, even where dimensions match. Check the current store guidance and listing content before submission.

## Review milestone and tracking

Initial milestone: **10 published user reviews across the Chrome Web Store and Firefox Add-ons combined.**

Track the two stores separately. The combined count is the sum of the published reviews on both platforms. Record the date whenever the counts are checked.

| Store | Where to check the current count | Where to read written reviews |
| --- | --- | --- |
| Chrome Web Store | Open the Chrome Web Store Developer Dashboard, select Apogee, and open the Rating tab. It provides the total number of reviews and ratings over time. | Open the Reviews section of the store item. |
| Firefox Add-ons | Open the public Apogee listing on addons.mozilla.org and check its Ratings section. The displayed review count links to the reviews. | Open the listing's reviews page. |

### Review count tracking

Update this table whenever the milestone is checked.

| Check date | Chrome Web Store reviews | Firefox Add-ons reviews | Combined total |
| --- | ---: | ---: | ---: |
| YYYY-MM-DD | ? | ? | ? |

The review request in the extension links directly to the Chrome Web Store and Firefox Add-ons review pages. It appears after a summary is successfully saved and can be dismissed. Dismissal is remembered locally.

Do not count unpublished reviews or ratings as published written reviews.

Official references:
- Chrome Web Store: Manage user feedback — https://developer.chrome.com/docs/webstore/support-users
- Firefox Add-ons Developer Hub — https://addons.mozilla.org/en-US/developers/
- Mozilla Support: Review installed extensions — https://support.mozilla.org/en-US/kb/review-installed-extensions
