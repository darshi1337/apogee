import test from "node:test";
import assert from "node:assert";
import { parseHTML } from "linkedom";
import { openPrintTab, showPrintPage } from "../../ui/printHandoff.js";
import { formatExportAsHtml } from "../../lib/util/exportHtml.js";

const ID = "apogee";
const URL_ = "chrome-extension://apogee/ui/print.html";

// Both ends of runtime messaging, plus the tab calls, in one object.
function fakeBrowser() {
  const listeners = new Set();
  const log = [];
  const sender = { id: ID, url: URL_ };
  const send = (message, from) =>
    new Promise((resolve) => {
      for (const listener of listeners) listener(message, from, resolve);
      resolve(undefined);
    });
  const browser = {
    log,
    listeners,
    send,
    onCreate: () => {},
    api: {
      runtime: {
        id: ID,
        getURL: (path) => `chrome-extension://apogee/${path}`,
        onMessage: {
          addListener: (fn) => listeners.add(fn),
          removeListener: (fn) => listeners.delete(fn),
        },
        sendMessage: (message) => send(message, sender),
      },
      tabs: {
        create: async (options) => {
          log.push(["create", options]);
          return browser.onCreate();
        },
        getCurrent: async () => ({ id: 7, windowId: 2 }),
        update: async (...args) => log.push(["activate", ...args]),
      },
      windows: { update: async (...args) => log.push(["focus", ...args]) },
    },
  };
  return browser;
}

function printWindow(log) {
  const { document, window } = parseHTML(
    "<!doctype html><html><head></head><body></body></html>",
  );
  return {
    document,
    DOMParser: window.DOMParser,
    CSSStyleSheet: class {
      replaceSync(css) {
        this.css = css;
      }
    },
    print: () => log.push(["print", document.body.textContent.trim()]),
  };
}

const t = (key) => key;
const html = formatExportAsHtml({
  title: "Secret title",
  items: [{ title: "Secret title", language: "ar", summary: "مرحبا" }],
});

test("the print tab gets the document in the background, then shows and prints it", async () => {
  const browser = fakeBrowser();
  const page = printWindow(browser.log);
  let shown;
  browser.onCreate = () => {
    shown = showPrintPage({ api: browser.api, window: page, t });
  };
  await openPrintTab(browser.api, html);
  await shown;

  assert.deepStrictEqual(browser.log[0], [
    "create",
    { url: URL_, active: false },
  ]);
  assert.deepStrictEqual(
    browser.log.map(([step]) => step),
    ["create", "activate", "focus", "print"],
  );
  assert.match(browser.log.at(-1)[1], /Secret title[\s\S]*مرحبا/);
  assert.strictEqual(page.document.title, "exportPrintTitle");
  assert.strictEqual(page.document.documentElement.getAttribute("dir"), "rtl");
  assert.strictEqual(page.document.documentElement.getAttribute("lang"), "ar");
  assert.match(page.document.adoptedStyleSheets[0].css, /@page/);
  assert.strictEqual(browser.listeners.size, 0);
});

test("only Apogee's own print page is answered", async () => {
  const browser = fakeBrowser();
  const ready = { target: "export-print", action: "print-ready" };
  const answers = [];
  browser.onCreate = async () => {
    for (const from of [
      { id: "other", url: URL_ },
      { id: ID, url: "chrome-extension://apogee/ui/app.html" },
    ]) {
      answers.push(await browser.send(ready, from));
    }
    answers.push(await browser.send(ready, { id: ID, url: URL_ }));
  };
  await openPrintTab(browser.api, html);
  assert.deepStrictEqual(answers, [undefined, undefined, { html }]);
});

test("a silent print tab fails the export and drops the listener", async () => {
  const browser = fakeBrowser();
  await assert.rejects(
    openPrintTab(browser.api, html, { timeoutMs: 5 }),
    /did not answer/,
  );
  assert.strictEqual(browser.listeners.size, 0);
});

test("a reloaded print tab says there is nothing to print", async () => {
  const browser = fakeBrowser();
  const page = printWindow(browser.log);
  await showPrintPage({ api: browser.api, window: page, t });
  assert.strictEqual(page.document.body.textContent, "exportPrintEmpty");
  assert.deepStrictEqual(browser.log, []);
});
