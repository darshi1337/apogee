import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createThemeController } from "../../ui/theme.js";

function createHarness(initiallyDark) {
  const classes = new Set();
  let listener;
  const root = {
    classList: {
      add: (value) => classes.add(value),
      contains: (value) => classes.has(value),
      toggle(value, enabled) {
        if (enabled) classes.add(value);
        else classes.delete(value);
      },
    },
  };
  const colorScheme = {
    matches: initiallyDark,
    addEventListener: (type, callback) => {
      assert.equal(type, "change");
      listener = callback;
    },
    change(matches) {
      this.matches = matches;
      listener();
    },
  };
  const frames = [];
  const controller = createThemeController(root, colorScheme, (callback) =>
    frames.push(callback),
  );
  return { classes, colorScheme, controller, frames };
}

function activeTheme(classes) {
  if (classes.has("theme-dark")) return "dark";
  if (classes.has("theme-light")) return "light";
  return null;
}

test("System starts with either OS preference and follows both change directions", () => {
  for (const initiallyDark of [false, true]) {
    const { classes, colorScheme, controller, frames } =
      createHarness(initiallyDark);
    controller.setPreference("system");

    assert.equal(activeTheme(classes), initiallyDark ? "dark" : "light");
    assert.equal(classes.has("theme-ready"), false);
    frames[0]();
    assert.equal(classes.has("theme-ready"), true);

    colorScheme.change(!initiallyDark);
    assert.equal(activeTheme(classes), initiallyDark ? "light" : "dark");
    colorScheme.change(initiallyDark);
    assert.equal(activeTheme(classes), initiallyDark ? "dark" : "light");
  }
});

test("manual Light and Dark ignore OS changes; returning to System follows them", () => {
  const { classes, colorScheme, controller } = createHarness(false);

  controller.setPreference("light");
  colorScheme.change(true);
  assert.equal(activeTheme(classes), "light");

  controller.setPreference("dark");
  colorScheme.change(false);
  assert.equal(activeTheme(classes), "dark");

  controller.setPreference("system");
  assert.equal(activeTheme(classes), "light");
  colorScheme.change(true);
  assert.equal(activeTheme(classes), "dark");
});

test("invalid preferences are rejected without changing the applied theme", () => {
  const { classes, controller, frames } = createHarness(false);

  controller.setPreference("light");
  assert.equal(activeTheme(classes), "light");

  for (const invalid of [
    "invalid",
    "",
    null,
    undefined,
    0,
    "LIGHT",
    "Dark",
    "SYSTEM",
  ]) {
    assert.throws(
      () => controller.setPreference(invalid),
      TypeError,
      `expected ${String(invalid)} to be rejected`,
    );
    assert.equal(activeTheme(classes), "light");
    assert.equal(frames.length, 1);
  }

  frames[0]();
  assert.equal(classes.has("theme-ready"), true);
});

test("theme-ready is scheduled once across repeated preference changes", () => {
  const { classes, controller, frames } = createHarness(true);

  controller.setPreference("light");
  controller.setPreference("dark");
  controller.setPreference("system");

  assert.equal(frames.length, 1);
  assert.equal(activeTheme(classes), "dark");
  assert.equal(classes.has("theme-ready"), false);

  frames[0]();
  assert.equal(classes.has("theme-ready"), true);

  controller.setPreference("light");
  controller.setPreference("dark");
  assert.equal(frames.length, 1);
});

test("theme transitions retain the existing reduced-motion override", async () => {
  const css = await readFile(
    new URL("../../ui/app.css", import.meta.url),
    "utf8",
  );
  assert.match(css, /color 180ms ease/);
  assert.match(css, /background-color 180ms ease/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /transition-duration:\s*0\.01ms !important/);
});

test("initial theme renders from prefers-color-scheme without hiding the page", async () => {
  const css = await readFile(
    new URL("../../ui/app.css", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(
    css,
    /html:not\(\.theme-ready\) body\s*\{[^}]*visibility:\s*hidden/s,
  );
  assert.match(css, /@media\s*\(prefers-color-scheme:\s*light\)/);
  assert.match(css, /:root:not\(\.theme-dark\):not\(\.theme-light\)/);
});
