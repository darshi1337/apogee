// Standalone, printable HTML for an export: no script, nothing remote. The
// input is untrusted, so it is escaped or goes through the Markdown sanitizer.
import {
  escapeHtml,
  isSafeMarkdownHref,
  renderMarkdown,
  renderStoredSummaryMarkdown,
} from "./markdown.js";

const BASE_CSS = `
:root { color-scheme: light; }
body {
  margin: 0 auto;
  max-width: 42em;
  padding: 24px;
  background: #fff;
  color: #111;
  font: 16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  overflow-wrap: anywhere;
}
h1, h2, h3, h4, h5, h6 { line-height: 1.25; break-inside: avoid; break-after: avoid; }
li, p { break-inside: avoid; }
a { color: #0645ad; }
code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.9em; }
.source, .meta { color: #555; }
article + article { margin-top: 48px; border-top: 1px solid #ccc; }
/* Own margin boxes, so the browser does not print the page address there. */
@page {
  margin: 18mm 16mm;
  @top-left { content: " "; }
  @top-center { content: " "; }
  @top-right { content: " "; }
  @bottom-left { content: " "; }
  @bottom-center { content: " "; }
  @bottom-right { content: " "; }
}
@media print {
  body { max-width: none; padding: 0; font-size: 11pt; }
  article + article { margin-top: 0; border-top: 0; break-before: page; }
}
`;
const PLAIN_CSS = ".plain { white-space: pre-wrap; break-inside: auto; }\n";
// The print page adopts this whole sheet, as its CSP blocks the inline <style>.
// A file carries the plain-text rule only when it has plain text.
export const EXPORT_CSS = BASE_CSS + PLAIN_CSS;

const RTL_LETTER =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}]/u;

function direction(text) {
  const first = text.match(/\p{L}/u)?.[0];
  return first && RTL_LETTER.test(first) ? "rtl" : "ltr";
}

function languageAttribute(language) {
  return /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(language ?? "")
    ? ` lang="${language}"`
    : "";
}

function header(title, url) {
  let html = `<h1 dir="auto">${escapeHtml(title || "Summary")}</h1>`;
  if (url) {
    const safe = escapeHtml(url);
    const link = isSafeMarkdownHref(url)
      ? `<a href="${safe}" rel="noopener noreferrer">${safe}</a>`
      : safe;
    html += `<p class="source">Source: ${link}</p>`;
  }
  return html;
}

function summarySection({ summary, stored }) {
  const render = stored ? renderStoredSummaryMarkdown : renderMarkdown;
  const html = render(summary);
  // Lists get no dir of their own: "auto" skips children that have one.
  return {
    html: html.replace(/<(p|li|h[1-6])>/g, '<$1 dir="auto">'),
    text: html.replace(/<[^>]*>|&#?\w+;/g, " "),
  };
}

// Extracted page text: escaped, never parsed, with its own line breaks.
function plainSection(text) {
  const html = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .filter((block) => block.trim())
    .map(
      (block) =>
        `<p class="plain" dir="auto">${escapeHtml(block.trimEnd())}</p>`,
    );
  return { html: html.join("\n"), text };
}

function transcriptSection(rows) {
  const html = rows.map(({ start, speaker, text }) => {
    const meta = [start && `[${start}]`, speaker && `${speaker}:`]
      .filter(Boolean)
      .join(" ");
    const prefix = meta ? `<span class="meta">${escapeHtml(meta)}</span> ` : "";
    return `<p dir="auto">${prefix}${escapeHtml(text)}</p>`;
  });
  return { html: html.join("\n"), text: rows.map((r) => r.text).join(" ") };
}

// items: [{title, url, language, summary, stored, plain}]. With rows, items[0]
// names the transcript. `title` is the document title.
export function formatExportAsHtml({ title, items, rows = null }) {
  const single = items.length === 1;
  const sections = items.map((item) => {
    const body = rows
      ? transcriptSection(rows)
      : item.plain
        ? plainSection(item.summary)
        : summarySection(item);
    return {
      ...body,
      dir: direction(body.text),
      // Transcripts and page text are in the source's language, not the summary's.
      lang: rows || item.plain ? "" : languageAttribute(item.language),
      head: header(item.title, item.url),
    };
  });
  const articles = sections.map(
    ({ head, html, dir, lang }) =>
      `<article dir="${dir}"${single ? "" : lang}>\n${head}\n${html}\n</article>`,
  );
  const rootLang = single ? sections[0].lang : "";
  return `<!DOCTYPE html>
<html${rootLang} dir="${sections[0]?.dir ?? "ltr"}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title || "Summary")}</title>
<style>${!rows && items.some((item) => item.plain) ? EXPORT_CSS : BASE_CSS}</style>
</head>
<body>
${articles.join("\n")}
</body>
</html>
`;
}
