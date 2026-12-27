import { chunkBySections } from "./sections.js";
import {
  buildSummaryPrompt,
  buildDiscussionPrompt,
  buildExtractNotesPrompt,
  buildSynthesisPrompt,
  buildScaledBulletsStyle,
  withCustomInstructions,
} from "./prompts.js";
import { isVideoType, isDiscussionType } from "../constants.js";
import { detectPrimaryLanguage } from "../language/detectLanguage.js";
import { chatStream } from "../engines/ollamaClient.js";
import { mapReduceStream } from "./mapReduce.js";
import { summarizeYoutube } from "./youtubeSummarize.js";
import { planDomSnapshot } from "./domSnapshot.js";

const POST_CONTEXT_EXCERPT_CHARS = 800;

export function discussionPostExcerpt(content) {
  const m = content.match(
    /\nPost:\n([\s\S]*?)\n\n(?:Comments \(|\(No comments)/,
  );
  if (!m) return "";
  const body = m[1].trim();
  return body.length > POST_CONTEXT_EXCERPT_CHARS
    ? `${body.slice(0, POST_CONTEXT_EXCERPT_CHARS).trim()}…`
    : body;
}

export async function* summarizeText(
  {
    text,
    title,
    url,
    mode,
    model,
    host,
    signal,
    type,
    language,
    customInstructions,
    isSelection = false,
    focusKeyword = "",
    domSnapshot = "",
    maxChunkChars,
  },
  {
    chunkTextFn = chunkBySections,
    chatStreamFn = chatStream,
    onProgress,
    detectLanguageFn = detectPrimaryLanguage,
    translateFn,
    selectChunksFn,
  } = {},
) {
  if (isVideoType(type)) {
    yield* summarizeYoutube(
      {
        text,
        title,
        url,
        mode,
        model,
        host,
        signal,
        language,
        customInstructions,
        focusKeyword,
      },
      { chunkTextFn, chatStreamFn, onProgress, detectLanguageFn, translateFn },
    );
    return;
  }

  const isDiscussion = isDiscussionType(type);
  const buildPrompt = isDiscussion ? buildDiscussionPrompt : buildSummaryPrompt;
  const { snapshot: boundedSnapshot, chunkChars } =
    isDiscussion || isSelection
      ? { snapshot: "", chunkChars: maxChunkChars }
      : planDomSnapshot(domSnapshot, { model, maxChunkChars });

  const postExcerpt = isDiscussion ? discussionPostExcerpt(text) : "";
  const withPostContext = (chunk, i) =>
    i > 0 && postExcerpt
      ? `[Post context]\n${postExcerpt}\n\n[Comments in this part of the thread]\n${chunk}`
      : chunk;

  const scaledFor = (partials) =>
    mode === "bullets" ? buildScaledBulletsStyle(partials.length) : undefined;

  yield* mapReduceStream(
    { text, model, host, signal, language, maxChunkChars: chunkChars },
    {
      chunkTextFn,
      chatStreamFn,
      onProgress,
      detectLanguageFn,
      translateFn,
      selectChunksFn,
    },
    {
      buildSingle: (chunk) =>
        withCustomInstructions(
          buildPrompt(
            title,
            url,
            chunk,
            mode,
            undefined,
            isSelection,
            focusKeyword,
            boundedSnapshot,
          ),
          customInstructions,
        ),
      buildMap: isDiscussion
        ? (chunk, i) =>
            buildPrompt(
              title,
              url,
              withPostContext(chunk, i),
              mode,
              undefined,
              isSelection,
              focusKeyword,
            )
        : (chunk, i, total) =>
            buildExtractNotesPrompt(
              title,
              chunk,
              i,
              total,
              focusKeyword,
              boundedSnapshot,
            ),
      buildReduce: isDiscussion
        ? (partials) =>
            withCustomInstructions(
              buildPrompt(
                title,
                url,
                partials.join("\n"),
                mode,
                scaledFor(partials),
                isSelection,
                focusKeyword,
              ),
              customInstructions,
            )
        : (partials) =>
            withCustomInstructions(
              buildSynthesisPrompt(
                title,
                url,
                partials.join("\n"),
                mode,
                scaledFor(partials),
                focusKeyword,
                boundedSnapshot,
              ),
              customInstructions,
            ),
    },
  );
}
