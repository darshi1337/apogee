import {
  assertUploadSizeOk,
  decodeText,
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
