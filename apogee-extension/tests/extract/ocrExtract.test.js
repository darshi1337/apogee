import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

import { extractImageText } from "../../lib/extract/ocrExtract.js";

test("Local OCR extraction and quality validation", async (t) => {
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "tesseract.js") {
        return next(specifier, context);
      }

      const stub = `
        export async function createWorker() {
          return {
            recognize: async (image) => ({
              data: image
            }),
            terminate: async () => {}
          };
        }
      `;

      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(stub),
      };
    },
  });

  globalThis.chrome = {
    runtime: {
      getURL: (path) => path,
    },
  };

  t.after(() => {
    hooks.deregister();
    delete globalThis.chrome;
  });

  // Readable image text.
  const readable = await extractImageText({
    text: "  Hello World  ",
    confidence: 95,
  });

  assert.equal(readable.text, "Hello World");
  assert.equal(readable.truncated, false);

  // Blank image.
  await assert.rejects(
    extractImageText({
      text: "",
      confidence: 0,
    }),
    /No readable text/,
  );

  // Low-confidence OCR.
  await assert.rejects(
    extractImageText({
      text: "Unreliable text",
      confidence: 15,
    }),
    /No readable text/,
  );

  // Meaningless symbols.
  await assert.rejects(
    extractImageText({
      text: "!@#$%",
      confidence: 90,
    }),
    /No readable text/,
  );

  // Blank scanned PDF page.
  const blank = await extractImageText(
    { text: "", confidence: 0 },
    { allowEmpty: true },
  );

  assert.deepEqual(blank, {
    text: "",
    truncated: false,
  });
});
