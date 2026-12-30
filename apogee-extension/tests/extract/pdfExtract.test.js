import test from "node:test";
import assert from "node:assert/strict";

import { registerHooks } from "node:module";

import {
  appendPdfText,
  extractPdfTextFromBytes,
} from "../../lib/extract/pdfExtract.js";
import {
  MAX_EXTRACTED_TEXT_CHARS,
  MAX_PDF_TEXT_CHARS,
} from "../../lib/extract/fileLimits.js";

test("appendPdfText accumulates page text under the ceiling", () => {
  assert.equal(appendPdfText("", "Hello "), "Hello ");
  assert.equal(appendPdfText("Hello ", "world.\n"), "Hello world.\n");
});

test("appendPdfText rejects accumulation past the text ceiling (#184)", () => {
  const almost = "x".repeat(MAX_PDF_TEXT_CHARS - 10);
  assert.equal(appendPdfText(almost, "12345").length, MAX_PDF_TEXT_CHARS - 5);
  assert.throws(
    () => appendPdfText(almost, "12345678901"),
    (err) => {
      assert.equal(err.isUserFacing, true);
      assert.match(err.message, /too much text/i);
      return true;
    },
  );
});

test("PDF extraction respects custom limits and reports actual truncation", async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "pdfjs-dist/build/pdf.mjs")
        return next(specifier, context);
      const stub = `
        export const GlobalWorkerOptions = {}, VerbosityLevel = { ERRORS: 0 };
        export function getDocument({ data }) {
          const page = { getTextContent: () => ({ items: [{ str: new TextDecoder().decode(data) }] }) };
          return { promise: Promise.resolve({ numPages: 1, getPage: () => page }), destroy() {} };
        }
      `;
      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(stub),
      };
    },
  });
  globalThis.chrome = { runtime: { getURL: (path) => path } };
  t.after(() => {
    hooks.deregister();
    delete globalThis.chrome;
  });

  for (const maxChars of [100, MAX_EXTRACTED_TEXT_CHARS + 100]) {
    const bytes = new TextEncoder().encode("x".repeat(maxChars + 1));
    const result = await extractPdfTextFromBytes(bytes, { maxChars });
    assert.equal(result.text.length, maxChars);
    assert.equal(result.truncated, true);
  }

  // The parser adds whitespace that the truncation helper trims.
  const exact = await extractPdfTextFromBytes(new TextEncoder().encode("abc"), {
    maxChars: 3,
  });
  assert.deepEqual(exact, { text: "abc", truncated: false });

  // Scanned PDF: OCR recovers missing embedded text.
  let ocrCalls = 0;

  const ocrPage = async () => {
    ocrCalls++;
    return "Hello from scanned PDF";
  };

  const scanned = await extractPdfTextFromBytes(new Uint8Array(), { ocrPage });

  assert.equal(scanned.text.trim(), "Hello from scanned PDF");
  assert.equal(ocrCalls, 1);

  // Normal PDF should not trigger OCR.
  ocrCalls = 0;

  const normal = await extractPdfTextFromBytes(
    new TextEncoder().encode("Normal PDF text"),
    { ocrPage },
  );

  assert.equal(normal.text.trim(), "Normal PDF text");
  assert.equal(ocrCalls, 0);

  // OCR must not run unless requested.
  const withoutOcr = await extractPdfTextFromBytes(new Uint8Array());

  assert.equal(withoutOcr.text.trim(), "");

  // Blank scanned PDF should return no readable text.
  const blank = await extractPdfTextFromBytes(new Uint8Array(), {
    ocrPage: async () => "",
  });

  assert.equal(blank.text.trim(), "");
});
