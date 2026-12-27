import { defineConfig } from "vite";
import { resolve } from "path";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { ensureModelLibs } from "./scripts/model-libs.mjs";

function copyStaticPlugin(targetBrowser) {
  return {
    name: "copy-static",
    closeBundle(error) {
      if (error) return;
      const dist = resolve(__dirname, `dist/${targetBrowser}`);

      const manifestPath = resolve(__dirname, "manifest.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));

      if (targetBrowser === "firefox") {
        manifest.permissions = manifest.permissions.filter(
          (p) => p !== "offscreen" && p !== "sidePanel",
        );
        manifest.content_security_policy = {
          // Browsers reject bracketed IPv6 literals in CSP host sources (for
          // example http://[::1]:*) and log a warning while ignoring the entry,
          // so loopback stays on 127.0.0.1 and localhost here.
          extension_pages:
            "script-src 'self' 'wasm-unsafe-eval'; default-src 'self'; connect-src 'self' http: https: http://127.0.0.1:* http://localhost:* https://huggingface.co https://*.huggingface.co https://*.hf.co https://sponsor.ajay.app https://r.jina.ai https://api.bilibili.com https://*.hdslb.com https://public.api.bsky.app https://openrouter.ai https://opencode.ai; img-src 'self' data:; font-src 'self'; style-src 'self'",
        };
        if (manifest.background) {
          delete manifest.background.service_worker;
        }
        delete manifest.side_panel;
        delete manifest.minimum_chrome_version;
        manifest.sidebar_action = {
          default_title: "Apogee",
          default_panel: "ui/app.html?surface=side-panel",
          default_icon: "assets/icon.png",
        };
      } else {
        if (manifest.background) {
          delete manifest.background.scripts;
        }
      }

      writeFileSync(
        resolve(dist, "manifest.json"),
        JSON.stringify(manifest, null, 2),
      );

      cpSync(resolve(__dirname, "assets"), resolve(dist, "assets"), {
        recursive: true,
      });

      // content/highlight.js is a bundled Vite entry (it imports the
      // passage matcher from lib/), so skip the raw source file here and
      // keep the bundled output that already landed at dist/content/.
      cpSync(resolve(__dirname, "content"), resolve(dist, "content"), {
        recursive: true,
        filter: (src) =>
          !src.replace(/\\/g, "/").endsWith("content/highlight.js"),
      });

      cpSync(resolve(__dirname, "_locales"), resolve(dist, "_locales"), {
        recursive: true,
      });
    },
  };
}
function bundleOcrAssetsPlugin(targetBrowser) {
  return {
    name: "bundle-ocr-assets",
    closeBundle(error) {
      if (error) return;
      const dist = resolve(__dirname, `dist/${targetBrowser}/assets/ocr`);

      mkdirSync(dist, { recursive: true });

      cpSync(
        resolve(__dirname, "node_modules/tesseract.js/dist/worker.min.js"),
        resolve(dist, "worker.min.js"),
      );

      const coreSource = resolve(__dirname, "node_modules/tesseract.js-core");

      const coreDest = resolve(dist, "core");

      mkdirSync(coreDest, { recursive: true });

      // Bundle only the LSTM variants required by local OCR.
      for (const variant of [
        "tesseract-core-lstm",
        "tesseract-core-simd-lstm",
        "tesseract-core-relaxedsimd-lstm",
      ]) {
        for (const extension of [".js", ".wasm", ".wasm.js"]) {
          cpSync(
            resolve(coreSource, variant + extension),
            resolve(coreDest, variant + extension),
          );
        }
      }

      cpSync(resolve(coreSource, "LICENSE"), resolve(coreDest, "LICENSE"));

      cpSync(
        resolve(__dirname, "node_modules/tesseract.js/LICENSE.md"),
        resolve(dist, "TESSERACT-LICENSE.md"),
      );

      cpSync(
        resolve(
          __dirname,
          "node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt",
        ),
        resolve(dist, "worker.min.js.LICENSE.txt"),
      );

      cpSync(
        resolve(
          __dirname,
          "node_modules/@tesseract.js-data/eng/4.0.0_best_int",
        ),
        resolve(dist, "lang"),
        { recursive: true },
      );
    },
  };
}
function bundleModelLibsPlugin(targetBrowser) {
  let libs = [];
  return {
    name: "bundle-webllm-model-libs",
    async buildStart() {
      if (targetBrowser !== "chrome") return;
      libs = await ensureModelLibs();
    },
    closeBundle(error) {
      if (error || targetBrowser !== "chrome") return;
      for (const { file, path } of libs) {
        cpSync(
          path,
          resolve(__dirname, `dist/chrome/assets/model-libs/${file}`),
        );
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  // Vite modes keep the build portable on Windows, where inline
  // `TARGET_BROWSER=chrome` environment prefixes do not run in cmd or
  // PowerShell. `vite build` defaults to `production`, so treat anything
  // other than an explicit Firefox mode as Chrome.
  const targetBrowser = mode === "firefox" ? "firefox" : "chrome";
  const isFirefox = targetBrowser === "firefox";

  const input = {
    app: resolve(__dirname, "ui/app.html"),
    // Opened by the export dialog for PDF.
    print: resolve(__dirname, "ui/print.html"),
    "background/service-worker": resolve(
      __dirname,
      "background/service-worker.js",
    ),
    // Bundled so content/highlight.js can import the passage matcher from
    // lib/ instead of duplicating it; output lands at content/highlight.js,
    // the same path ui/app.js injects via chrome.scripting.executeScript.
    "content/highlight": resolve(__dirname, "content/highlight.js"),
    "pdf.worker": resolve(
      __dirname,
      "node_modules/pdfjs-dist/build/pdf.worker.mjs",
    ),
  };

  if (!isFirefox) {
    input["offscreen/offscreen"] = resolve(
      __dirname,
      "offscreen/offscreen.html",
    );
  }

  return {
    base: "./",
    define: {
      "process.env.TARGET_BROWSER": JSON.stringify(targetBrowser),
    },
    build: {
      outDir: `dist/${targetBrowser}`,
      emptyOutDir: true,
      minify: false,
      modulePreload: false,
      target: "es2022",
      rollupOptions: {
        input,
        output: {
          entryFileNames: "[name].js",
          chunkFileNames: "chunks/[name]-[hash].js",
          assetFileNames: (assetInfo) => {
            const name = assetInfo.names?.[0] ?? assetInfo.name;
            if (name?.endsWith(".css")) {
              return "[name][extname]";
            }
            if (/^ort-wasm.*\.wasm$/.test(name ?? "")) {
              return "assets/[name][extname]";
            }
            return "assets/[name]-[hash][extname]";
          },
        },
      },
    },
    plugins: [
      copyStaticPlugin(targetBrowser),
      bundleModelLibsPlugin(targetBrowser),
      bundleOcrAssetsPlugin(targetBrowser),
      {
        name: "strip-dev-mock",
        enforce: "pre",
        apply: "build",
        configResolved(config) {
          this._isWatch = !!config.build?.watch;
        },
        transform(code, id) {
          if (this._isWatch) return null;
          if (!id.endsWith("ui/app.js")) return null;

          const mockGuardPattern =
            /if \(\s*typeof chrome === "undefined"[\s\S]*?await import\("\.\/mock\.js"\);\s*\}\n?/;
          const match = code.match(mockGuardPattern);
          if (!match) {
            throw new Error(
              "strip-dev-mock: mock.js import guard not found in app.js; refusing to continue production build.",
            );
          }

          return { code: code.replace(mockGuardPattern, ""), map: null };
        },
      },

      {
        name: "strip-crossorigin",
        enforce: "post",
        generateBundle(_options, bundle) {
          for (const [, asset] of Object.entries(bundle)) {
            if (asset.type === "asset" && asset.fileName.endsWith(".html")) {
              asset.source = asset.source
                .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
                .replace(/ crossorigin/g, "");
            }
          }
        },
      },
    ],
  };
});
