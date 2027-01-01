import test from "node:test";
import assert from "node:assert";
import {
  TRANSCRIPTION_PROVIDERS,
  TRANSCRIPTION_PROVIDER_ORDER,
  getTranscriptionProvider,
} from "../../lib/engines/transcriptionProviders.js";

test("the transcription picker lists every provider in display order", () => {
  assert.deepEqual(TRANSCRIPTION_PROVIDER_ORDER, ["openai", "groq"]);
  assert.deepEqual(
    Object.keys(TRANSCRIPTION_PROVIDERS),
    TRANSCRIPTION_PROVIDER_ORDER,
  );
});

test("each provider resolves to its configured transcription service", () => {
  assert.deepEqual(getTranscriptionProvider("openai"), {
    label: "OpenAI",
    origin: "https://api.openai.com",
    endpoint: "https://api.openai.com/v1/audio/transcriptions",
    model: "whisper-1",
  });
  assert.deepEqual(getTranscriptionProvider("groq"), {
    label: "Groq",
    origin: "https://api.groq.com",
    endpoint: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3",
  });
});

test("unknown and inherited names are rejected", () => {
  for (const name of ["unknown", "constructor", "toString", "__proto__"]) {
    assert.throws(() => getTranscriptionProvider(name), {
      message: "Unsupported transcription provider.",
    });
  }
});

test("provider order, registry and individual configs are frozen", () => {
  assert.ok(Object.isFrozen(TRANSCRIPTION_PROVIDER_ORDER));
  assert.ok(Object.isFrozen(TRANSCRIPTION_PROVIDERS));
  for (const name of TRANSCRIPTION_PROVIDER_ORDER) {
    assert.strictEqual(
      getTranscriptionProvider(name),
      TRANSCRIPTION_PROVIDERS[name],
    );
    assert.ok(Object.isFrozen(TRANSCRIPTION_PROVIDERS[name]));
  }
});
