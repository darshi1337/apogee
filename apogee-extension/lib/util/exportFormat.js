import { formatExportAsHtml } from "./exportHtml.js";
import { timestampToSeconds } from "../summarize/timestamps.js";
import { stripMarkers } from "./transcript.js";

export function formatSummaryAsMarkdown({
  title,
  url,
  summary,
  date,
  model,
  format,
  language,
  includeFrontmatter = false,
}) {
  const parts = [];

  if (includeFrontmatter) {
    const frontmatterLines = ["---"];
    if (title) frontmatterLines.push(`title: ${JSON.stringify(title)}`);
    if (url) frontmatterLines.push(`url: ${JSON.stringify(url)}`);
    if (date) frontmatterLines.push(`date: ${JSON.stringify(date)}`);
    if (model) frontmatterLines.push(`model: ${JSON.stringify(model)}`);
    if (format) frontmatterLines.push(`format: ${JSON.stringify(format)}`);
    if (language)
      frontmatterLines.push(`language: ${JSON.stringify(language)}`);
    frontmatterLines.push("---");
    parts.push(frontmatterLines.join("\n"));
  }

  const heading = title ? `# ${title}` : "# Summary";
  parts.push(heading);
  if (url) parts.push(`Source: ${url}`);
  parts.push(summary || "");
  return parts.join("\n\n").trim() + "\n";
}
export function formatSummaryAsJSON(item) {
  return JSON.stringify(normalizeSummaryItem(item), null, 2);
}

// One shared shape for single and bulk JSON exports.
function normalizeSummaryItem(item) {
  return {
    title: item?.title || "",
    url: item?.url || "",
    model: item?.model || "",
    format: item?.format || "",
    language: item?.language || "",
    summary: typeof item?.summary === "string" ? item.summary : "",
    suggestedQuestions: Array.isArray(item?.suggestedQuestions)
      ? item.suggestedQuestions
      : [],
  };
}

export function formatSummariesBulkAsJSON(summaries) {
  const items = (Array.isArray(summaries) ? summaries : []).map((item) =>
    normalizeSummaryItem(item ?? {}),
  );
  return JSON.stringify(items, null, 2) + "\n";
}

// Title and source link for an export. Uploaded and pasted runs carry their
// own, so they never fall back to the active tab.
export function exportSource(pageData, tab) {
  const custom = pageData?.custom;
  if (custom) return { title: custom.title || "", url: custom.url || "" };
  return {
    title: pageData?.title || tab?.title || "",
    url: pageData?.url || tab?.url || "",
  };
}

// Titles can hold path characters or whitespace, so strip them down to a
// safe single-segment download name, falling back to "summary".
export function safeExportFilename(title, fallback = "summary") {
  const cleaned = String(title || "")
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return cleaned || fallback;
}

// Markdown to readable plain text. Underscores and asterisks inside words or
// spaced as operators are content, not emphasis.
export function markdownToPlainText(markdown) {
  const code = [];
  return String(markdown ?? "")
    .replace(/\uE000/g, "") // reserved for the code placeholders
    .replace(
      /```[^\n`]*\n([\s\S]*?)\n?```|`([^`\n]+)`/g,
      (_, block, inline) => `\uE000${code.push(block ?? inline) - 1}\uE000`,
    )
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^([ \t]*)[-*•][ \t]+/gm, "$1• ")
    .replace(/!?\[([^[\]\n]+)\]\(((?:(?!\]\()[^\s)])+)\)/g, (_, label, url) =>
      /^[\d:]+$/.test(label) ? `[${label}]` : `${label} (${url})`,
    )
    .replace(/\*\*(?=\S)((?:(?!\*\*)[^\n])*?\S)\*\*/g, "$1")
    .replace(/(?<!\w)__(?=\S)((?:(?!__)[^\n])*?\S)__(?!\w)/g, "$1")
    .replace(/(?<![\w*])\*(?![\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, "$1")
    .replace(/(?<![\w_])_(?![\s_])([^_\n]*?[^\s_])_(?![\w_])/g, "$1")
    .replace(/\uE000(\d+)\uE000/g, (_, index) => code[index]);
}

// Captions are text from strangers: no image, link, HTML or heading from them.
function escapeMarkdown(text) {
  return text
    .replace(/[\\`*_[\]<>|~#]/g, "\\$&")
    .replace(/^[ \t]*(?=[-+=])/gm, "$&\\")
    .replace(/^([ \t]*\d+)(?=[.)])/gm, "$1\\");
}

// Page text as literal Markdown. Indentation goes: it would make a code block
// that shows the backslashes. Entities need escaping too.
function literalMarkdown(text) {
  return escapeMarkdown(text.replace(/^[ \t]+/gm, "")).replace(
    /&(?=#?\w+;)/g,
    "\\&",
  );
}

// Extracted page text (`plain`) is not Markdown, so nothing comes off it.
const readableText = ({ summary, plain }) =>
  plain ? summary : markdownToPlainText(summary);

// A leading quote stops a spreadsheet from running a cell as a formula.
function csvCell(value) {
  const text = String(value ?? "");
  const formula =
    /^[\t\r\n]/.test(text) ||
    (/^\s*[=+\-@＝＋－＠]/.test(text) && !/^[+-]\d+(\.\d+)?$/.test(text));
  return `"${(formula ? "'" : "") + text.replace(/"/g, '""')}"`;
}

// BOM and CRLF, so Excel reads non-Latin text as UTF-8.
function toCsv(table) {
  return `\uFEFF${table.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

// Excel reads 1:05 as an hour and five minutes, so pad to HH:MM:SS.
function clockTime(start) {
  if (!start) return "";
  const total = timestampToSeconds(start);
  return [total / 3600, (total % 3600) / 60, total % 60]
    .map((part) => String(Math.floor(part)).padStart(2, "0"))
    .join(":");
}

function transcriptLine({ start, speaker, text }, escape = (value) => value) {
  return [start && `[${start}]`, speaker && `${escape(speaker)}:`, escape(text)]
    .filter(Boolean)
    .join(" ");
}

const summaryBuilders = {
  md(entries, { batch, date }) {
    const items = entries.map((item) =>
      item.plain ? { ...item, summary: literalMarkdown(item.summary) } : item,
    );
    if (!batch) {
      return formatSummaryAsMarkdown({ ...items[0], includeFrontmatter: true });
    }
    return formatSummaryAsMarkdown({
      title: "Apogee summaries",
      date,
      summary: items.map(formatSummaryAsMarkdown).join("\n---\n\n"),
      includeFrontmatter: true,
    });
  },
  txt(items) {
    const texts = items.map(({ title, url, summary, plain }) =>
      [
        title || "Summary",
        url && `Source: ${url}`,
        readableText({ summary, plain }).trim(),
      ]
        .filter(Boolean)
        .join("\n\n"),
    );
    return `${texts.join("\n\n----------\n\n")}\n`;
  },
  csv(items) {
    const columns = ["title", "url", "date", "model", "format", "language"];
    return toCsv([
      [...columns, "summary"],
      ...items.map((item) => [
        ...columns.map((column) => item[column]),
        readableText(item),
      ]),
    ]);
  },
  json(items, { batch }) {
    return batch
      ? formatSummariesBulkAsJSON(items)
      : formatSummaryAsJSON(items[0]);
  },
  html(items, { batch }) {
    return formatExportAsHtml({
      title: batch ? "Apogee summaries" : items[0].title,
      items,
    });
  },
};

const transcriptBuilders = {
  md({ title, url, date }, rows) {
    return formatSummaryAsMarkdown({
      title: title || "Transcript",
      url,
      date,
      summary: rows
        .map((row) => transcriptLine(row, escapeMarkdown))
        .join("\n\n"),
      includeFrontmatter: true,
    });
  },
  txt({ title, url }, rows) {
    const head = [title || "Transcript", url && `Source: ${url}`];
    return `${[...head.filter(Boolean), rows.map((row) => transcriptLine(row)).join("\n")].join("\n\n")}\n`;
  },
  csv(_, rows, { timestamps, speakers }) {
    const columns = [
      timestamps && ["start", (row) => clockTime(row.start)],
      speakers &&
        rows.some((row) => row.speaker) && ["speaker", (row) => row.speaker],
      ["text", (row) => row.text],
    ].filter(Boolean);
    return toCsv([
      columns.map(([name]) => name),
      ...rows.map((row) => columns.map(([, read]) => read(row))),
    ]);
  },
  json({ title, url }, rows, { timestamps, speakers }) {
    const transcript = rows.map(({ start, speaker, text }) => ({
      ...(timestamps ? { start } : {}),
      ...(speakers ? { speaker } : {}),
      text,
    }));
    return JSON.stringify(
      { title: title || "", url: url || "", transcript },
      null,
      2,
    );
  },
  html({ title, url }, rows) {
    const item = { title: title || "Transcript", url };
    return formatExportAsHtml({ title: item.title, items: [item], rows });
  },
};

const MIME_TYPES = {
  md: "text/markdown;charset=utf-8",
  txt: "text/plain;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  html: "text/html;charset=utf-8",
  json: "application/json",
};

// The one entry point for the export dialog. `rows` switches to a transcript,
// named by items[0]; `batch` keeps a list even for one saved summary.
export function buildExport({
  format,
  items,
  rows = null,
  date = "",
  timestamps = true,
  speakers = true,
  batch = false,
}) {
  const options = { batch, date, timestamps, speakers };
  let text;
  if (rows) {
    const shown = rows.map((row) => ({
      start: timestamps ? row.start : "",
      speaker: speakers ? row.speaker : "",
      text: row.text,
    }));
    text = transcriptBuilders[format](items[0], shown, options);
  } else {
    const shown = items.map((item) => ({
      ...item,
      summary: stripMarkers(item.summary, options),
    }));
    text = summaryBuilders[format](shown, options);
  }
  return { text, mimeType: MIME_TYPES[format], extension: format };
}
