import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../../lib/constants.js";
import {
  KEYLESS_FALLBACK_HOST_PATTERN,
  KEYLESS_FALLBACK_PROVIDER,
  fetchKeylessFallbackPage,
  isKeylessFallbackEligibleUrl,
  normalizeKeylessFallbackUrl,
} from "../../lib/extract/keylessFallback.js";
import { UserFacingError } from "../../lib/util/userError.js";

test("keyless fallback is opt-in and disabled by default (#914)", () => {
  assert.equal(DEFAULT_SETTINGS.allowKeylessFallback, false);
  assert.equal(KEYLESS_FALLBACK_HOST_PATTERN, "https://r.jina.ai/*");
});

test("isKeylessFallbackEligibleUrl allows public http(s) URLs and rejects local, private, and credentialed URLs (#914)", () => {
  assert.equal(
    isKeylessFallbackEligibleUrl("https://example.com/article"),
    true,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("http://news.ycombinator.com/"),
    true,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("http://localhost:3000/secret"),
    false,
  );
  assert.equal(isKeylessFallbackEligibleUrl("http://localhost./secret"), false);
  assert.equal(
    isKeylessFallbackEligibleUrl("http://app.localhost/secret"),
    false,
  );
  assert.equal(isKeylessFallbackEligibleUrl("http://100.64.0.1/status"), false);
  assert.equal(
    isKeylessFallbackEligibleUrl("http://192.168.1.10/admin"),
    false,
  );
  assert.equal(isKeylessFallbackEligibleUrl("http://[fc00::1]/secret"), false);
  assert.equal(isKeylessFallbackEligibleUrl("http://[fe80::1]/secret"), false);
  assert.equal(
    isKeylessFallbackEligibleUrl("http://[::ffff:127.0.0.1]/secret"),
    false,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("http://[::ffff:192.168.1.1]/admin"),
    false,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("https://user:pass@example.com/private"),
    false,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("file:///Users/test/doc.html"),
    false,
  );
  assert.equal(isKeylessFallbackEligibleUrl("chrome://settings"), false);
});

test("normalizeKeylessFallbackUrl strips fragments before sending to third party (#914)", () => {
  assert.equal(
    normalizeKeylessFallbackUrl("https://example.com/article?a=1#token=secret"),
    "https://example.com/article?a=1",
  );
  assert.equal(
    normalizeKeylessFallbackUrl("https://user:pass@example.com/article"),
    null,
  );
});

test("fetchKeylessFallbackPage fetches without credentials, strips fragments and Jina envelope, and discloses third-party source (#914)", async () => {
  const requests = [];
  const page = await fetchKeylessFallbackPage(
    "https://example.com/paywalled#frag",
    {
      fetchFn: async (url, init) => {
        requests.push({ url, credentials: init.credentials });
        return new Response(
          "Title: Blocked Article\nURL Source: https://example.com/paywalled\n\nMarkdown Content:\nExtracted body text.",
          { status: 200 },
        );
      },
    },
  );

  assert.equal(requests.length, 1);
  assert.equal(
    requests[0].url,
    `https://${KEYLESS_FALLBACK_PROVIDER}/https://example.com/paywalled`,
  );
  assert.equal(requests[0].credentials, "omit");
  assert.equal(page.url, "https://example.com/paywalled");
  assert.equal(page.extractedViaThirdParty, true);
  assert.equal(page.fallbackProvider, KEYLESS_FALLBACK_PROVIDER);
  assert.match(page.disclosure, /third-party/i);
  assert.equal(page.title, "Blocked Article");
  assert.equal(page.content, "Extracted body text.");

  await assert.rejects(
    fetchKeylessFallbackPage("https://example.com/empty", {
      fetchFn: async () => new Response("   ", { status: 200 }),
    }),
    UserFacingError,
  );

  await assert.rejects(
    fetchKeylessFallbackPage("https://example.com/empty-envelope", {
      fetchFn: async () =>
        new Response(
          "Title: Empty\nURL Source: https://example.com/empty-envelope\n\nMarkdown Content:\n   ",
          { status: 200 },
        ),
    }),
    UserFacingError,
  );
});

test("fetchKeylessFallbackPage rejects oversized responses (#914)", async () => {
  await assert.rejects(
    fetchKeylessFallbackPage("https://example.com/huge", {
      fetchFn: async () =>
        new Response("small", {
          status: 200,
          headers: { "content-length": String(20 * 1024 * 1024) },
        }),
    }),
    /too large/i,
  );
});
