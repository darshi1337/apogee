import test from "node:test";
import assert from "node:assert";
import {
  renderCustomExtractorsSettings,
  wireCustomExtractorsSettings,
} from "../../ui/customExtractors.js";

function makeInput(initial = "") {
  return {
    value: initial,
    listeners: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
  };
}

function makeButton() {
  return {
    listeners: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    click() {
      return this.listeners.click?.();
    },
  };
}

function makeStatusEl() {
  const classes = new Set();
  return {
    textContent: "",
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
  };
}

test("renderCustomExtractorsSettings populates JSON and count", () => {
  const input = makeInput();
  const countEl = { textContent: "" };
  const statusEl = makeStatusEl();

  renderCustomExtractorsSettings(
    [{ name: "Docs", hosts: ["example.com"], contentSelector: "main" }],
    { input, countEl, statusEl },
  );

  assert.match(input.value, /"name": "Docs"/);
  assert.match(countEl.textContent, /\/ 32768$/);
  assert.strictEqual(statusEl.textContent, "1 extractor(s) active.");
  assert.strictEqual(statusEl.classList.contains("error"), false);
});

test("wireCustomExtractorsSettings validates on save and rejects invalid JSON without saving", async () => {
  const input = makeInput('{"not":"an array"}');
  const saveBtn = makeButton();
  const clearBtn = makeButton();
  const statusEl = makeStatusEl();
  const countEl = { textContent: "" };
  const saved = [];

  wireCustomExtractorsSettings({
    input,
    saveBtn,
    clearBtn,
    statusEl,
    countEl,
    saveSettings: async (partial) => saved.push(partial),
  });

  await saveBtn.click();
  assert.strictEqual(saved.length, 0);
  assert.strictEqual(statusEl.classList.contains("error"), true);
  assert.match(statusEl.textContent, /array/i);

  input.value = JSON.stringify([
    { name: "Docs", hosts: ["example.com"], contentSelector: "main" },
  ]);
  await saveBtn.click();
  assert.strictEqual(saved.length, 1);
  assert.strictEqual(saved[0].customExtractors.length, 1);
  assert.strictEqual(statusEl.classList.contains("error"), false);
  assert.strictEqual(statusEl.textContent, "Saved 1 custom extractor(s).");

  await clearBtn.click();
  assert.strictEqual(saved.length, 2);
  assert.deepStrictEqual(saved[1], { customExtractors: [] });
  assert.strictEqual(input.value, "");
  assert.strictEqual(statusEl.textContent, "Cleared custom extractors.");
});
