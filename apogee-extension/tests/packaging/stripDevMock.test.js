import test from "node:test";
import assert from "node:assert";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build, loadConfigFromFile } from "vite";

const extensionDir = fileURLToPath(new URL("../..", import.meta.url));

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function walkFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(dir, entry.name);
    return entry.isDirectory() ? walkFiles(fullPath) : [fullPath];
  });
}

async function loadBuildConfig() {
  const loaded = await loadConfigFromFile(
    { command: "build", mode: "firefox" },
    resolve(extensionDir, "vite.config.js"),
    extensionDir,
    "silent",
    undefined,
    "bundle",
  );
  assert.ok(loaded, "vite.config.js must load");
  return loaded.config;
}

function stripDevMockPlugin(config) {
  const plugin = config.plugins.find(
    (candidate) => candidate?.name === "strip-dev-mock",
  );
  assert.ok(
    plugin,
    "vite.config.js must register the strip-dev-mock build plugin",
  );
  return plugin;
}

test("production build excludes the dev mock from the packaged UI (#725)", async (t) => {
  const outDir = tempDir(t, "apogee-mock-build-");
  const config = await loadBuildConfig();

  await build({
    configFile: false,
    root: extensionDir,
    base: config.base,
    define: config.define,
    build: {
      ...config.build,
      outDir,
      emptyOutDir: true,
      rollupOptions: {
        ...config.build.rollupOptions,
        input: resolve(extensionDir, "ui/app.js"),
        output: {
          ...config.build.rollupOptions.output,
          entryFileNames: "app.js",
        },
      },
    },
    plugins: [stripDevMockPlugin(config)],
    logLevel: "silent",
  });

  const outputs = walkFiles(outDir);
  assert.ok(
    outputs.some((file) => file.endsWith("app.js")),
    "build must emit the packaged app entry",
  );

  const leaked = outputs.filter((file) => {
    const code = readFileSync(file, "utf8");
    return code.includes("This is mock content") || code.includes("mock.js");
  });
  assert.deepStrictEqual(
    leaked,
    [],
    `dev mock leaked into packaged output: ${leaked.join(", ")}`,
  );
});

test("production build fails closed when the mock guard cannot be stripped (#725)", async (t) => {
  const fixtureDir = tempDir(t, "apogee-mock-guard-");
  const uiDir = join(fixtureDir, "ui");
  mkdirSync(uiDir, { recursive: true });
  writeFileSync(
    join(uiDir, "app.js"),
    'import "./mock.js";\nconsole.log("guard removed");\n',
  );
  writeFileSync(
    join(uiDir, "mock.js"),
    'console.log("This is mock content of the active page");\n',
  );

  const config = await loadBuildConfig();
  await assert.rejects(
    build({
      configFile: false,
      root: fixtureDir,
      build: {
        outDir: join(fixtureDir, "dist"),
        emptyOutDir: true,
        minify: false,
        rollupOptions: {
          input: join(uiDir, "app.js"),
        },
      },
      plugins: [stripDevMockPlugin(config)],
      logLevel: "silent",
    }),
    /strip-dev-mock: mock\.js import guard not found/,
  );
});
