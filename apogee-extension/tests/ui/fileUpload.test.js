import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseHTML } from "linkedom";
import {
  assertUploadOk,
  assertUploadSizeOk,
  readTextHead,
  UPLOAD_MIME_TYPES,
  MEDIA_MIME_TYPES,
  MAX_EXTRACTED_TEXT_CHARS,
  uploadExtension,
} from "../../lib/extract/fileLimits.js";
import * as documentExtract from "../../lib/extract/documentExtract.js";
import { toUserMessage, UserFacingError } from "../../lib/util/userError.js";
import { t } from "../../lib/util/i18n.js";

const appCode = readFileSync(
  new URL("../../ui/app.js", import.meta.url),
  "utf8",
);
const appHtml = readFileSync(
  new URL("../../ui/app.html", import.meta.url),
  "utf8",
);
const uploadCode = appCode
  .slice(
    appCode.indexOf(
      'const fileUploadInput = document.getElementById("fileUploadInput");',
    ),
    appCode.indexOf('sendBtn?.addEventListener("click"'),
  )
  // Renamed so the harness's transcribeMediaInput is the one that gets called.
  .replace("function transcribeMediaInput(", "function realTranscribeInput(")
  // A vm script cannot import(), so the harness hands the real module over.
  .replace(
    'await import("../lib/extract/documentExtract.js")',
    "documentExtract",
  );

function uploadHarness({ summarize, transcribe, onView } = {}) {
  const handlers = {};
  const notices = [];
  const summaries = [];
  const copies = [];
  const summaryText = { textContent: "" };
  let pickCopy;
  const errorClasses = new Set(["hidden"]);
  const error = {
    textContent: "",
    classList: {
      add: (name) => errorClasses.add(name),
      remove: (name) => errorClasses.delete(name),
      contains: (name) => errorClasses.has(name),
      toggle: (name, force) => {
        if (force) errorClasses.add(name);
        else errorClasses.delete(name);
      },
    },
  };
  const input = {
    value: "selected-file",
    click: () => {},
    addEventListener: (type, handler) => {
      handlers[type] = handler;
    },
  };
  const home = {
    addEventListener: (type, handler) => {
      handlers[type] = handler;
    },
  };
  const copyButton = {
    addEventListener: (_type, handler) => {
      pickCopy = handler;
    },
  };
  runInNewContext(uploadCode, {
    document: {
      getElementById: (id) =>
        ({
          fileUploadInput: input,
          fileUploadError: error,
          homeView: home,
          copyFileTextBtn: copyButton,
        })[id],
      querySelector: () => null,
    },
    summaryText,
    documentExtract,
    MAX_EXTRACTED_TEXT_CHARS,
    AbortController,
    activeTranscriptionController: null,
    cancelSummarizeBtn: {
      textContent: "",
      disabled: false,
      classList: { add: () => {}, remove: () => {} },
    },
    showSummarizingContext: () => {},
    resummarizeBtn: null,
    exportBtn: null,
    copyMarkdownBtn: {},
    setSummaryCopyButtonsVisible: () => {},
    setTimeSavedBadgeLabel: () => {},
    copyToClipboard: async (text) => {
      copies.push(text);
      return true;
    },
    assertUploadOk,
    assertUploadSizeOk,
    readTextHead,
    MEDIA_MIME_TYPES,
    uploadExtension,
    transcribeMediaInput:
      transcribe ??
      (async () => {
        throw new Error(
          "Media transcription is not part of this text-upload harness.",
        );
      }),
    toUserMessage,
    UserFacingError,
    t,
    renderError: (target, message) => {
      target.textContent = message;
    },
    announce: (message) => notices.push(message),
    showOnlyView: (view) => onView?.(view),
    summarizeCustomContent:
      summarize ?? (async (name, text) => summaries.push({ name, text })),
    console: { error: () => {} },
  });
  return {
    input,
    notices,
    summaries,
    copies,
    summaryText,
    error,
    chooseCopy: () => pickCopy(),
    upload: async (method, file) => {
      if (method === "change") {
        await handlers.change({ target: { files: [file] } });
      } else {
        let prevented = false;
        await handlers.drop({
          dataTransfer: { files: [file] },
          preventDefault: () => {
            prevented = true;
          },
        });
        assert.equal(prevented, true);
      }
    },
  };
}

test("file picker accept list matches the upload type gate (#472)", () => {
  const { document } = parseHTML(appHtml);
  const accept = document
    .getElementById("fileUploadInput")
    ?.getAttribute("accept");
  const pickerExtensions = (accept || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .sort();
  const uploadGateExtensions = [
    ...Object.keys(UPLOAD_MIME_TYPES),
    ...Object.keys(MEDIA_MIME_TYPES),
  ].sort();
  assert.deepEqual(pickerExtensions, uploadGateExtensions);
});

for (const method of ["change", "drop"]) {
  test(`${method} rejects unsupported uploads before reading any bytes (#472)`, async () => {
    for (const [name, type] of [
      ["image.gif", "image/gif"],
      ["image.svg", "image/svg+xml"],
      ["archive.zip", ""],
      ["fake.txt", "image/png"],
      ["fake.pdf", "image/png"],
      ["fake.docx", "image/png"],
      ["fake.png", "application/pdf"],
      ["fake.jpg", "text/plain"],
      ["fake.webp", "application/zip"],
    ]) {
      const harness = uploadHarness();
      let reads = 0;
      const read = () => {
        reads += 1;
        return "binary junk";
      };
      await harness.upload(method, {
        name,
        type,
        size: 4,
        text: read,
        arrayBuffer: read,
        stream: read,
      });
      assert.equal(reads, 0, name);
      assert.equal(harness.summaries.length, 0, name);
      assert.equal(harness.error.classList.contains("hidden"), false);
      assert.match(harness.error.textContent, /^Unsupported file type\./);
      assert.match(harness.error.textContent, /PDF, DOCX, TXT, Markdown/);
      assert.equal(harness.input.value, "");
    }
  });

  test(`${method} still summarizes a supported text upload (#472)`, async () => {
    const harness = uploadHarness();
    await harness.upload(method, new File(["junk"], "archive.zip"));
    await harness.upload(method, new File(["  readable text  "], "NOTES.TXT"));
    assert.deepEqual(harness.summaries, [
      { name: "NOTES.TXT", text: "readable text" },
    ]);
    assert.deepEqual(harness.notices, []);
    assert.equal(harness.error.textContent, "");
    assert.equal(harness.error.classList.contains("hidden"), true);
    assert.equal(harness.input.value, "");
  });
}

for (const method of ["change", "drop"]) {
  test(`${method} never shows a raw library error in the file note`, async () => {
    const harness = uploadHarness({
      summarize: async () => {
        throw new Error("EIO: i/o error, read at 0x7f3a (pdfium)");
      },
    });
    await harness.upload(method, new File(["hello"], "notes.txt"));
    assert.equal(harness.error.classList.contains("hidden"), false);
    assert.doesNotMatch(harness.error.textContent, /EIO|0x7f3a|Failed to read/);
    assert.ok(harness.error.textContent.length > 0);
  });
}

const transcribed = async () => ({ transcript: "spoken words" });

test("transcription progress is on screen while it runs (#916)", async () => {
  const views = [];
  let viewDuringTranscription;
  const harness = uploadHarness({
    onView: (view) => views.push(view),
    transcribe: async () => {
      viewDuringTranscription = views.at(-1);
      return transcribed();
    },
  });
  await harness.upload("change", new File(["x"], "talk.flac"));
  assert.equal(viewDuringTranscription, "summaryView");
});

test("an uploaded media file is summarized exactly once (#916)", async () => {
  const harness = uploadHarness({ transcribe: transcribed });
  await harness.upload("change", new File(["x"], "talk.flac"));
  assert.deepEqual(harness.summaries, [
    { name: "talk.flac", text: "spoken words" },
  ]);
  assert.deepEqual(harness.copies, []);
  assert.equal(harness.error.textContent, "");
});

test("copying text from a media file yields the transcript without summarizing (#916)", async () => {
  const harness = uploadHarness({ transcribe: transcribed });
  harness.chooseCopy();
  await harness.upload("change", new File(["x"], "talk.flac"));
  assert.deepEqual(harness.summaries, []);
  assert.deepEqual(harness.copies, ["spoken words"]);
  assert.equal(harness.summaryText.textContent, "spoken words");
});

for (const method of ["change", "drop"]) {
  test(`${method} summarizes the text of each new document type (#916)`, async () => {
    const table =
      "Table: 1 rows, 2 columns.\n| a | b |\n| --- | --- |\n| 1 | 2 |";
    for (const [name, content, expected] of [
      ["memo.rtf", "{\\rtf1 hello {\\b there}}", "hello there"],
      ["post.mdx", "import a from 'b'\n\n<b>hello</b>", "hello"],
      ["paper.tex", "\\emph{hello} % not this", "hello"],
      ["rows.csv", "a,b\n1,2\n", table],
      ["rows.tsv", "a\tb\n1\t2\n", table],
    ]) {
      const harness = uploadHarness();
      await harness.upload(method, new File([content], name));
      assert.equal(harness.error.textContent, "", name);
      assert.equal(harness.summaries.length, 1, name);
      assert.equal(harness.summaries[0].name, name);
      assert.equal(harness.summaries[0].text, expected);
    }
  });
}

test("a damaged or empty document shows its own message and no summary (#916)", async () => {
  for (const [name, content, message] of [
    ["memo.rtf", "not rtf", "This is not a valid RTF file."],
    ["memo.odt", "not a zip", /ODT/],
    ["rows.csv", ",,\n", t("fileHasNoText")],
  ]) {
    const harness = uploadHarness();
    await harness.upload("change", new File([content], name));
    if (message instanceof RegExp) {
      assert.match(harness.error.textContent, message);
    } else {
      assert.equal(harness.error.textContent, message, name);
    }
    assert.equal(harness.summaries.length, 0, name);
  }
});

test("a truncated document is announced once (#916)", async () => {
  const harness = uploadHarness();
  await harness.upload(
    "change",
    new File([`a,b\n${"1,2\n".repeat(40000)}`], "big.csv"),
  );
  assert.equal(harness.notices.length, 1);
  assert.equal(
    harness.notices[0],
    t("fileTextTruncated", [String(MAX_EXTRACTED_TEXT_CHARS)]),
  );
  assert.match(harness.summaries[0].text, /table truncated: first \d+/);
});

test("Copy stays Copy when an earlier upload finishes during the file picker", async () => {
  let finish;
  const harness = uploadHarness({
    transcribe: () => new Promise((resolve) => (finish = resolve)),
  });
  const earlier = harness.upload("change", new File(["audio"], "talk.mp3"));
  harness.chooseCopy();
  finish({ transcript: "spoken words" });
  await earlier;
  await harness.upload("change", new File(["private notes"], "notes.txt"));
  assert.deepEqual(harness.copies, ["private notes"]);
  assert.deepEqual(
    harness.summaries.map((summary) => summary.name),
    ["talk.mp3"],
  );
});
