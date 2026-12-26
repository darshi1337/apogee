import { UserFacingError } from "../util/userError.js";
import { MAX_EXTRACTED_TEXT_CHARS, truncateWithNote } from "./fileLimits.js";

export async function extractImageText(
  image,
  { maxChars = MAX_EXTRACTED_TEXT_CHARS, allowEmpty = false } = {},
) {
  let worker;

  try {
    const { createWorker } = await import("tesseract.js");

    worker = await createWorker("eng", 1, {
      workerPath: chrome.runtime.getURL("assets/ocr/worker.min.js"),
      corePath: chrome.runtime.getURL("assets/ocr/core"),
      langPath: chrome.runtime.getURL("assets/ocr/lang"),
      workerBlobURL: false,
      cacheMethod: "none",
    });

    const { data } = await worker.recognize(image);

    const text = (data.text || "").trim();

    if (!/[\p{L}\p{N}]/u.test(text) || data.confidence < 40) {
      if (allowEmpty) {
        return { text: "", truncated: false };
      }

      throw new UserFacingError("No readable text was found in this image.");
    }

    return truncateWithNote(text, maxChars, "OCR");
  } catch (err) {
    if (err instanceof UserFacingError) {
      throw err;
    }

    throw new UserFacingError("Could not extract text using local OCR.");
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

export async function extractScannedPdfPage(page) {
  const original = page.getViewport({ scale: 1 });

  const scale = Math.min(
    2,
    4096 / original.width,
    4096 / original.height,
    Math.sqrt(8000000 / (original.width * original.height)),
  );

  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  try {
    const context = canvas.getContext("2d");

    if (!context) {
      throw new UserFacingError("Could not prepare the PDF page for OCR.");
    }
    // Print intent avoids animation-frame scheduling in hidden offscreen documents.
    const renderTask = page.render({
      canvas,
      canvasContext: context,
      viewport,
      intent: "print",
    });

    await renderTask.promise;

    await renderTask.promise;

    const result = await extractImageText(canvas, {
      allowEmpty: true,
    });

    return result.text;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
export async function extractUploadedImageText(file, options = {}) {
  let bitmap;
  let canvas;

  try {
    bitmap = await createImageBitmap(file);

    const scale = Math.min(
      1,
      4096 / bitmap.width,
      4096 / bitmap.height,
      Math.sqrt(8000000 / (bitmap.width * bitmap.height)),
    );

    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
    canvas.height = Math.max(1, Math.floor(bitmap.height * scale));

    const context = canvas.getContext("2d");

    if (!context) {
      throw new UserFacingError("Could not prepare the image for OCR.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    return await extractImageText(canvas, options);
  } catch (err) {
    if (err instanceof UserFacingError) {
      throw err;
    }

    throw new UserFacingError("Could not read this image.");
  } finally {
    bitmap?.close();

    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
export async function extractPdfWithOcr(pdfBase64) {
  const { extractPdfTextFromBytes } = await import("./pdfExtract.js");

  const bytes = Uint8Array.from(atob(pdfBase64), (char) => char.charCodeAt(0));

  const result = await extractPdfTextFromBytes(bytes, {
    maxChars: MAX_EXTRACTED_TEXT_CHARS,
    label: "PDF",
    ocrPage: extractScannedPdfPage,
  });

  if (!result.text.trim()) {
    throw new UserFacingError("No readable text was found in this PDF.");
  }

  return result.text;
}
