export const TRANSCRIPTION_PROVIDERS = Object.freeze({
  openai: Object.freeze({
    label: "OpenAI",
    origin: "https://api.openai.com",
    endpoint: "https://api.openai.com/v1/audio/transcriptions",
    model: "whisper-1",
  }),
  groq: Object.freeze({
    label: "Groq",
    origin: "https://api.groq.com",
    endpoint: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3",
  }),
});

export const TRANSCRIPTION_PROVIDER_ORDER = Object.freeze(["openai", "groq"]);

export function getTranscriptionProvider(provider) {
  if (!Object.hasOwn(TRANSCRIPTION_PROVIDERS, provider)) {
    throw new Error("Unsupported transcription provider.");
  }

  return TRANSCRIPTION_PROVIDERS[provider];
}
