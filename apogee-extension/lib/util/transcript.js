// Reads rows back out of the transcript strings the extractors build, and strips
// timestamp or speaker markers from summaries.
import { isVideoType } from "../constants.js";

const TIME = String.raw`(?:\d+:)?[0-5]?\d:[0-5]\d`;
// Right after a word, [1:10] is an index or a slice, not a timestamp.
const MARKER = String.raw`(?<![A-Za-z0-9_])\[${TIME}\](?:\([^()\s]*\))?`;
const LABEL = String.raw`Speaker (?:\d+|unknown)`;

const MEDIA_START = new RegExp(String.raw`^\[${TIME}\] ${LABEL}: `);
const MEDIA_ROW = new RegExp(String.raw`^\[(${TIME})\] (${LABEL}): (.*)$`);
const VIDEO_BODY =
  /\nLast transcript timestamp: [\d:]+ \(\d+s\)\n\nTranscript:\n([^\n]*)/;
const PODCAST_HEADING = "\n## Published transcript\n";

function mediaRows(content) {
  const rows = [];
  // Pasted text can use \r or U+2028, which `.` in MEDIA_ROW cannot cross.
  const unix = content.replace(/\r\n?|[\u2028\u2029]/g, "\n");
  for (const line of unix.split("\n\n## Video Slides")[0].split("\n")) {
    const marked = line.match(MEDIA_ROW);
    if (marked) {
      const [, start, speaker, text] = marked;
      rows.push({ start, speaker, text });
    } else if (line.trim()) {
      rows[rows.length - 1].text += ` ${line.trim()}`;
    }
  }
  return rows;
}

// Text cut at each [time] marker; anything before the first has no start.
function markedBlocks(body) {
  const parts = body.split(new RegExp(String.raw`\[(${TIME})\]`));
  const blocks = [{ start: "", text: parts[0] }];
  for (let i = 1; i < parts.length; i += 2) {
    blocks.push({ start: parts[i], text: parts[i + 1] });
  }
  return blocks
    .map(({ start, text }) => ({ start, text: text.trim() }))
    .filter((block) => block.text);
}

// Only names the feed declared as speakers are labels, so "Note:" stays prose.
function podcastRows(body, names) {
  const blocks = markedBlocks(body);
  if (!names.length) {
    return blocks.map(({ start, text }) => ({ start, speaker: "", text }));
  }
  const escaped = [...names]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const label = new RegExp(`(?<!\\S)(${escaped.join("|")}): `);
  return blocks.flatMap(({ start, text }) => {
    const [lead, ...turns] = text.split(label);
    const rows = lead.trim() ? [{ start, speaker: "", text: lead.trim() }] : [];
    for (let i = 0; i < turns.length; i += 2) {
      const speaker = turns[i];
      const said = turns[i + 1].trim();
      const previous = rows[rows.length - 1];
      if (previous?.speaker === speaker) previous.text += ` ${said}`;
      else rows.push({ start: rows.length ? "" : start, speaker, text: said });
    }
    return rows;
  });
}

// [{start, speaker, text}] for the transcript this page data holds, else [].
export function transcriptRows(pageData) {
  const content = pageData?.content;
  if (typeof content !== "string") return [];
  if (MEDIA_START.test(content)) return mediaRows(content);
  if (isVideoType(pageData.type)) {
    const body = content.match(VIDEO_BODY)?.[1];
    return body
      ? markedBlocks(body).map(({ start, text }) => ({
          start,
          speaker: "",
          text,
        }))
      : [];
  }
  const at = content.indexOf(PODCAST_HEADING);
  if (pageData.source !== "feed-transcript" || at === -1) return [];
  return podcastRows(
    content.slice(at + PODCAST_HEADING.length),
    pageData.transcriptSpeakers ?? [],
  );
}

// A label counts only at the start of a line, after any list or heading mark and
// timestamp, so "Speaker 1 said" and mid-sentence text stay.
const SPEAKER_PREFIX = String.raw`^([ \t]*(?:(?:[-*•]|\d+[.)]|#{1,6})[ \t]+)?(?:(?:\*\*)?${MARKER}(?:\*\*)?:?[ \t]*)?)`;
const SPEAKER_LABEL = String.raw`(?:\*\*${LABEL}:\*\*|\*\*${LABEL}\*\*:|${LABEL}:)[ \t]*`;
const SPEAKER_RE = new RegExp(SPEAKER_PREFIX + SPEAKER_LABEL, "gm");

const ANY_MARKER = String.raw`(?:\*\*${MARKER}:?\*\*|${MARKER}):?`;
// The space before a marker is matched only from the start of its run, and only
// one part of the group can take each separator: both keep these linear.
const SPACE_BEFORE = String.raw`(?<![ \t])[ \t]*`;
const MARKER_GROUP = new RegExp(
  String.raw`${SPACE_BEFORE}\(\s*${MARKER}(?:[\s,;–-]*${MARKER})*[\s,;–-]*\)`,
  "g",
);
const LEADING_MARKER = new RegExp(
  String.raw`^([ \t]*)${ANY_MARKER}(?:[ \t]+[-–—](?=[ \t]))?[ \t]*`,
  "gm",
);
const LIST_MARKER = new RegExp(
  String.raw`^([ \t]*(?:[-*•]|\d+[.)]|#{1,6})[ \t]+)${ANY_MARKER}(?:[ \t]+[-–—](?=[ \t]))?[ \t]*`,
  "gm",
);
const INLINE_MARKER = new RegExp(`${SPACE_BEFORE}${ANY_MARKER}`, "g");

export function hasTimestamps(text) {
  return new RegExp(MARKER).test(text ?? "");
}

export function hasSpeakerLabels(text) {
  return new RegExp(SPEAKER_RE.source, "m").test(text ?? "");
}

// timestamps/speakers false removes that kind of marker.
export function stripMarkers(
  text,
  { timestamps = true, speakers = true } = {},
) {
  let out = String(text ?? "");
  if (!speakers) out = out.replace(SPEAKER_RE, "$1");
  if (!timestamps) {
    out = out
      .replace(MARKER_GROUP, "")
      .replace(LIST_MARKER, "$1")
      .replace(LEADING_MARKER, "$1")
      .replace(INLINE_MARKER, "");
  }
  return out;
}
