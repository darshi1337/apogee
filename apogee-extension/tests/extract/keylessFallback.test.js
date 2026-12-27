import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../../lib/constants.js";
import {
  KEYLESS_FALLBACK_PROVIDER,
  fetchKeylessFallbackPage,
  isKeylessFallbackEligibleUrl,
} from "../../lib/extract/keylessFallback.js";
import { UserFacingError } from "../../lib/util/userError.js";

test("keyless fallback is opt-in and disabled by default (#914)", () => {
  assert.equal(DEFAULT_SETTINGS.allowKeylessFallback, false);
});

test("isKeylessFallbackEligibleUrl allows public http(s) URLs and rejects local/private URLs (#914)", () => {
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
  assert.equal(
    isKeylessFallbackEligibleUrl("http://192.168.1.10/admin"),
    false,
  );
  assert.equal(
    isKeylessFallbackEligibleUrl("file:///Users/test/doc.html"),
    false,
  );
  assert.equal(isKeylessFallbackEligibleUrl("chrome://settings"), false);
});

test("fetchKeylessFallbackPage fetches without credentials and discloses third-party source (#914)", async () => {
  const requests = [];
  const page = await fetchKeylessFallbackPage("https://example.com/paywalled", {
    fetchFn: async (url, init) => {
      requests.push({ url, credentials: init.credentials });
      return new Response("Title: Blocked Article\n\nExtracted body text.", {
        status: 200,
      });
    },
  });

  assert.equal(requests.length, 1);
  assert.equal(
    requests[0].url,
    `https://${KEYLESS_FALLBACK_PROVIDER}/https://example.com/paywalled`,
  );
  assert.equal(requests[0].credentials, "omit");
  assert.equal(page.extractedViaThirdParty, true);
  assert.equal(page.fallbackProvider, KEYLESS_FALLBACK_PROVIDER);
  assert.match(page.disclosure, /third-party/i);
  assert.equal(page.title, "Blocked Article");
  assert.match(page.content, /Extracted body text\./);

  await assert.rejects(
    fetchKeylessFallbackPage("https://example.com/empty", {
      fetchFn: async () => new Response("   ", { status: 200 }),
    }),
    UserFacingError,
  );
});
