import test from "node:test";
import assert from "node:assert/strict";
import { createExtensionApiMock } from "../helpers/extensionApiMock.js";

const mock = createExtensionApiMock({ settings: { saveHistory: true } });
globalThis.chrome = mock.chrome;

const {
  getRememberedSpeakerMapping,
  saveRememberedSpeakerMapping,
  deleteRememberedSpeakerMapping,
  listSpeakerProfiles,
  saveSpeakerProfiles,
  clearSpeakerMappings,
  clearSpeakerIdentityData,
} = await import("../../lib/storage/speakerProfiles.js");

const HASH_A = "1".repeat(64);
const HASH_B = "2".repeat(64);

test("remembered speaker mappings require a valid 64-char SHA-256 hash", async () => {
  await clearSpeakerIdentityData();
  assert.equal(
    await saveRememberedSpeakerMapping("short-hash", { "Speaker 1": "Alice" }),
    false,
  );
  assert.equal(
    await saveRememberedSpeakerMapping(HASH_A, {
      "Speaker 1": "Alice",
      NotGeneric: "Ignored",
    }),
    true,
  );
  const found = await getRememberedSpeakerMapping(HASH_A);
  assert.deepEqual(found.mappings, { "Speaker 1": "Alice" });
  assert.equal(await getRememberedSpeakerMapping(HASH_B), null);

  await deleteRememberedSpeakerMapping(HASH_A);
  assert.equal(await getRememberedSpeakerMapping(HASH_A), null);
});

test("saveRememberedSpeakerMapping skips persistence when saveHistory is false", async () => {
  await clearSpeakerIdentityData();
  await chrome.storage.local.set({ settings: { saveHistory: false } });
  try {
    assert.equal(
      await saveRememberedSpeakerMapping(HASH_A, { "Speaker 1": "Alice" }),
      false,
    );
    assert.equal(await getRememberedSpeakerMapping(HASH_A), null);
  } finally {
    await chrome.storage.local.set({ settings: { saveHistory: true } });
  }
});

test("speaker profiles normalize, deduplicate, and stay separate from mappings", async () => {
  await clearSpeakerIdentityData();
  const saved = await saveSpeakerProfiles("Alice, alice, Bob\nCarol");
  assert.deepEqual(saved, ["Alice", "Bob", "Carol"]);
  assert.deepEqual(await listSpeakerProfiles(), ["Alice", "Bob", "Carol"]);

  await saveRememberedSpeakerMapping(HASH_A, { "Speaker 1": "Alice" });
  await clearSpeakerMappings();
  assert.equal(await getRememberedSpeakerMapping(HASH_A), null);
  assert.deepEqual(await listSpeakerProfiles(), ["Alice", "Bob", "Carol"]);
});
