// Regenerates site/changelog.html from CHANGELOG.md.
// The Pages deploy workflow runs this so the published changelog never lags
// the canonical Markdown file.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = readFileSync(`${root}/CHANGELOG.md`, "utf8").replace(
  /\r\n/g,
  "\n",
);
const lines = source.split("\n");

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inline(value) {
  let html = escapeHtml(value);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, url) => {
    return `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return html;
}

function parseReleaseHeading(heading) {
  let match = heading.match(
    /^\[([^\]]+)\]\(([^)]+)\)\s*\((\d{4}-\d{2}-\d{2})\)$/,
  );
  if (match) {
    return { title: match[1], compare: match[2], date: match[3] };
  }

  match = heading.match(/^\[([^\]]+)\]\s*-\s*(\d{4}-\d{2}-\d{2})$/);
  if (match) {
    return { title: match[1], compare: null, date: match[2] };
  }

  match = heading.match(/^\[([^\]]+)\]$/);
  if (match) {
    return { title: match[1], compare: null, date: null };
  }

  throw new Error(`Unparsed release heading: ${heading}`);
}

function slugFor(title) {
  if (title.toLowerCase() === "unreleased") {
    return "unreleased";
  }
  return `v${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}`;
}

const releases = [];
const intro = [];
let currentRelease = null;
let currentSection = null;
let seenFirstRelease = false;

for (const rawLine of lines) {
  const line = rawLine.trimEnd();
  if (!line.trim()) {
    continue;
  }
  if (line.startsWith("# ")) {
    continue;
  }
  if (line.startsWith("## ")) {
    seenFirstRelease = true;
    const heading = parseReleaseHeading(line.slice(3).trim());
    currentRelease = { ...heading, sections: [] };
    releases.push(currentRelease);
    currentSection = null;
    continue;
  }
  if (!seenFirstRelease) {
    intro.push(line.trim());
    continue;
  }
  if (line.startsWith("### ")) {
    currentSection = { title: line.slice(4).trim(), items: [] };
    currentRelease.sections.push(currentSection);
    continue;
  }
  const item = line.match(/^[-*]\s+(.*)$/);
  if (item) {
    if (!currentSection) {
      currentSection = { title: null, items: [] };
      currentRelease.sections.push(currentSection);
    }
    currentSection.items.push(item[1]);
    continue;
  }
  throw new Error(`Unhandled line in CHANGELOG.md: ${line}`);
}

if (!releases.length) {
  throw new Error("No releases found in CHANGELOG.md");
}

const releaseIndex = releases
  .map((release) => {
    const date = release.date ? ` title="${release.date}"` : "";
    return `<a href="#${slugFor(release.title)}"${date}>${escapeHtml(release.title)}</a>`;
  })
  .join("\n            ");

function renderRelease(release) {
  const id = slugFor(release.title);
  const title = release.compare
    ? `<a href="${release.compare}" target="_blank" rel="noopener">${escapeHtml(release.title)}</a>`
    : escapeHtml(release.title);
  const date = release.date
    ? `<p class="release-date"><time datetime="${release.date}">${release.date}</time></p>`
    : `<p class="release-date">Work in progress</p>`;
  const compare = release.compare
    ? `<a class="release-compare" href="${release.compare}" target="_blank" rel="noopener">Compare</a>`
    : "";

  const sections = release.sections
    .map((section) => {
      const items = section.items
        .map((item) => `            <li>${inline(item)}</li>`)
        .join("\n");
      const heading = section.title
        ? `          <h3>${escapeHtml(section.title)}</h3>\n`
        : "";
      const flat = section.title ? "" : " release-section-flat";
      return `        <section class="release-section${flat}">
${heading}          <ul>
${items}
          </ul>
        </section>`;
    })
    .join("\n");

  return `      <article class="release" id="${id}">
        <header class="release-head">
          <h2>${title}</h2>
          ${date}
          ${compare}
        </header>
        <div class="release-body">
${sections}
        </div>
      </article>`;
}

const introLead = intro.length ? inline(intro[0]) : "";
const introNote = intro.length > 1 ? inline(intro.slice(1).join(" ")) : "";

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Changelog | apogee</title>
    <meta
      name="description"
      content="Every tagged release of apogee, with version numbers, dates, and changes preserved from CHANGELOG.md."
    />
    <link rel="icon" href="assets/orb.png" />
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <a class="skip" href="#content">Skip to content</a>
    <main id="top" class="frame">
      <div class="rules" aria-hidden="true"><i></i><i></i><i></i><i></i></div>

      <header class="nav">
        <div class="wrap nav-inner">
          <a class="brand" href="index.html">
            <img src="assets/orb.png" alt="" />
            apogee
          </a>
          <nav class="nav-links" aria-label="Primary">
            <a href="index.html#why">Why apogee</a>
            <a href="index.html#features">Features</a>
            <a href="docs/index.html">Docs</a>
            <a href="changelog.html" aria-current="page">Changelog</a>
            <a
              href="https://github.com/darshi1337/apogee"
              target="_blank"
              rel="noopener"
              >GitHub</a
            >
          </nav>
        </div>
      </header>

      <section class="page-head" id="content">
        <div class="wrap page-head-grid">
          <div class="page-head-main">
            <p class="eyebrow">Project history</p>
            <h1>Changelog</h1>
          </div>
          <div class="page-head-side">
            <p class="lead">${introLead}</p>
            <p class="page-note">
              ${introNote} The canonical source is
              <a
                href="https://github.com/darshi1337/apogee/blob/main/CHANGELOG.md"
                target="_blank"
                rel="noopener"
                >CHANGELOG.md</a
              >.
            </p>
          </div>
        </div>
      </section>

      <nav class="release-index" aria-label="Release history">
        <div class="wrap release-index-inner">
          <span class="release-index-label">Jump to</span>
          ${releaseIndex}
        </div>
      </nav>

      <section class="changelog">
        <div class="wrap">
${releases.map(renderRelease).join("\n")}
        </div>
      </section>
    </main>

    <footer class="foot">
      <div class="wrap foot-grid">
        <div class="fcol">
          <h3>Install</h3>
          <a
            href="https://addons.mozilla.org/en-US/firefox/addon/apogeeext/"
            target="_blank"
            rel="noopener"
            >Firefox Add-ons</a
          >
          <a
            href="https://chromewebstore.google.com/detail/apogee/pgemlpomhkdcjjjcpnjlebalnfglomog"
            target="_blank"
            rel="noopener"
            >Chrome Web Store</a
          >
        </div>
        <div class="fcol">
          <h3>Learn</h3>
          <a href="index.html#why">Why apogee</a>
          <a href="index.html#features">Features</a>
          <a href="docs/index.html">Docs</a>
          <a href="changelog.html">Changelog</a>
        </div>
        <div class="fcol">
          <h3>Source</h3>
          <a
            href="https://github.com/darshi1337/apogee"
            target="_blank"
            rel="noopener"
            >GitHub</a
          >
          <a
            href="https://github.com/darshi1337/apogee/blob/main/PRIVACY.md"
            target="_blank"
            rel="noopener"
            >Privacy notice</a
          >
          <a
            href="https://github.com/darshi1337/apogee/blob/main/CONTRIBUTING.md"
            target="_blank"
            rel="noopener"
            >Contributing</a
          >
          <a
            href="https://github.com/darshi1337/apogee/blob/main/LICENSE"
            target="_blank"
            rel="noopener"
            >MITNC-1.0 License</a
          >
        </div>
        <div class="fcol">
          <h3>Social</h3>
          <div class="fsocial">
            <a
              href="https://github.com/darshi1337/apogee"
              target="_blank"
              rel="noopener"
              aria-label="apogee on GitHub"
            >
              <span class="ico ico-github" aria-hidden="true"></span>
            </a>
            <a
              href="https://www.linkedin.com/in/priyadarshi-annupam-379528258/"
              target="_blank"
              rel="noopener"
              aria-label="Priyadarshi Annupam on LinkedIn"
            >
              <span class="ico ico-linkedin" aria-hidden="true"></span>
            </a>
            <a
              href="https://x.com/darshi1337"
              target="_blank"
              rel="noopener"
              aria-label="darshi1337 on X"
            >
              <span class="ico ico-x" aria-hidden="true"></span>
            </a>
          </div>
        </div>
      </div>

      <div class="wrap foot-legal">
        <p>
          apogee is an offline-first, privacy-respecting AI summarizer. Built in
          the open, released under the MITNC-1.0 License.
        </p>
        <p>This page sets no cookies and loads no analytics.</p>
      </div>

      <div class="wrap foot-mark" aria-hidden="true">apogee</div>
    </footer>
    <noscript
      ><style>
        .reveal,
        [data-split] .w {
          opacity: 1;
          transform: none;
        }
      </style></noscript
    >
    <script src="app.js" defer></script>
  </body>
</html>
`;

writeFileSync(`${root}/site/changelog.html`, html);
console.log(`Wrote site/changelog.html with ${releases.length} releases.`);
