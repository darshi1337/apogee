import {
  assertUploadSizeOk,
  MAX_DOCUMENT_SOURCE_BYTES,
  truncateWithNote,
} from "./fileLimits.js";
import { latexToText } from "./latexExtract.js";
import { mdxToText } from "./mdxExtract.js";
import { extractOdtText } from "./odtExtract.js";
import { rtfToText } from "./rtfExtract.js";
import { tableToText } from "./tableExtract.js";
import { UserFacingError } from "../util/userError.js";

const TEXT_NAMES = {
  ".csv": "CSV",
  ".tsv": "TSV",
  ".tex": "LaTeX",
  ".mdx": "MDX",
};

// UTF-8 or UTF-16 by BOM, else UTF-8 if it is valid, else windows-1252, which
// is what spreadsheet exports on Windows tend to be. A cut source may end in
// half a character.
function decodeText(bytes, cut) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes, {
      stream: cut,
    });
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// The text of an uploaded RTF, ODT, MDX, LaTeX, CSV or TSV file, at most
// maxChars long including the note that says something was left out.
export async function extractDocumentText(file, extension, { maxChars }) {
  let result;
  let cut = false;
  if (extension === ".rtf" || extension === ".odt") {
    const buffer = await file.arrayBuffer();
    // file.size can be missing or wrong; re-check the actual bytes.
    assertUploadSizeOk(
      buffer.byteLength,
      `${extension.slice(1).toUpperCase()} file`,
    );
    result =
      extension === ".rtf"
        ? rtfToText(new Uint8Array(buffer), { maxChars })
        : await extractOdtText(buffer, { maxChars });
  } else {
    cut = file.size > MAX_DOCUMENT_SOURCE_BYTES;
    const head = await file.slice(0, MAX_DOCUMENT_SOURCE_BYTES).arrayBuffer();
    const source = decodeText(new Uint8Array(head), cut);
    // No text holds NUL: this is a spreadsheet or an image under a text name.
    if (source.includes("\0")) {
      throw new UserFacingError(
        `This ${TEXT_NAMES[extension]} file is not readable text. It may be damaged or a different kind of file.`,
      );
    }
    if (extension === ".csv" || extension === ".tsv") {
      // Tables write their own note, which counts rows.
      return tableToText(source, {
        delimiter: extension === ".tsv" ? "\t" : undefined,
        maxChars,
        sourceTruncated: cut,
      });
    }
    const convert = extension === ".tex" ? latexToText : mdxToText;
    result = convert(source, { maxChars });
  }
  return truncateWithNote(result.text, maxChars, "file", {
    cut: cut || result.truncated,
  });
}
