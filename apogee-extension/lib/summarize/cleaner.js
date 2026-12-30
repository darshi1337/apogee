function normalizeInlineWhitespace(text) {
  return text.replace(/[^\S\n]+/g, " ").trim();
}

function formatTsvBlock(rows) {
  const parsed = rows.map((row) =>
    row
      .split("\t")
      .map((cell) => normalizeInlineWhitespace(cell).replace(/[\\|]/g, "\\$&")),
  );
  const colCount = Math.max(...parsed.map((cells) => cells.length));
  const formatRow = (cells) => {
    const padded = Array.from({ length: colCount }, (_, i) => cells[i] ?? "");
    return `| ${padded.join(" | ")} |`;
  };
  const separator = `| ${Array(colCount).fill("---").join(" | ")} |`;
  return [formatRow(parsed[0]), separator, ...parsed.slice(1).map(formatRow)];
}

export function cleanText(text) {
  let cleaned = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n");
  const lines = cleaned.split("\n");
  const out = [];

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("\t") && lines[i].trim() !== "") {
      let j = i + 1;
      while (
        j < lines.length &&
        lines[j].includes("\t") &&
        lines[j].trim() !== ""
      ) {
        j++;
      }
      if (j - i >= 2) {
        const block = lines.slice(i, j);
        if (block.some((row) => row.trim().includes("\t"))) {
          out.push(...formatTsvBlock(block));
          i = j - 1;
          continue;
        }
      }
    }
    out.push(normalizeInlineWhitespace(lines[i]));
  }

  return out.join("\n").trim();
}
