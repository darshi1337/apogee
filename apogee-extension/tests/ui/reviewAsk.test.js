import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseHTML } from "linkedom";

const appHtml = readFileSync(
  new URL("../../ui/app.html", import.meta.url),
  "utf8",
);

const appSource = readFileSync(
  new URL("../../ui/app.js", import.meta.url),
  "utf8",
);

const messages = JSON.parse(
  readFileSync(
    new URL("../../_locales/en/messages.json", import.meta.url),
    "utf8",
  ),
);

test("review prompt exists and is initially hidden (#669)", () => {
  const { document } = parseHTML(appHtml);
  const reviewAsk = document.getElementById("reviewAsk");

  assert.ok(reviewAsk, "Review prompt must exist");
  assert.ok(
    reviewAsk.classList.contains("hidden"),
    "Review prompt must initially be hidden",
  );

  assert.strictEqual(
    reviewAsk.getAttribute("aria-labelledby"),
    "reviewAskTitle",
  );

  assert.ok(document.getElementById("reviewAskTitle"));
});

test("review prompt appears immediately after summary text (#669)", () => {
  const { document } = parseHTML(appHtml);

  const summaryText = document.getElementById("summaryText");
  const reviewAsk = document.getElementById("reviewAsk");

  assert.ok(summaryText, "Summary text element must exist");
  assert.ok(reviewAsk, "Review prompt must exist");

  assert.strictEqual(
    summaryText.nextElementSibling,
    reviewAsk,
    "Review prompt must follow the summary text",
  );
});

test("review prompt contains Chrome and Firefox review links (#669)", () => {
  const { document } = parseHTML(appHtml);
  const reviewAsk = document.getElementById("reviewAsk");

  assert.ok(reviewAsk, "Review prompt must exist");

  const links = [
    ...reviewAsk.querySelectorAll(".review-ask-links a"),
  ];

  assert.strictEqual(links.length, 2);

  assert.deepStrictEqual(
    links.map((link) => link.getAttribute("href")),
    [
      "https://chromewebstore.google.com/detail/apogee/pgemlpomhkdcjjjcpnjlebalnfglomog/reviews",
      "https://addons.mozilla.org/en-US/firefox/addon/apogeeext/reviews/",
    ],
  );

  links.forEach((link) => {
    assert.strictEqual(link.getAttribute("target"), "_blank");

    const rel = link.getAttribute("rel") || "";
    assert.ok(rel.includes("noopener"));
    assert.ok(rel.includes("noreferrer"));
  });
});

test("review prompt has an accessible dismiss button (#669)", () => {
  const { document } = parseHTML(appHtml);
  const dismissButton = document.getElementById("reviewAskDismissBtn");

  assert.ok(dismissButton, "Dismiss button must exist");

  assert.strictEqual(
    dismissButton.getAttribute("type"),
    "button",
  );

  assert.strictEqual(
    dismissButton.getAttribute("data-i18n-aria-label"),
    "dismissReviewAsk",
  );
});

test("review prompt translation keys exist (#669)", () => {
  const requiredKeys = [
    "reviewAskTitle",
    "reviewAskDescription",
    "reviewAskChromeLink",
    "reviewAskFirefoxLink",
    "dismissReviewAsk",
  ];

  requiredKeys.forEach((key) => {
    assert.ok(messages[key], `Translation key ${key} must exist`);
    assert.ok(messages[key].message, `Translation ${key} must have a message`);
  });
});

test("dismissing review prompt hides it and stores dismissed state (#669)", async () => {
  const { document } = parseHTML(appHtml);
  const reviewAsk = document.getElementById("reviewAsk");

  assert.ok(reviewAsk, "Review prompt must exist");

  const handlerMatch = appSource.match(
    /reviewAskDismissBtn\?\.addEventListener\(\s*"click"\s*,\s*async\s*\(\)\s*=>\s*\{([\s\S]*?)\n\}\);/,
  );

  assert.ok(
    handlerMatch,
    "Review prompt dismiss click handler must exist",
  );

  const storageCalls = [];

  const chrome = {
    storage: {
      local: {
        async set(value) {
          storageCalls.push(value);
        },
      },
    },
  };

  const dismissHandler = runInNewContext(
    `(async () => {
      ${handlerMatch[1]}
    })`,
    {
      reviewAsk,
      chrome,
      console: {
        warn() {},
      },
    },
  );

  await dismissHandler();

  assert.ok(
    reviewAsk.classList.contains("hidden"),
    "Review prompt must be hidden after dismissal",
  );

  assert.strictEqual(storageCalls.length, 1);

  assert.strictEqual(
    storageCalls[0].reviewAskState,
    "dismissed",
    "Dismissal state must be stored locally",
  );
});
