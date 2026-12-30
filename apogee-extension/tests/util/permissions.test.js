import test from "node:test";
import assert from "node:assert";

import {
  hasHostPermissions,
  requestHostPermissions,
  getOptionalOriginsForUrl,
  ensurePermissionsForUrl,
  ensurePermissionsOrThrow,
  permissionBlockedMessage,
  siteOriginsForUrl,
  requestSiteAccess,
  requestSiteAccessFromGesture,
} from "../../lib/util/permissions.js";

test("hasHostPermissions returns false when chrome.permissions is undefined (#209)", async () => {
  const originalChrome = globalThis.chrome;
  delete globalThis.chrome;
  try {
    const result = await hasHostPermissions(["*://*.bilibili.com/*"]);
    assert.strictEqual(result, false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("hasHostPermissions calls chrome.permissions.contains and returns true/false", async () => {
  const originalChrome = globalThis.chrome;
  let queriedOrigins = null;

  globalThis.chrome = {
    permissions: {
      contains({ origins }, callback) {
        queriedOrigins = origins;
        callback(origins.includes("*://*.bilibili.com/*"));
      },
    },
  };

  try {
    const hasBili = await hasHostPermissions(["*://*.bilibili.com/*"]);
    assert.strictEqual(hasBili, true);
    assert.deepStrictEqual(queriedOrigins, ["*://*.bilibili.com/*"]);

    const hasYoutube = await hasHostPermissions(["*://*.youtube.com/*"]);
    assert.strictEqual(hasYoutube, false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("requestHostPermissions calls chrome.permissions.request and returns granted boolean", async () => {
  const originalChrome = globalThis.chrome;
  let requestedOrigins = null;

  globalThis.chrome = {
    permissions: {
      request({ origins }, callback) {
        requestedOrigins = origins;
        callback(true);
      },
    },
  };

  try {
    const granted = await requestHostPermissions(["*://*.bilibili.com/*"]);
    assert.strictEqual(granted, true);
    assert.deepStrictEqual(requestedOrigins, ["*://*.bilibili.com/*"]);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("getOptionalOriginsForUrl returns required origins for bilibili and youtube URLs", () => {
  assert.deepStrictEqual(
    getOptionalOriginsForUrl("https://www.bilibili.com/video/BV1xx411c7mD"),
    ["*://*.bilibili.com/*", "*://*.hdslb.com/*"],
  );
  assert.deepStrictEqual(
    getOptionalOriginsForUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    [
      "*://*.youtube.com/*",
      "*://*.googlevideo.com/*",
      "https://sponsor.ajay.app/*",
    ],
  );
  assert.deepStrictEqual(
    getOptionalOriginsForUrl("https://youtu.be/dQw4w9WgXcQ"),
    [
      "*://*.youtube.com/*",
      "*://*.googlevideo.com/*",
      "https://sponsor.ajay.app/*",
    ],
  );
  assert.deepStrictEqual(
    getOptionalOriginsForUrl("https://en.wikipedia.org/wiki/Main_Page"),
    [],
  );
  assert.deepStrictEqual(
    getOptionalOriginsForUrl(
      "https://bsky.app/profile/alice.bsky.social/post/3l6pyiu4dws2p",
    ),
    ["*://*.bsky.app/*"],
  );
  assert.deepStrictEqual(
    getOptionalOriginsForUrl("https://www.bsky.app/profile/bob/post/abc"),
    ["*://*.bsky.app/*"],
  );
});

test("ensurePermissionsForUrl prompts on-demand for bsky.app URLs (#186)", async () => {
  const originalChrome = globalThis.chrome;
  let requestedOrigins = null;

  globalThis.chrome = {
    permissions: {
      contains(_opts, callback) {
        callback(false);
      },
      request({ origins }, callback) {
        requestedOrigins = origins;
        callback(true);
      },
    },
  };

  try {
    const result = await ensurePermissionsForUrl(
      "https://bsky.app/profile/alice.bsky.social/post/3l6pyiu4dws2p",
    );
    assert.strictEqual(result, true);
    assert.deepStrictEqual(requestedOrigins, ["*://*.bsky.app/*"]);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("ensurePermissionsForUrl requests permissions on-demand when not already granted", async () => {
  const originalChrome = globalThis.chrome;
  let requestedOrigins = null;

  globalThis.chrome = {
    permissions: {
      contains(_opts, callback) {
        callback(false);
      },
      request({ origins }, callback) {
        requestedOrigins = origins;
        callback(true);
      },
    },
  };

  try {
    const result = await ensurePermissionsForUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    assert.strictEqual(result, true);
    assert.deepStrictEqual(requestedOrigins, [
      "*://*.youtube.com/*",
      "*://*.googlevideo.com/*",
      "https://sponsor.ajay.app/*",
    ]);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("requestHostPermissions fails closed when chrome.permissions is undefined (#209)", async () => {
  const originalChrome = globalThis.chrome;
  delete globalThis.chrome;
  try {
    const result = await requestHostPermissions(["*://*.bilibili.com/*"]);
    assert.strictEqual(result, false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("ensurePermissionsForUrl fails closed when the permissions API is absent (#209)", async () => {
  const originalChrome = globalThis.chrome;
  delete globalThis.chrome;
  try {
    // hasHostPermissions is already fail-closed; the gate must stay denied
    // end to end instead of failing open through the request path.
    const result = await ensurePermissionsForUrl(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    );
    assert.strictEqual(result, false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("permissionBlockedMessage names the host and the re-prompt button (#304)", () => {
  const msg = permissionBlockedMessage(
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  );
  assert.match(msg, /www\.youtube\.com/);
  assert.match(msg, /Click Summarize again and choose Allow/);
  assert.match(
    permissionBlockedMessage("not a url"),
    /Click Summarize again and choose Allow/,
  );
});

test("ensurePermissionsOrThrow resolves on grant and throws the blocked message on denial (#304)", async () => {
  const originalChrome = globalThis.chrome;
  globalThis.chrome = {
    permissions: {
      contains(_opts, callback) {
        callback(false);
      },
      request({ origins }, callback) {
        callback(origins.includes("*://*.bilibili.com/*"));
      },
    },
  };
  try {
    await ensurePermissionsOrThrow(
      "https://www.bilibili.com/video/BV1xx411c7mD",
    );
    await assert.rejects(
      ensurePermissionsOrThrow("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
      /www\.youtube\.com.*Click Summarize again and choose Allow/s,
    );
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("siteOriginsForUrl scopes one pattern per web host", () => {
  assert.deepStrictEqual(siteOriginsForUrl("https://github.com/a/b"), [
    "*://github.com/*",
  ]);
  assert.deepStrictEqual(siteOriginsForUrl("http://example.com:8080/x"), [
    "*://example.com/*",
  ]);
  assert.deepStrictEqual(siteOriginsForUrl("about:addons"), []);
  assert.deepStrictEqual(siteOriginsForUrl(""), []);
  assert.deepStrictEqual(siteOriginsForUrl(null), []);
});

test("requestSiteAccess returns true when already granted (no prompt)", async () => {
  const originalChrome = globalThis.chrome;
  let requested = false;
  globalThis.chrome = {
    permissions: {
      contains({ origins }, callback) {
        callback(origins.includes("*://github.com/*"));
      },
      request(_req, callback) {
        requested = true;
        callback(true);
      },
    },
  };
  try {
    assert.strictEqual(await requestSiteAccess("https://github.com/a/b"), true);
    assert.strictEqual(requested, false);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("requestSiteAccess prompts once for the single site", async () => {
  const originalChrome = globalThis.chrome;
  let requestedOrigins = null;
  globalThis.chrome = {
    permissions: {
      contains(_req, callback) {
        callback(false);
      },
      request({ origins }, callback) {
        requestedOrigins = origins;
        callback(true);
      },
    },
  };
  try {
    assert.strictEqual(await requestSiteAccess("https://github.com/a/b"), true);
    assert.deepStrictEqual(requestedOrigins, ["*://github.com/*"]);
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("requestSiteAccess fails closed without a URL or API", async () => {
  const originalChrome = globalThis.chrome;
  globalThis.chrome = {
    permissions: {
      contains(_req, callback) {
        callback(false);
      },
      request(_req, callback) {
        callback(false);
      },
    },
  };
  try {
    assert.strictEqual(await requestSiteAccess("about:addons"), false);
    assert.strictEqual(await requestSiteAccess(null), false);
  } finally {
    globalThis.chrome = originalChrome;
  }
  delete globalThis.chrome;
  try {
    assert.strictEqual(
      await requestSiteAccess("https://github.com/a/b"),
      false,
    );
  } finally {
    globalThis.chrome = originalChrome;
  }
});

test("requestSiteAccessFromGesture starts permissions.request synchronously", async () => {
  const originalChrome = globalThis.chrome;
  const calls = [];
  globalThis.chrome = {
    permissions: {
      contains(_request, callback) {
        calls.push("contains");
        callback(false);
      },
      request({ origins }, callback) {
        calls.push("request");
        assert.deepStrictEqual(origins, ["*://cdn.example.test/*"]);
        callback(true);
      },
    },
  };

  try {
    const pending = requestSiteAccessFromGesture(
      "https://cdn.example.test/interview.mp4",
    );
    assert.deepStrictEqual(calls, ["request"]);
    assert.strictEqual(await pending, true);
    assert.deepStrictEqual(calls, ["request"]);
  } finally {
    globalThis.chrome = originalChrome;
  }
});
