const CUSTOM_EXTRACTOR_MAX_ELEMENTS = 500;
const CUSTOM_EXTRACTOR_MAX_CHARS = 200000;

function customCleanText(el) {
  return (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
}

function customMatchesHost(host, pattern) {
  if (typeof pattern !== "string" || !pattern) return false;
  const p = pattern.trim().toLowerCase();
  if (p.startsWith("*.")) {
    const domain = p.slice(2);
    if (!domain) return false;
    return host === domain || host.endsWith(`.${domain}`);
  }
  return host === p;
}

function customSafeQueryAll(root, selector) {
  if (typeof selector !== "string" || !selector.trim()) return [];
  try {
    return Array.from(root.querySelectorAll(selector)).slice(
      0,
      CUSTOM_EXTRACTOR_MAX_ELEMENTS,
    );
  } catch {
    return [];
  }
}

function customSafeQuery(root, selector) {
  if (typeof selector !== "string" || !selector.trim()) return null;
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}

function customExtractSingle(rule) {
  if (!rule || typeof rule !== "object" || rule.enabled === false) {
    return null;
  }
  if (!Array.isArray(rule.hosts) || rule.hosts.length === 0) {
    return null;
  }

  const host = window.location.hostname.toLowerCase();
  if (!rule.hosts.some((pattern) => customMatchesHost(host, pattern))) {
    return null;
  }

  if (typeof rule.pathPrefix === "string" && rule.pathPrefix) {
    if (!window.location.pathname.startsWith(rule.pathPrefix)) {
      return null;
    }
  }

  const contentEls = customSafeQueryAll(document, rule.contentSelector);
  if (contentEls.length === 0) {
    return null;
  }

  const excludes = Array.isArray(rule.excludeSelectors)
    ? rule.excludeSelectors.filter((s) => typeof s === "string" && s.trim())
    : [];

  const parts = [];
  let totalLen = 0;
  for (const el of contentEls) {
    const clone = el.cloneNode(true);
    for (const ex of excludes) {
      for (const bad of customSafeQueryAll(clone, ex)) {
        bad.remove();
      }
    }
    const text = customCleanText(clone);
    if (text) {
      parts.push(text);
      totalLen += text.length;
      if (totalLen >= CUSTOM_EXTRACTOR_MAX_CHARS) break;
    }
  }

  const body = parts.join("\n\n").slice(0, CUSTOM_EXTRACTOR_MAX_CHARS).trim();
  if (!body) {
    return null;
  }

  const titleEl = customSafeQuery(document, rule.titleSelector);
  const title = customCleanText(titleEl) || document.title || "";
  const authorEl = customSafeQuery(document, rule.authorSelector);
  const author = customCleanText(authorEl);
  const dateEl = customSafeQuery(document, rule.dateSelector);
  const date = dateEl?.getAttribute?.("datetime") || customCleanText(dateEl);

  const headerParts = [];
  if (title) headerParts.push(`# ${title}`);
  if (author) headerParts.push(`By ${author}`);
  if (date) headerParts.push(`Date: ${date}`);

  const content =
    headerParts.length > 0 ? `${headerParts.join("\n")}\n\n${body}` : body;

  const allowedTypes = new Set(["article", "thread", "generic"]);
  const type = allowedTypes.has(rule.type) ? rule.type : "article";

  return {
    type,
    title,
    url: window.location.href,
    content: content.slice(0, CUSTOM_EXTRACTOR_MAX_CHARS),
    customExtractor: typeof rule.name === "string" ? rule.name : "Custom",
  };
}

function extractCustom(customExtractors) {
  if (!Array.isArray(customExtractors) || customExtractors.length === 0) {
    return null;
  }
  for (const rule of customExtractors) {
    const result = customExtractSingle(rule);
    if (result) return result;
  }
  return null;
}
