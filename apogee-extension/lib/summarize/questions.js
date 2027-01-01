import { stripAllReasoning } from "../util/markdown.js";

const LIST_MARKER = /^(?:[-*•]|\d+[.)])\s*/;

function stripListMarkers(line) {
  let cleaned = line.trim();
  let previous;
  do {
    previous = cleaned;
    cleaned = cleaned.replace(LIST_MARKER, "").trim();
  } while (cleaned !== previous);
  return cleaned;
}

export function parseSuggestedQuestions(text) {
  const withoutThinking = stripAllReasoning(text);

  return withoutThinking
    .split("\n")
    .map((line) => stripListMarkers(line))
    .filter((line) => line.length > 0 && line.endsWith("?"))
    .slice(0, 2);
}
