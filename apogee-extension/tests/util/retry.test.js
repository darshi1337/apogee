import test from "node:test";
import assert from "node:assert";
import { retryProgressText, retryWithBackoff } from "../../lib/util/retry.js";

test("progress reports the next attempt and the total", () => {
  assert.equal(
    retryProgressText(1, 3),
    "Download hiccup - retrying (attempt 2 of 3)...",
  );
});

test("a successful first attempt returns immediately", async () => {
  const result = await retryWithBackoff({
    maxAttempts: 3,
    baseDelayMs: 1,
    isTransient: () => false,
    onRetry: () => assert.fail("unexpected retry"),
    task: async (attempt) => attempt,
  });
  assert.equal(result, 1);
});

test("a transient failure reports the attempt and error before retrying", async () => {
  const failure = new Error("interrupted");
  const events = [];
  const result = await retryWithBackoff({
    maxAttempts: 3,
    baseDelayMs: 1,
    isTransient: (error) => error === failure,
    onRetry: (attempt, error) => events.push([attempt, error]),
    task: async (attempt) => {
      events.push(attempt);
      if (attempt === 1) throw failure;
      return "done";
    },
  });
  assert.equal(result, "done");
  assert.deepEqual(events, [1, [1, failure], 2]);
});

for (const transient of [false, true]) {
  test(
    transient
      ? "rethrows the last error at the retry limit"
      : "rethrows a permanent error immediately",
    async () => {
      const errors = [];
      const retries = [];
      await assert.rejects(
        retryWithBackoff({
          maxAttempts: 3,
          baseDelayMs: 1,
          isTransient: () => transient,
          onRetry: (attempt) => retries.push(attempt),
          task: async (attempt) => {
            const error = new Error(`failure ${attempt}`);
            errors.push(error);
            throw error;
          },
        }),
        (error) => error === errors.at(-1),
      );
      assert.equal(errors.length, transient ? 3 : 1);
      assert.deepEqual(retries, transient ? [1, 2] : []);
    },
  );
}
