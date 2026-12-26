import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createExportDialog } from "../../ui/exportDialog.js";
import { formatSummariesBulkAsJSON } from "../../lib/util/exportFormat.js";

const html = readFileSync(
  new URL("../../ui/app.html", import.meta.url),
  "utf8",
);

const item = (title, summary = "body") => ({
  title,
  url: "",
  model: "m",
  format: "bullets",
  language: "en",
  summary,
  suggestedQuestions: [],
  label: title,
});

function setup({ deliver } = {}) {
  const { document, window } = parseHTML(html);
  const dialog = document.getElementById("exportDialog");
  const $ = (id) => document.getElementById(id);
  // linkedom has no focus management.
  let active = document.body;
  Object.defineProperty(document, "activeElement", { get: () => active });
  for (const el of document.querySelectorAll("button, select, input")) {
    el.focus = () => (active = el);
  }
  const files = [];
  const said = [];
  const controller = createExportDialog({
    dialog,
    t: (key) => key,
    announce: (message) => said.push(message),
    deliver: deliver || ((file) => files.push(file)),
    now: () => new Date("2026-01-02T03:04:05Z"),
  });
  const fire = (target, type, props = {}) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, props);
    target.dispatchEvent(event);
    return event;
  };
  return {
    $,
    dialog,
    controller,
    files,
    said,
    fire,
    boxes: () => [...$("exportSavedList").querySelectorAll("input")],
    isOpen: () => !dialog.classList.contains("hidden"),
    get active() {
      return active;
    },
    tick(id, value) {
      $(id).checked = value;
      fire($(id), "change");
    },
    choose(format) {
      for (const option of $("exportFormat").querySelectorAll("option")) {
        option.removeAttribute("selected");
        if (option.getAttribute("value") === format) {
          option.setAttribute("selected", "");
        }
      }
    },
    async submit() {
      fire($("exportForm"), "submit");
      await new Promise(setImmediate);
    },
  };
}

test("opens on the format list and closes by cancel, Escape or backdrop", async () => {
  const app = setup();
  const opener = app.$("exportBtn");
  const load = async () => ({ items: [item("A")], rows: [] });
  const closers = [
    () => app.fire(app.$("exportCancel"), "click"),
    () => {
      const event = app.fire(app.dialog, "keydown", { key: "Escape" });
      assert.ok(event.defaultPrevented, "Escape must not close the popup");
    },
    () => app.fire(app.dialog, "click"),
  ];
  for (const close of closers) {
    opener.focus();
    await app.controller.open({ load });
    assert.ok(app.isOpen());
    assert.strictEqual(app.active, app.$("exportFormat"));
    close();
    assert.ok(!app.isOpen());
    assert.strictEqual(app.active, opener);
  }
});

test("Tab wraps inside the dialog and skips hidden controls", async () => {
  const app = setup();
  await app.controller.open({
    load: async () => ({ items: [item("A")], rows: [] }),
  });
  app.$("exportSubmit").focus();
  app.fire(app.dialog, "keydown", { key: "Tab" });
  assert.strictEqual(app.active, app.$("exportFormat"));
  app.fire(app.dialog, "keydown", { key: "Tab", shiftKey: true });
  assert.strictEqual(app.active, app.$("exportSubmit"));
});

test("without a transcript the choice is disabled and no options show", async () => {
  const app = setup();
  await app.controller.open({
    load: async () => ({ items: [item("A")], rows: [] }),
  });
  assert.strictEqual(app.$("exportContentTranscript").disabled, true);
  assert.strictEqual(app.$("exportNoTranscript").hidden, false);
  assert.strictEqual(app.$("exportContentGroup").hidden, false);
  assert.strictEqual(app.$("exportSaved").hidden, true);
  assert.strictEqual(app.$("exportTimestampsRow").hidden, true);
  assert.strictEqual(app.$("exportSpeakersRow").hidden, true);
  assert.strictEqual(app.$("exportSubmit").disabled, false);
});

test("options follow the chosen content and reach the file", async () => {
  const app = setup();
  const rows = [{ start: "0:05", speaker: "Ada", text: "Hello" }];
  await app.controller.open({
    load: async () => ({ items: [item("Show: 1", "no markers")], rows }),
  });
  assert.strictEqual(app.$("exportContentTranscript").disabled, false);
  assert.strictEqual(app.$("exportNoTranscript").hidden, true);
  assert.strictEqual(app.$("exportTimestampsRow").hidden, true);

  app.$("exportContentSummary").checked = false;
  app.tick("exportContentTranscript", true);
  assert.strictEqual(app.$("exportTimestampsRow").hidden, false);
  assert.strictEqual(app.$("exportSpeakersRow").hidden, false);

  app.tick("exportSpeakers", false);
  app.choose("csv");
  await app.submit();
  assert.strictEqual(app.files[0].filename, "Show 1.csv");
  assert.strictEqual(
    app.files[0].text,
    '\uFEFF"start","text"\r\n"00:00:05","Hello"\r\n',
  );
  assert.ok(!app.isOpen());
  assert.deepStrictEqual(app.said, ["exportDone"]);
});

test("saved summaries export as any subset of one combined file", async () => {
  const app = setup();
  const items = [item("A", "[0:05] one"), item("B"), item("C")];
  await app.controller.open({ batch: true, load: async () => ({ items }) });
  assert.strictEqual(app.$("exportSaved").hidden, false);
  assert.strictEqual(app.$("exportContentGroup").hidden, true);
  assert.strictEqual(app.$("exportTimestampsRow").hidden, false);
  assert.deepStrictEqual(
    app.boxes().map((box) => box.checked),
    [true, true, true],
  );

  app.tick("exportSelectAll", false);
  assert.strictEqual(app.$("exportSubmit").disabled, true);
  await app.submit();
  assert.strictEqual(app.files.length, 0);

  app.tick("exportSelectAll", true);
  app.boxes()[1].checked = false;
  app.fire(app.boxes()[1], "change");
  assert.strictEqual(app.$("exportSelectAll").checked, false);
  assert.strictEqual(app.$("exportSelectAll").indeterminate, true);

  app.choose("json");
  await app.submit();
  assert.strictEqual(app.files[0].filename, "apogee-summaries.json");
  assert.strictEqual(
    app.files[0].text,
    formatSummariesBulkAsJSON([items[0], items[2]]),
  );
});

test("a failed export stays open with an alert and can be retried", async () => {
  let fail = true;
  const app = setup({
    deliver: () => {
      if (fail) throw new Error("disk");
    },
  });
  const { error } = console;
  console.error = () => {};
  try {
    await app.controller.open({
      load: async () => ({ items: [item("A")], rows: [] }),
    });
    await app.submit();
    assert.ok(app.isOpen());
    assert.strictEqual(app.$("exportError").getAttribute("role"), "alert");
    assert.strictEqual(app.$("exportError").hidden, false);
    assert.strictEqual(app.$("exportError").textContent, "exportFailed");
    assert.strictEqual(app.$("exportSubmit").disabled, false);
    fail = false;
    await app.submit();
    assert.ok(!app.isOpen());

    await app.controller.open({
      load: async () => {
        throw new Error("storage");
      },
    });
    assert.strictEqual(app.$("exportError").textContent, "exportFailed");
    assert.strictEqual(app.$("exportSubmit").disabled, true);

    await app.controller.open({
      batch: true,
      load: async () => ({ items: [] }),
    });
    assert.strictEqual(app.$("exportError").textContent, "exportNothing");
    assert.strictEqual(app.$("exportSubmit").disabled, true);
  } finally {
    console.error = error;
  }
});

test("a load that finishes after the dialog was reopened is dropped", async () => {
  const app = setup();
  let resolveFirst;
  const first = app.controller.open({
    batch: true,
    load: () => new Promise((resolve) => (resolveFirst = resolve)),
  });
  app.fire(app.$("exportCancel"), "click");
  await app.controller.open({
    batch: true,
    load: async () => ({ items: [item("B")] }),
  });
  resolveFirst({ items: [item("A"), item("A2")] });
  await first;
  assert.strictEqual(app.boxes().length, 1);
});
