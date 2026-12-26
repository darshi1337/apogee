import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";

import { requestCloudUploadConsent } from "../../ui/transcriptionConsentDialog.js";

function setup() {
  const html = readFileSync(
    new URL("../../ui/app.html", import.meta.url),
    "utf8",
  );

  const { document, window } = parseHTML(html);

  return {
    document,
    window,
    dialog: document.getElementById("transcriptionConsentDialog"),
    description: document.getElementById("transcriptionConsentDescription"),
    allow: document.getElementById("transcriptionConsentAllow"),
    cancel: document.getElementById("transcriptionConsentCancel"),
  };
}

test("consent dialog is hidden by default", () => {
  const { dialog } = setup();

  assert.equal(dialog.classList.contains("hidden"), true);
});

test("consent dialog has accessible labels", () => {
  const { dialog } = setup();

  assert.equal(dialog.getAttribute("role"), "dialog");
  assert.equal(dialog.getAttribute("aria-modal"), "true");

  const label = dialog.getAttribute("aria-labelledby");
  const description = dialog.getAttribute("aria-describedby");

  assert.ok(dialog.querySelector(`#${label}`));
  assert.ok(dialog.querySelector(`#${description}`));
});

test("dialog identifies the receiving provider", async () => {
  const mock = setup();

  const pending = requestCloudUploadConsent("openai", {
    root: mock.document,
  });

  assert.match(mock.description.textContent, /OpenAI/);
  assert.match(mock.description.textContent, /https:\/\/api\.openai\.com/);

  mock.cancel.click();

  assert.equal(await pending, false);
});

test("explicit approval grants upload consent", async () => {
  const mock = setup();

  const pending = requestCloudUploadConsent("openai", {
    root: mock.document,
  });

  mock.allow.click();

  assert.equal(await pending, true);
  assert.equal(mock.dialog.classList.contains("hidden"), true);
});

test("cancel denies upload consent", async () => {
  const mock = setup();

  const pending = requestCloudUploadConsent("groq", {
    root: mock.document,
  });

  assert.match(mock.description.textContent, /Groq/);

  mock.cancel.click();

  assert.equal(await pending, false);
});

test("aborted consent request is denied", async () => {
  const mock = setup();
  const controller = new AbortController();

  const pending = requestCloudUploadConsent("openai", {
    root: mock.document,
    signal: controller.signal,
  });

  controller.abort();

  assert.equal(await pending, false);
  assert.equal(mock.dialog.classList.contains("hidden"), true);
});

test("concurrent consent dialogs are rejected", async () => {
  const mock = setup();

  const first = requestCloudUploadConsent("openai", {
    root: mock.document,
  });

  const second = await requestCloudUploadConsent("groq", {
    root: mock.document,
  });

  assert.equal(second, false);

  mock.cancel.click();

  assert.equal(await first, false);
});

test("consent is requested separately for each upload", async () => {
  const mock = setup();

  const first = requestCloudUploadConsent("openai", {
    root: mock.document,
  });

  mock.allow.click();
  assert.equal(await first, true);

  const second = requestCloudUploadConsent("openai", {
    root: mock.document,
  });

  mock.cancel.click();
  assert.equal(await second, false);
});
