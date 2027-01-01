<div align="center">

<img alt="Apogee Logo" src=".github/assets/apogee-logo.png" width="112">

# Apogee

A local-by-default AI summarizer in your browser for articles, videos, PDFs, DOCX files, and pasted text. It runs on WebGPU, WebAssembly, or your own local Ollama or llama.cpp server, with separately authorized remote generation available.

<a href="https://chromewebstore.google.com/detail/apogee/pgemlpomhkdcjjjcpnjlebalnfglomog"><img alt="Available in Chrome Web Store" src=".github/assets/chrome-web-store.png" width="206" height="58"></a> &nbsp; <a href="https://addons.mozilla.org/en-US/firefox/addon/apogeeext/"><img alt="Get Add-on for Firefox" src=".github/assets/firefox-add-on.svg" width="152" height="53"></a>

<a href="https://darshi1337.github.io/apogee/">Website</a> | <a href="docs/ARCHITECTURE.md">Architecture</a> | <a href="docs/MODELS.md">Models</a> | <a href="docs/BROWSERS.md">Browsers</a> | <a href="PRIVACY.md">Privacy</a> | <a href="docs/ROADMAP.md">Roadmap</a> | <a href="docs/STORE-LISTING.md">Store listing</a> | <a href="LICENSE">License</a>

[![Release](.github/assets/badge-release.svg)](https://github.com/darshi1337/apogee/releases) [![License: MITNC-1.1](.github/assets/badge-license-mitnc.svg)](LICENSE) [![CI](https://github.com/darshi1337/apogee/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/darshi1337/apogee/actions/workflows/ci.yml) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/darshi1337/apogee/badge)](https://scorecard.dev/viewer/?uri=github.com/darshi1337/apogee)

[![PRs Welcome](.github/assets/badge-prs-welcome.svg)](CONTRIBUTING.md) [![Good first issues](.github/assets/badge-good-first-issues.svg)](https://github.com/darshi1337/apogee/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) [![First-timers-only](.github/assets/badge-first-timers-only.svg)](https://github.com/darshi1337/apogee/issues?q=is%3Aissue+is%3Aopen+label%3Afirst-timers-only) [![Help wanted](.github/assets/badge-help-wanted.svg)](https://github.com/darshi1337/apogee/issues?q=is%3Aissue+is%3Aopen+label%3A%22help+wanted%22) [![Contributors](.github/assets/badge-contributors.svg)](https://github.com/darshi1337/apogee/graphs/contributors)

<sub>An offline-first browser extension that respects privacy, by <a href="https://github.com/darshi1337">darshi1337</a> and <a href="https://github.com/darshi1337/apogee/graphs/contributors">contributors</a></sub>

</div>

> **For AI Assistants and LLMs**: Read [llms.txt](llms.txt) for codebase structure, build scripts, test commands, and developer instructions.

Apogee is an AI browser assistant for articles, videos, emails, and more. In-browser generation uses your GPU with WebGPU (Chrome, Edge, and other Chromium browsers) or your CPU with WebAssembly, which now works everywhere.

WebAssembly is the default on Firefox and an opt-in fallback on Chromium browsers. It helps on machines without WebGPU. Local generation needs no backend, API key, or cloud account. Optional remote generation is described below.

For power users, Apogee also talks straight to a local Ollama instance over `127.0.0.1`. It also talks to a `llama-server` you run yourself.

> Apogee summarizes pages, videos, PDFs, DOCX files, and pasted text locally by default. Local generation needs no account or API key. Explicitly selected OpenRouter or OpenCode generation sends your input to that provider after separate consent.

⭐ If Apogee helps you, [star the repository](https://github.com/darshi1337/apogee). It helps the project reach more contributors.

## Why the name

Apogee is the point of an orbit farthest from Earth. The word also means the highest point of anything. The name keeps the orbit theme of Mozilla Orbit, the discontinued project that inspired this extension. It also states the aim: to fly higher than Orbit by staying local and private.

## Get Started

1. Install Apogee from the [Chrome Web Store](https://chromewebstore.google.com/detail/apogee/pgemlpomhkdcjjjcpnjlebalnfglomog). Or use [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/apogeeext/).

2. Open a page, video, PDF, or DOCX file, or paste text into the Apogee popup.

3. Pick a summary format and select **Summarize**, or select the **Copy text** chip to extract and copy cleaned page text directly without running an AI model.

The first in-browser run downloads the picked model. Cached models run offline after that. For larger models, set up [Ollama](docs/OLLAMA.md) or [llama.cpp](docs/LLAMACPP.md) in Settings.

## Contribute

Install the extension and use it each day. Read [ARCHITECTURE.md](docs/ARCHITECTURE.md) to learn how it works. When something breaks, [open a bug report](https://github.com/darshi1337/apogee/issues/new/choose). A clear report is help enough. Each confirmed bug becomes an issue the next person can pick up. To fix a bug yourself, pick a [`first-timers-only`](https://github.com/darshi1337/apogee/issues?q=is%3Aissue+is%3Aopen+label%3Afirst-timers-only) or [`good first issue`](https://github.com/darshi1337/apogee/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) item and follow [CONTRIBUTING.md](CONTRIBUTING.md).

## Why Apogee

The discontinued Orbit project from Mozilla inspired Apogee. Orbit tried browser-based page summarization, but it used central API servers and stored summaries on servers.

Apogee fixes the design and privacy problems of Orbit by staying local-first:

- **Local by default**: Tokenization, inference, retrieval, and caching happen on your device.

- **Private by design**: Page content, transcripts, files, and summaries stay on your device for local generation. Optional remote generation requires separate consent and an explicit user generation action.

- **No account needed for local generation**: Optional remote-provider setup uses your own provider key. Apogee has no telemetry service or backend.

## At A Glance

The table below compares Apogee with common cloud-based AI extensions and the discontinued Orbit project from Mozilla.

| Feature or Architecture | Apogee | Cloud AI Extensions | Mozilla Orbit Project |
| :-- | :-- | :-- | :-- |
| Local On-Device Inference | Yes (WebGPU, WASM, Ollama, llama.cpp) | No (Needs cloud APIs) | No (Used remote Mistral 7B servers) |
| Zero API Key Requirement | Yes for local generation; optional remote setup uses your key | No (Needs API keys or paid tiers) | Yes |
| Offline Functionality | Yes (Works offline after initial weight cache) | No (Needs active internet connection) | No (Failed without server connection) |
| Zero Data Transmission | Local generation keeps content local; opt-in remote generation sends input to your provider | No (Uploads full webpage text) | No (Caches page summaries remotely) |
| Open Source License | Source-available (MITNC-1.1, not OSI-approved) | Varies | Yes |
| Local Ollama Integration | Yes (Direct loopback HTTP connection) | Rare | No |
| Local llama.cpp Integration | Yes (Direct loopback HTTP connection to `llama-server`) | Rare | No |
| Grounded Passage Highlighting | Yes (Interactive source sentence scroll) | Rare | No |

## What It Can Do

- **Articles and Web Pages**: Clean text extraction uses Readability and site-specific extractors. They cover Wikipedia, GitHub, GitLab, Dev.to, Gmail, Reddit, Hacker News, Bluesky, Mastodon, Lemmy, Discourse, Stack Overflow, Lobsters, and arXiv.

- **Selected Text**: Select at least 20 characters on a supported page. Use **Selection** in the popup or the browser context menu to summarize only that text. Follow-up Ask questions keep the picked text as their source.

- **YouTube and Bilibili Videos**: Interactive timestamped timelines. Click key moments to jump straight to them in the video.

- **Podcast and RSS/Atom Feeds**: Summarize podcast episodes and feed items from RSS or Atom feeds. Apogee prefers a published transcript when the feed provides one and falls back to the show notes.

- **Video Slides and Social Videos**: See keyframe slides paired with transcript windows on supported video pages. Timestamps seek the player. Apogee handles tweet videos, broadcasts, and Loom shares separately.

- **Social Threads**: Apogee parses Bluesky, Reddit, Hacker News, Mastodon, Lemmy, Discourse, and other discussion sites into structured Markdown. It keeps author, score, and reply order.

- **Local documents and text**: Pick or drag files into the popup, or paste text directly. Supported types include PDF, DOCX, ODT, RTF, TXT, Markdown, MDX, LaTeX, JSON, HTML, CSV, TSV, and audio or video files. Apogee transcribes audio and video files on your device by default, with speaker labels. Optional cloud transcription supports OpenAI and Groq for uploaded media and requires explicit provider-specific consent before each upload.

- **Ask Q&A with Smart Retrieval**: Apogee matches passages locally. You can ask about long documents without losing context.

- **Grounding and Sentence Highlighting**: Click any summary bullet to scroll the page straight to the source passage on Chromium browsers.

- **Persistent Chrome Side Panel**: Keep the summary or Ask view open next to the page while you browse.

- **Export**: Save a summary, or any set of past summaries, as Markdown, plain text, HTML, CSV, or JSON, or print it to PDF. For a video or podcast, you can export the full transcript while the popup or side panel still holds it, with or without timestamps and speakers.

- **System, light, and dark themes**: Follow your operating system by default, or choose a theme in Settings.

- **Custom Standing Instructions**: Set your own prompt guidance such as simple explanations or technical summaries.

- **Per-Page Focus Keywords**: Enter an optional topic or keyword (up to 200 characters) in the **Focus on... (optional)** field. Find the field below the response format selector in the home view. Use it before you summarize articles, PDFs, DOCX files, or pasted text. It steers emphasis toward specific themes without inventing facts. The input stays hidden on video, discussion (Hacker News, Reddit, Stack Overflow), and multi-tab pages.

- **Multi-Language Translation**: Summarize pages into 37 output languages, including English, or keep the page's own language. Use the default Helsinki-NLP Opus-MT engine or direct LLM translation.

- **Extract-only "Copy text"**: Click the **Copy text** chip in the popup to extract and copy cleaned page text (including PDFs) straight to your clipboard with no AI inference or model download.

## Screenshots

<table>
<thead>
<tr>
<th align="center" width="50%">Extension Popup</th>
<th align="center" width="50%">Persistent Side Panel</th>
</tr>
</thead>
<tbody>
<tr>
<td align="center" valign="top">
<img alt="Apogee extension popup home view" src=".github/assets/popup-light.png" width="342">
</td>
<td align="center" valign="top">
<img alt="Apogee persistent side panel home view" src=".github/assets/side-panel-light.png" width="520">
</td>
</tr>
</tbody>
</table>

## Privacy

- **Local by default**: Local generation handles page contents, transcripts, PDFs, and summaries on your device. Remote generation sends page, selected, pasted, or extracted file text, title and URL when present, your question, and custom instructions to the provider you explicitly select.

- **Per-site access**: Apogee does not install with an all-sites grant. It reads the active tab through `activeTab` when you start a summary. The persistent side panel asks for one-site access only when it needs a page outside that temporary grant; a selected-tab summary asks once for the optional all-sites grant because the highlighted tabs cannot be scoped before the click gesture ends. Turning on the default-off **Summarize on tab switch** setting asks for the same grant. Model weights and optional remote providers use the fixed origins listed in [PRIVACY.md](PRIVACY.md).

- **Optional remote generation (B2)**: Catalog refresh and generation have separate consent controls in Settings. Catalogs use `https://openrouter.ai/api/v1/models` and `https://opencode.ai/inference/v1/models`; chat uses `https://openrouter.ai/api/v1/chat/completions` and `https://opencode.ai/inference/openai/v1/chat/completions`. Credentials go only to the matching fixed origin. OpenRouter requires fresh, explicitly zero advertised prices and disables provider fallback (`allow_fallbacks: false`). OpenCode Console / Go uses paid credits/Go models; the client excludes free models from this preset. Background/context-menu and selected-tab summaries require an additional default-off provider consent and an explicit user start. Sending generated summary text for follow-up questions requires a separate default-off suggestions consent. Automatic suggestions follow only a newly requested summary; restoring a summary never starts remote generation. Remote providers never enter automatic selection or fallback. Long inputs and language handling may make multiple requests. Revocation stops future transmissions but cannot recall data already sent; provider and upstream model policies apply. See [PRIVACY.md](PRIVACY.md).

- **Local Loopback**: Ollama and llama.cpp connections run strictly over local loopback (`http://127.0.0.1`). Apogee refuses any other host.

- **Anonymized SponsorBlock**: YouTube sponsor lookups send only a k-anonymity hash prefix. Turn them off under Settings, then Privacy to disable that lookup. Remote catalog refreshes, when explicitly requested, still use the network.

- **Sensitive Site Exclusions**: Apogee excludes sensitive sites from disk caching. Covered hosts: Gmail, Outlook, Proton Mail, Yahoo Mail, Google Messages, WhatsApp Web, Telegram Web, Slack, Discord, Microsoft Teams. Custom domain lists join them.

Read the full security model in [Privacy and Security Architecture](PRIVACY.md).

## Documentation Directory

### For Users

- **[Browser Support](docs/BROWSERS.md)**: Browser compatibility table, WebGPU versus WebAssembly execution, and Ollama support.

- **[Model Reference](docs/MODELS.md)**: Full model table, download sizes, context windows, and benchmarks.

- **[Local llama.cpp Guide](docs/LLAMACPP.md)**: Setup steps for linking Apogee to your own `llama-server` instance.

- **[Local Ollama Guide](docs/OLLAMA.md)**: Setup steps for local models on macOS, Windows, and Linux.

- **[Translation Reference](docs/TRANSLATION.md)**: Overview of 37 output languages (including English), "Same as article", and Opus-MT model tiers.

- **[Privacy Architecture](PRIVACY.md)**: Full details on network limits, storage, and permissions.

- **[Error Messages Guide](docs/ERROR.md)**: Full list of user-facing messages, causes, fixes, and diagnostics.

- **[Troubleshooting](docs/TROUBLESHOOTING.md)**: Fix the common failures by symptom: no WebGPU, stalled model download, Ollama unreachable, slow Firefox, unreadable page.

### For Developers & Contributors

Extractor contributions need no browser, GPU, or model download. The fixture harness runs site extractors against saved HTML in Node.js 24 or newer:

```bash
cd apogee-extension
npm install
npm test
```

See the [extractor test harness and worked examples](apogee-extension/tests/extractors/README.md) to add a fixture. It shows how to test a site-specific extractor. The [contributing guide](CONTRIBUTING.md) lists available issues and the checks to run before a PR.

- **[Architecture Reference](docs/ARCHITECTURE.md)**: Details on the 4 contexts, how it works, execution flows, and trust limits.

- **[Developer Setup](docs/DEVELOPMENT.md)**: Steps to build, run watch mode, run test suites, and format code.

- **[Contributing Guide](CONTRIBUTING.md)**: Rules for opening pull requests, sending code changes, and claiming issues.

- **[Project Roadmap](docs/ROADMAP.md)**: Feature roadmap, planned milestones, and completed releases.

- **[Changelog](CHANGELOG.md)**: Full release history and version changes.

- **[Release Process](docs/RELEASE.md)**: How release candidates are tested, how a version is tagged and published, and how to roll back.

- **[Security Policy](SECURITY.md)**: Security policy, how to disclose flaws, and reporting steps.

- **[Code of Conduct](CODE_OF_CONDUCT.md)**: Community standards and guidelines.

## Contributors

Thanks to all contributors:

<!-- contributors:start -->
<!-- cspell:disable --><!-- contributor usernames are not dictionary words -->
<p>
  <a href="https://github.com/darshi1337"><img src="https://github.com/darshi1337.png?size=100" width="50" alt="darshi1337" /></a> <a href="https://github.com/prashantpiyush1111"><img src="https://github.com/prashantpiyush1111.png?size=100" width="50" alt="prashantpiyush1111" /></a> <a href="https://github.com/mohdUwaish59"><img src="https://github.com/mohdUwaish59.png?size=100" width="50" alt="mohdUwaish59" /></a> <a href="https://github.com/YoddhaX"><img src="https://github.com/YoddhaX.png?size=100" width="50" alt="YoddhaX" /></a> <a href="https://github.com/vaishaldsouza"><img src="https://github.com/vaishaldsouza.png?size=100" width="50" alt="vaishaldsouza" /></a> <a href="https://github.com/dbdefault"><img src="https://github.com/dbdefault.png?size=100" width="50" alt="dbdefault" /></a> <a href="https://github.com/ilovegarick"><img src="https://github.com/ilovegarick.png?size=100" width="50" alt="ilovegarick" /></a> <a href="https://github.com/PrathamShenoy14"><img src="https://github.com/PrathamShenoy14.png?size=100" width="50" alt="PrathamShenoy14" /></a> <a href="https://github.com/vaishaldsza"><img src="https://github.com/vaishaldsza.png?size=100" width="50" alt="vaishaldsza" /></a> <a href="https://github.com/Daniele-Cangi"><img src="https://github.com/Daniele-Cangi.png?size=100" width="50" alt="Daniele-Cangi" /></a> <a href="https://github.com/dread980"><img src="https://github.com/dread980.png?size=100" width="50" alt="dread980" /></a> <a href="https://github.com/naba-runn"><img src="https://github.com/naba-runn.png?size=100" width="50" alt="naba-runn" /></a> <a href="https://github.com/jerittajancy08-eng"><img src="https://github.com/jerittajancy08-eng.png?size=100" width="50" alt="jerittajancy08-eng" /></a> <a href="https://github.com/Rutvik552k"><img src="https://github.com/Rutvik552k.png?size=100" width="50" alt="Rutvik552k" /></a> <a href="https://github.com/rodriveiga01"><img src="https://github.com/rodriveiga01.png?size=100" width="50" alt="rodriveiga01" /></a> <a href="https://github.com/surkhayka"><img src="https://github.com/surkhayka.png?size=100" width="50" alt="surkhayka" /></a> <a href="https://github.com/bcu001"><img src="https://github.com/bcu001.png?size=100" width="50" alt="bcu001" /></a> <a href="https://github.com/veereshovelab"><img src="https://github.com/veereshovelab.png?size=100" width="50" alt="veereshovelab" /></a> <a href="https://github.com/Riyanshverma"><img src="https://github.com/Riyanshverma.png?size=100" width="50" alt="Riyanshverma" /></a> <a href="https://github.com/pixxyy695"><img src="https://github.com/pixxyy695.png?size=100" width="50" alt="pixxyy695" /></a> <a href="https://github.com/shaguftahhh"><img src="https://github.com/shaguftahhh.png?size=100" width="50" alt="shaguftahhh" /></a> <a href="https://github.com/hampp108"><img src="https://github.com/hampp108.png?size=100" width="50" alt="hampp108" /></a> <a href="https://github.com/RohitSutar1823"><img src="https://github.com/RohitSutar1823.png?size=100" width="50" alt="RohitSutar1823" /></a> <a href="https://github.com/raunaksahahere"><img src="https://github.com/raunaksahahere.png?size=100" width="50" alt="raunaksahahere" /></a> <a href="https://github.com/priyanshub18"><img src="https://github.com/priyanshub18.png?size=100" width="50" alt="priyanshub18" /></a> <a href="https://github.com/darshi"><img src="https://github.com/darshi.png?size=100" width="50" alt="darshi" /></a> <a href="https://github.com/PandaHUN777"><img src="https://github.com/PandaHUN777.png?size=100" width="50" alt="PandaHUN777" /></a> <a href="https://github.com/MayurK-cmd"><img src="https://github.com/MayurK-cmd.png?size=100" width="50" alt="MayurK-cmd" /></a> <a href="https://github.com/lovishmenaria14-gif"><img src="https://github.com/lovishmenaria14-gif.png?size=100" width="50" alt="lovishmenaria14-gif" /></a> <a href="https://github.com/gaurrov"><img src="https://github.com/gaurrov.png?size=100" width="50" alt="gaurrov" /></a> <a href="https://github.com/Rik24"><img src="https://github.com/Rik24.png?size=100" width="50" alt="Rik24" /></a> <a href="https://github.com/avijit-thawani"><img src="https://github.com/avijit-thawani.png?size=100" width="50" alt="avijit-thawani" /></a> <a href="https://github.com/Vaishnavi-Suryvanshi"><img src="https://github.com/Vaishnavi-Suryvanshi.png?size=100" width="50" alt="Vaishnavi-Suryvanshi" /></a> <a href="https://github.com/tejas5038"><img src="https://github.com/tejas5038.png?size=100" width="50" alt="tejas5038" /></a> <a href="https://github.com/tamil123tami"><img src="https://github.com/tamil123tami.png?size=100" width="50" alt="tamil123tami" /></a> <a href="https://github.com/Shriraj888"><img src="https://github.com/Shriraj888.png?size=100" width="50" alt="Shriraj888" /></a> <a href="https://github.com/Gambit-Checkmate"><img src="https://github.com/Gambit-Checkmate.png?size=100" width="50" alt="Gambit-Checkmate" /></a> <a href="https://github.com/SaiPraneeth63"><img src="https://github.com/SaiPraneeth63.png?size=100" width="50" alt="SaiPraneeth63" /></a> <a href="https://github.com/Sagar07Kr"><img src="https://github.com/Sagar07Kr.png?size=100" width="50" alt="Sagar07Kr" /></a> <a href="https://github.com/Codexhack286"><img src="https://github.com/Codexhack286.png?size=100" width="50" alt="Codexhack286" /></a> <a href="https://github.com/rohitmore07"><img src="https://github.com/rohitmore07.png?size=100" width="50" alt="rohitmore07" /></a> <a href="https://github.com/pranav2004-ops"><img src="https://github.com/pranav2004-ops.png?size=100" width="50" alt="pranav2004-ops" /></a> <a href="https://github.com/vansh2604-star"><img src="https://github.com/vansh2604-star.png?size=100" width="50" alt="vansh2604-star" /></a> <a href="https://github.com/Varshabala009"><img src="https://github.com/Varshabala009.png?size=100" width="50" alt="Varshabala009" /></a> <a href="https://github.com/victorhobdev"><img src="https://github.com/victorhobdev.png?size=100" width="50" alt="victorhobdev" /></a> <a href="https://github.com/Yuvemil"><img src="https://github.com/Yuvemil.png?size=100" width="50" alt="Yuvemil" /></a> <a href="https://github.com/baoxiaohanly-cmd"><img src="https://github.com/baoxiaohanly-cmd.png?size=100" width="50" alt="baoxiaohanly-cmd" /></a> <a href="https://github.com/BalderSKY"><img src="https://github.com/BalderSKY.png?size=100" width="50" alt="BalderSKY" /></a> <a href="https://github.com/githarshil"><img src="https://github.com/githarshil.png?size=100" width="50" alt="githarshil" /></a> <a href="https://github.com/lb1192176991-lab"><img src="https://github.com/lb1192176991-lab.png?size=100" width="50" alt="lb1192176991-lab" /></a> <a href="https://github.com/zenithamza"><img src="https://github.com/zenithamza.png?size=100" width="50" alt="zenithamza" /></a> <a href="https://github.com/adity982"><img src="https://github.com/adity982.png?size=100" width="50" alt="adity982" /></a> <a href="https://github.com/Aarav-cyber"><img src="https://github.com/Aarav-cyber.png?size=100" width="50" alt="Aarav-cyber" /></a> <a href="https://github.com/amoussa1229"><img src="https://github.com/amoussa1229.png?size=100" width="50" alt="amoussa1229" /></a> <a href="https://github.com/akshj17"><img src="https://github.com/akshj17.png?size=100" width="50" alt="akshj17" /></a> <a href="https://github.com/no-future"><img src="https://github.com/no-future.png?size=100" width="50" alt="no-future" /></a> <a href="https://github.com/amandeavor"><img src="https://github.com/amandeavor.png?size=100" width="50" alt="amandeavor" /></a> <a href="https://github.com/arnavgoel17"><img src="https://github.com/arnavgoel17.png?size=100" width="50" alt="arnavgoel17" /></a> <a href="https://github.com/ayushi-wq"><img src="https://github.com/ayushi-wq.png?size=100" width="50" alt="ayushi-wq" /></a> <a href="https://github.com/bishaldas5112007-lang"><img src="https://github.com/bishaldas5112007-lang.png?size=100" width="50" alt="bishaldas5112007-lang" /></a> <a href="https://github.com/chintamahathi"><img src="https://github.com/chintamahathi.png?size=100" width="50" alt="chintamahathi" /></a> <a href="https://github.com/Chran19"><img src="https://github.com/Chran19.png?size=100" width="50" alt="Chran19" /></a> <a href="https://github.com/DYNOSuprovo"><img src="https://github.com/DYNOSuprovo.png?size=100" width="50" alt="DYNOSuprovo" /></a> <a href="https://github.com/flaviomartil"><img src="https://github.com/flaviomartil.png?size=100" width="50" alt="flaviomartil" /></a> <a href="https://github.com/GhostCoder6969"><img src="https://github.com/GhostCoder6969.png?size=100" width="50" alt="GhostCoder6969" /></a> <a href="https://github.com/GuptaShubham-11"><img src="https://github.com/GuptaShubham-11.png?size=100" width="50" alt="GuptaShubham-11" /></a> <a href="https://github.com/JSP7A"><img src="https://github.com/JSP7A.png?size=100" width="50" alt="JSP7A" /></a> <a href="https://github.com/itsjobangrewal"><img src="https://github.com/itsjobangrewal.png?size=100" width="50" alt="itsjobangrewal" /></a> <a href="https://github.com/Munishwar001"><img src="https://github.com/Munishwar001.png?size=100" width="50" alt="Munishwar001" /></a> <a href="https://github.com/NikStor03"><img src="https://github.com/NikStor03.png?size=100" width="50" alt="NikStor03" /></a>
</p>
<!-- cspell:enable -->
<!-- contributors:end -->

## License

[MITNC-1.1](LICENSE)

The MIT + NO CLAUDE License (MITNC-1.1) gives MIT-style permissions to everyone except Anthropic, PBC and its affiliates. It is source-available, not OSI open source. Bundled third-party components keep their own licenses.
