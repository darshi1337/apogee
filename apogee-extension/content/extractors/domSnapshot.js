function extractDomSnapshot() {
  const MAX_CHARS = 12000;
  const MAX_NODES = 2000;

  if (typeof document === "undefined" || !document.body) {
    return "";
  }

  const output = [];
  const ignoredTags = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "SVG",
    "PATH",
    "IFRAME",
    "TEMPLATE",
    "NAV",
    "FOOTER",
    "HEADER",
    "ASIDE",
  ]);

  let visited = 0;
  let length = 0;

  const clean = (value) =>
    (value || "").replace(/\s+/g, " ").trim();

  const add = (value) => {
    const text = clean(value);
    if (!text || length >= MAX_CHARS) return;

    const remaining = MAX_CHARS - length;
    const part = text.slice(0, remaining);

    output.push(part);
    length += part.length;
  };

  const walk = (node) => {
    if (!node || visited >= MAX_NODES || length >= MAX_CHARS) return;

    visited++;

    if (node.nodeType === 3) {
      add(node.textContent);
      return;
    }

    if (node.nodeType !== 1) return;

    const tag = node.tagName;

    if (
      ignoredTags.has(tag) ||
      node.hidden ||
      node.getAttribute("aria-hidden") === "true"
    ) {
      return;
    }

    if (/^H[1-6]$/.test(tag)) {
      output.push("\n\n[HEADING] ");
    } else if (tag === "P") {
      output.push("\n\n");
    } else if (tag === "LI") {
      output.push("\n- ");
    } else if (
      ["MAIN", "ARTICLE", "SECTION"].includes(tag)
    ) {
      output.push("\n\n[" + tag + "]\n");
    }

    if (tag === "A") {
      const text = clean(node.textContent);
      const href = clean(node.getAttribute("href"));

      if (text) {
        add(
          href && !/^(javascript|data):/i.test(href)
            ? `[LINK: ${text} | ${href}]`
            : `[LINK: ${text}]`
        );
      }
      return;
    }

    if (tag === "IMG") {
      const alt = clean(node.getAttribute("alt"));
      if (alt) add(`[IMAGE: ${alt}]`);
      return;
    }

    if (tag === "TH" || tag === "TD") {
      add(node.textContent);
      output.push(" | ");
      return;
    }

    if (tag === "TR") {
      output.push("\n");
    }

    for (const child of node.childNodes || []) {
      walk(child);
    }

    if (tag === "TR") {
      output.push("\n");
    }
  };

  walk(document.body);

  return output
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, MAX_CHARS)
    .trim();
}
