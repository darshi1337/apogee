# Apogee Architecture

Apogee is an offline-first browser extension. Local generation uses in-browser AI engines or a loopback Ollama/llama.cpp server. Explicitly selected remote generation sends input to the selected provider after separate consent.

## Remote-provider generation boundary (B2)

Catalog and generation have separate consent controls. Catalog requests target `https://openrouter.ai/api/v1/models` and `https://opencode.ai/inference/v1/models`. Foreground Summary and Ask requests target `https://openrouter.ai/api/v1/chat/completions` and `https://opencode.ai/inference/openai/v1/chat/completions`. Only the worker credential helper reads saved keys; public settings and diagnostics are redacted. Credentials go only to their matching fixed provider origin. Firefox requires optional `authenticationInfo`, `websiteContent`, `browsingActivity`, and `personalCommunications` data permissions, requested from the generation consent gesture.

The worker pins nonsecret execution settings and validates consent, permission, selected model, and revision before sending each request. Requests can contain page/selected/pasted/extracted uploaded text, title and URL, questions, instructions, and intermediate generated text. Map/reduce and language handling may require multiple requests. Revocation aborts requests and blocks future transmissions, but cannot recall data already sent; provider and upstream model policies apply. OpenRouter requires fresh free-only catalog eligibility and sets `allow_fallbacks: false`. OpenRouter chat requests also set `reasoning.exclude: true`: models can reason internally, but hidden reasoning is omitted from the returned stream so it does not consume the 4 MiB response budget before an answer. Response and event-size limits remain enforced. OpenCode Console / Go uses paid credits/Go models; this client preset excludes free models. Both fixed origins are in the source and Firefox CSP and covered by existing all-sites host access. Background/context-menu and selected-tab summaries require an additional default-off provider consent and an explicit user start. Sending generated summary text for follow-up questions requires a separate default-off suggestions consent. Automatic suggestions follow only a newly requested summary; restoring a summary never starts remote generation. Remote providers never enter automatic selection or fallback.

The Activity & Privacy Audit badge describes enabled network features, not a measured traffic log. Catalog consent plus a saved key reads **Local inference + remote model catalog**; separate generation consent adds **Opt-in remote generation + remote model catalog**. SponsorBlock is appended when enabled. The audit uses redacted `getRemoteSettings()` capability state and reports catalog and generation separately.

## Overview

Apogee uses four cooperating execution contexts. They talk to each other with standard WebExtension messaging.

- **Popup / Side Panel UI**: The same interface runs in the short-lived toolbar popup or, on Chromium, a persistent side panel. Use it to start summaries, pick output formats, ask follow-up questions, and search past summaries. The shared runner in `ui/jobs.js` drives every streaming summarize and Ask job.

- **Service Worker**: The central router. It coordinates tasks, buffers streaming tokens, manages background alarms, and saves results to local storage. Stream lifecycle, finalize, suggest-questions, loopback providers, and authorized remote generation live in `background/streams.js`, `finalize.js`, `suggestQuestions.js`, `loopbackProviders.js`, and `remoteGeneration.js`.

- **Inference Host**: The place where AI models run. On Chromium browsers, this is a dedicated offscreen document with WebGPU and WebAssembly support. On Firefox, models run inside the background page.

- **Content Extractors**: The extension injects focused scripts into active tabs. They clean page content, parse transcripts, handle structured data, or read PDF documents. Popup-side extractors also parse dropped PDF and document files without a tab.

## How It Works

Apogee runs compact language models straight in your browser. On Chrome, Edge, and other Chromium browsers it defaults to WebLLM. WebLLM runs models on your GPU through WebGPU.

On Firefox, which has no WebGPU offscreen support, it defaults to Transformers.js instead. Transformers.js runs smaller ONNX models on your CPU through WebAssembly. It works well on a modern CPU.

Settings on Chrome and Edge also offers Transformers.js as an opt-in choice. It suits machines without WebGPU or users wanting a lighter option.

The first use of an in-browser engine downloads the model weights (about 270 MB to 2.2 GB based on the model). It caches them locally. After that, local runs work offline. Remote generation requires a network connection.

After a run finishes, the in-browser engine stays loaded for 60 seconds so a quick follow-up skips the reload. If no new run starts in that window, Apogee unloads the engine and releases its GPU or WebAssembly memory. The cached Opus-MT translator uses the same 60-second idle teardown.

Prefer larger models, or already run `llama.cpp` yourself? Switch to Local llama.cpp mode and the extension talks to your own `llama-server` over 127.0.0.1. It reads the context window the server reports instead of guessing one from the model name. See the [Local llama.cpp Guide](LLAMACPP.md).

Prefer larger models? Switch to Local Ollama mode. The extension talks straight to your own Ollama instance over 127.0.0.1. It needs no extra backend to install or run.

Ask goes further than the summary itself. It never cuts long pages down to the first few thousand characters. Apogee embeds the page locally (a small on-device model, same trust level as the LLM weights above). It answers using only the passages most relevant to your question.

So questions about details buried deep in a long article, PDF, or video transcript still work. They work beyond what fits in the opening slice.

Pasted text and local files use the same summarization path as a page, but they need no tab URL. Bundled `pdf.js` pulls out PDF text. The popup pulls DOCX and ODT text offline from the document ZIP/XML structure, and reads RTF, LaTeX, MDX, CSV, and TSV with its own parsers. Local inputs get a content-derived cache identity instead of a made-up web origin.

Highlight-in-page checks the summary against the source. Click any bullet (or line, in Sentences/Paragraphs mode). Apogee finds the passage of the original page it most likely came from. It uses the same on-device retrieval Ask uses.

Then it scrolls to the passage and highlights it in the live page. It helps you spot-check a claim without re-reading the whole article. Chromium-only for now because the Firefox build disables the highlight overlay.

Videos (YouTube and Bilibili) get their own path. Apogee pulls the timestamped transcript of the video. It makes a short written gist plus a "Key moments" timeline. The timeline sizes to the video length.

Each entry is a clickable link that jumps the video to that moment. When a video description defines real chapters, the summary follows those chapters instead. Apogee strips sponsor reads and self-promotion from YouTube transcripts first (see the SponsorBlock lookup in [PRIVACY.md](../PRIVACY.md)).

Social threads get dedicated extractors, so long discussions survive Readability. Reddit, Hacker News, Lobsters, Bluesky, and Mastodon parse titles, authors, scores, and reply trees into Markdown. Lemmy, Discourse, Stack Overflow, GitHub, GitLab, and Dev.to do the same. The thread extractors share one helper module (`thread.js`), and the video extractors share another (`video.js`).

Bluesky (`bsky.app`) starts with the public AT Protocol endpoint (no auth, fully nested thread). The endpoint address is `https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread`. It falls back to DOM parsing when offline. The fallback caps at 80 posts and depth 8.

Wikipedia gets a dedicated extractor, because its articles are long in a specific way. On the World War II article the generic path pulled 169,014 characters. Of those, 76,568 (45%) were See also, Notes, References, Further reading and External links. So nearly half the model passes went to citation lists.

The extractor cuts all text from the first appendix heading. It drops navboxes, infoboxes and the 506 inline citation markers. It re-emits the real section headings. Long articles split on their own limits instead of at blind character offsets.

Same article, 85,659 characters in 17 chunks instead of 30. No network call happens. The page is already open in your tab.

Custom instructions (Settings) let you add your own standing guidance. Examples: "Explain like I'm five", "Focus on the technical details", or "Answer in a formal tone". Apogee applies them on top of its built-in prompt for each summary and answer. They sit under the grounding rules (a page cannot use them to make the model invent things).

A 2000-character cap applies. Leave the box blank to use the defaults unchanged.

Custom extractors (Settings) let you load site-specific extraction rules with no main-code changes. To comply with Manifest V3 CSP (`script-src 'self'`) and prevent code injection, rules are strictly declarative JSON (`hosts`, `contentSelector`, optional `pathPrefix`, `titleSelector`, `authorSelector`, `dateSelector`, `excludeSelectors`, `type`, `enabled`) validated on save and executed by a built-in DOM interpreter (`content/extractors/custom.js`) with no `eval`, `new Function`, or network access. Rules are capped at 25 entries and 32 KB total.

## System Components and Trust Boundaries

The diagram below shows how parts interact on your local device and marks the only outside links Apogee ever makes.

```mermaid
flowchart TD
    subgraph device["Your Device"]
        subgraph page["Active Tab"]
            EX["Extractors injected on demand<br/>Readability, YouTube, Bilibili, Wikipedia,<br/>Gmail, Reddit, HN, GitHub, GitLab, Lobsters, arXiv,<br/>Mastodon, Stack Overflow, Lemmy, Discourse, Bluesky, Dev.to"]
            HL["Highlight overlay<br/>scrolls to source text"]
        end

        subgraph ui["Popup / Chromium Side Panel"]
            POPUP["app.js<br/>Summarize, Ask, Uploads, Settings"]
        end

        subgraph bg["Service Worker"]
            ROUTER["Message router<br/>streams, finalize,<br/>suggest, loopback, remote"]
        end

        subgraph host["Inference Host"]
            WEBLLM["WebLLM WebGPU engine<br/>Chromium default"]
            TJS["Transformers.js WASM engine<br/>Firefox default"]
            EMB["all-MiniLM-L6-v2 embeddings<br/>Ask retrieval and grounding"]
        end

        STORE[("chrome.storage.local<br/>cached summaries, view state, settings")]
        OLLAMA["Ollama on 127.0.0.1:11434<br/>optional local server"]
        LLAMACPP["llama-server on 127.0.0.1:8080<br/>optional local server"]
    end

    HF["Hugging Face<br/>model weights on first run"]
    APIS["SponsorBlock, Bilibili API, Bluesky API<br/>optional segment, subtitle, and thread lookups"]
    REMOTE["OpenRouter / OpenCode<br/>separate catalog and generation consent"]

    POPUP <==>|"inject extractors and read page"| EX
    POPUP -->|"highlight source passage"| HL
    POPUP <==>|"send jobs and receive tokens"| ROUTER
    ROUTER <==>|"send prompts and receive streams"| host
    ROUTER <==>|"HTTP stream"| OLLAMA
    ROUTER <==>|"SSE stream"| LLAMACPP
    POPUP <-->|"read cache"| STORE
    ROUTER <-->|"save results"| STORE

    host -.->|"download once and cache locally"| HF
    ROUTER -.->|"video pages only"| APIS
    ROUTER <-->|"explicitly authorized remote generation"| REMOTE

    classDef local fill:#e6f4ea,stroke:#1e7e34,color:#12351f
    classDef remote fill:#fff4e0,stroke:#c2680a,color:#4a2905
    class EX,HL,POPUP,ROUTER,STORE,WEBLLM,TJS,EMB,OLLAMA,LLAMACPP local
    class HF,APIS,REMOTE remote
    style device fill:#f7fdf9,stroke:#1e7e34,stroke-width:2px,stroke-dasharray:6 4,color:#12351f
```

## Summarization Sequence

When you ask for a summary, content moves through extraction, chunking, hierarchical map-reduce summarization, and token streaming. Short inputs run a single prompt. Long inputs past the model `getMaxChunks` budget (4 for Transformers.js, 12 for Ollama) map per chunk. The pipeline tree-folds them in groups of `fanIn` until fewer than `maxChunks` intermediates remain. Then a final reduce streams the result.

Each chunk gets coverage. Overflow no longer drops text through stratified sampling. OOM mid-reduce falls back to the joined partials, so you still get coverage.

```mermaid
sequenceDiagram
    autonumber
    actor You
    participant P as Popup UI
    participant Page as Active Tab
    participant SW as Service Worker
    participant Engine as AI Engine
    participant DB as Extension Storage

    Note over P,DB: Popup checks local cache first using page URL hash
    You->>P: Click Summarize
    alt Browser page
        P->>Page: Inject extractors and read clean content
        Page-->>P: Return clean text or timestamped transcript
    else Local file or pasted text
        P->>P: Read and parse local input
    end
    P->>DB: Cache extracted content for fast reopening
    P->>SW: Start summarization job
    SW->>Engine: Clean text, chunk content, and run hierarchical map-reduce
    loop Streaming Response
        Engine-->>SW: Stream generated token
        SW-->>P: Forward buffered token stream
        P-->>You: Display summary token by token
    end
    Engine-->>SW: Finalize generation
    SW->>DB: Persist summary and generate suggested follow-up questions
```

### Stream retention

Streams buffer tokens, so a reopened popup replays the text instead of restarting the job. Each stream has a 2-minute inactivity deadline that moves forward as tokens arrive. The pending timer or alarm checks the deadline when it fires and reschedules only while the deadline is still in the future. Worker cleanup can run slightly after the deadline because browser alarms have a minimum delay. A popup that arrives after reclaim shows the expired-stream message and asks you to summarize again.

## Retrieval and Question Answering Flow

The Ask feature lets you query long documents, PDFs, and video transcripts without losing context through heavy truncation.

1. **Chunking**: The pipeline splits the pulled text into overlapping semantic passages.

2. **On-Device Embedding**: The `all-MiniLM-L6-v2` model inside the local inference host embeds each passage.

3. **Similarity Search**: Cosine similarity matches your question against all passage vectors to find the most relevant parts.

4. **Grounded Prompting**: Only the most relevant passages go to the language model, keeping answers correct and tied to the source text.

## Sentence Grounding and Highlighting Flow

When you click a summary bullet in Chromium browsers, Apogee highlights the exact sentence in the live page.

1. **Vector Lookup**: The host embeds the picked bullet text and compares it against the indexed passages of the original article.
2. **Passage Matching**: The pipeline finds the closest passage and sentence offsets.
3. **DOM Scroll and Highlight**: The extension scrolls the page to the match and highlights the source passage with an interactive overlay.

## Browser Environment Differences

- **Chromium Browsers**: Use Manifest V3 offscreen documents (`chrome.offscreen`) to host WebLLM with full WebGPU hardware acceleration.

- **Firefox**: Firefox extension APIs do not support offscreen documents now. Transformers.js runs straight in the Firefox background page with WebAssembly.

- **Local llama.cpp**: It talks over local loopback (`http://127.0.0.1:8080`) from the background service worker. It uses the `llama-server` OpenAI-compatible `/v1/chat/completions` endpoint with SSE framing. Works on each build, since it needs neither WebGPU nor an offscreen document.

- **Local Ollama**: Talks straight over local loopback (`http://127.0.0.1:11434`) with HTTP streaming from the background service worker.

- **Automation & Testing**: For E2E browser automation setup with Playwright or Puppeteer and Apogee loaded, see [DEVELOPMENT.md#browser-automation--e2e-testing](DEVELOPMENT.md#browser-automation--e2e-testing).

## Security Architecture and Isolation Boundaries

- **Zero-Trust Message Validation**: All internal WebExtension message routing checks sender id, rejects tab-originated messages and ports, and enforces per-action rules. Malicious web pages and untrusted scripts cannot call extension actions.

- **Loopback Origin Handling**: The extension strips the `Origin` header from its own loopback requests (`localhost`/`127.0.0.1`, Ollama and llama.cpp). Local servers accept them with no extra setup. A runtime session-scoped `declarativeNetRequest` rule restricts this to Apogee's own initiator domain and non-tab requests (`TAB_ID_NONE`), with no broad static fallback. Website pages and workers keep their `Origin` headers.

- **SponsorBlock Gating**: The SponsorBlock segment lookup runs only when `useSponsorBlock` is on and the browser grants the optional host permission. Selecting "Disable SponsorBlock requests" stops this lookup; remote-provider consent is controlled separately. A local phrase heuristic strips sponsor reads instead.

- **Global Scope Isolation**: Content scripts run cleanly inside isolated JavaScript worlds. They leak no refs onto DOM global scope objects (`window.__apogeeHighlight` and `window.extractPageContent` removed).

- **Extractor Input Sanitization & Payload Validation**: Site-specific extractors (for example, Gmail) clean header text and control characters to block prompt injection. They fence or sanitize titles, URLs, questions, custom instructions, translated text, and YouTube chapter titles before model input. Page-influenced text cannot break out of its own section. YouTube and Bilibili extractors cross-check target URL params (`videoId`, `bvid`, `aid`) against embedded script tag structures (`ytInitialPlayerResponse`, `__INITIAL_STATE__`).

- **PDF Payload Bounds**: The pipeline checks binary PDF payloads handled as base64 in `extract-pdf` for correct string typing. It caps them at 50 MB to stop memory exhaustion attacks.

- **Local File Parsing**: Extension code parses PDF and document files picked or dropped into the popup. It checks DOCX and ODT ZIP entries for valid structure. It rejects encrypted archives.

  Original document bytes stay local. Extracted text can reach a remote provider after generation consent and an explicit user action. Picked files cap at 50 MB. Pasted, selected, and plain-text input caps at 100,000 characters, with a truncation note.

- **Memory Limits & Out-Of-Memory (OOM) Resilience**: In-browser models catch WebGPU buffer allocation failures and WASM memory limits on their own. They call `resetEngineState` and fall back to bounded `chunkTextOverview` sampling. Runs stay stable under tight memory.

  Long-input map-reduce is also OOM-aware. An `oom_fallback` progress event fires. The tree-reduce stops cleanly. It keeps already-made partials and falls back to joined intermediates. So the final reduce still streams coverage of each chunk.
