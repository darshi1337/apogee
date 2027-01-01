export const WEBLLM_MODELS = [
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    lib: "Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm",
    label: "Qwen 2.5 1.5B",
    size: "~900 MB",
    default: true,
  },
  {
    id: "SmolLM2-1.7B-Instruct-q4f16_1-MLC",
    lib: "SmolLM2-1.7B-Instruct-q4f16_1_cs1k-webgpu.wasm",
    label: "SmolLM2 1.7B",
    size: "~1 GB",
  },
  {
    id: "Llama-3.2-1B-Instruct-q4f16_1-MLC",
    lib: "Llama-3.2-1B-Instruct-q4f16_1_cs1k-webgpu.wasm",
    label: "Llama 3.2 1B",
    size: "~700 MB",
  },
  {
    id: "Phi-3.5-mini-instruct-q4f16_1-MLC",
    lib: "Phi-3.5-mini-instruct-q4f16_1_cs1k-webgpu.wasm",
    label: "Phi 3.5 Mini",
    size: "~2.2 GB",
  },
];

const DEFAULT_WEBLLM_MODEL = WEBLLM_MODELS.find((m) => m.default).id;

// Allow-list for model ids: unknown ids fetch config remotely, so reject
// them before the engine starts and stay on bundled libs.
export function isKnownWebLLMModelId(id) {
  return WEBLLM_MODELS.some((m) => m.id === id);
}

export const TRANSFORMERS_MODELS = [
  {
    id: "HuggingFaceTB/SmolLM2-360M-Instruct",
    dtype: "q4f16",
    label: "SmolLM2 360M",
    size: "~270 MB",
    default: true,
  },
  {
    id: "onnx-community/Qwen2.5-0.5B-Instruct",
    dtype: "q4f16",
    label: "Qwen 2.5 0.5B",
    size: "~480 MB",
  },
  {
    id: "onnx-community/Llama-3.2-1B-Instruct-q4f16",
    dtype: "q4f16",
    label: "Llama 3.2 1B",
    size: "~1.2 GB",
  },
];

const DEFAULT_TRANSFORMERS_MODEL = TRANSFORMERS_MODELS.find(
  (m) => m.default,
).id;

export const SUMMARY_LANGUAGES = [
  { code: "auto", label: "Same as article", name: null },
  { code: "en", label: "English", name: "English" },
  { code: "es", label: "Spanish", name: "Spanish" },
  { code: "fr", label: "French", name: "French" },
  { code: "de", label: "German", name: "German" },
  { code: "it", label: "Italian", name: "Italian" },
  { code: "pt", label: "Portuguese", name: "Portuguese" },
  { code: "nl", label: "Dutch", name: "Dutch" },
  { code: "pl", label: "Polish", name: "Polish" },
  { code: "ru", label: "Russian", name: "Russian" },
  { code: "uk", label: "Ukrainian", name: "Ukrainian" },
  { code: "cs", label: "Czech", name: "Czech" },
  { code: "sk", label: "Slovak", name: "Slovak" },
  { code: "sl", label: "Slovenian", name: "Slovenian" },
  { code: "bg", label: "Bulgarian", name: "Bulgarian" },
  { code: "ro", label: "Romanian", name: "Romanian" },
  { code: "hu", label: "Hungarian", name: "Hungarian" },
  { code: "el", label: "Greek", name: "Greek" },
  { code: "tr", label: "Turkish", name: "Turkish" },
  { code: "sv", label: "Swedish", name: "Swedish" },
  { code: "da", label: "Danish", name: "Danish" },
  { code: "nb", label: "Norwegian", name: "Norwegian" },
  { code: "fi", label: "Finnish", name: "Finnish" },
  { code: "et", label: "Estonian", name: "Estonian" },
  { code: "lv", label: "Latvian", name: "Latvian" },
  { code: "lt", label: "Lithuanian", name: "Lithuanian" },
  { code: "ja", label: "Japanese", name: "Japanese" },
  { code: "ko", label: "Korean", name: "Korean" },
  { code: "zh", label: "Chinese (Simplified)", name: "Simplified Chinese" },
  {
    code: "zh-hant",
    label: "Chinese (Traditional)",
    name: "Traditional Chinese",
  },
  { code: "id", label: "Indonesian", name: "Indonesian" },
  { code: "hi", label: "Hindi", name: "Hindi" },
  { code: "vi", label: "Vietnamese", name: "Vietnamese" },
  { code: "th", label: "Thai", name: "Thai" },
  { code: "ar", label: "Arabic", name: "Arabic" },
  { code: "he", label: "Hebrew", name: "Hebrew" },
  { code: "fa", label: "Persian", name: "Persian" },
  { code: "ur", label: "Urdu", name: "Urdu" },
];

const VIDEO_PAGE_TYPES = new Set(["youtube", "bilibili"]);

export function isVideoType(type) {
  return VIDEO_PAGE_TYPES.has(type);
}

const DISCUSSION_PAGE_TYPES = new Set([
  "hackernews",
  "reddit",
  "stackoverflow",
]);

export function isDiscussionType(type) {
  return DISCUSSION_PAGE_TYPES.has(type);
}

const DEFAULT_SUMMARY_LANGUAGE = "en";

export const CUSTOM_INSTRUCTIONS_MAX_CHARS = 2000;

export const PRIVATE_HOSTS_MAX_CHARS = 1000;

// Free-text model names are capped so a pasted blob cannot ride into
// request bodies or stored settings.
export const MODEL_NAME_MAX_CHARS = 100;

export const TRANSLATION_ENGINES = { LLM: "llm", OPUS: "opus" };
const DEFAULT_TRANSLATION_ENGINE = TRANSLATION_ENGINES.OPUS;

export const EXPERIMENTAL_WASM_THREADS = false;

export const LOCAL_MODELS = [
  { id: "qwen3:8b", label: "Qwen 3 8B" },
  { id: "mistral:latest", label: "Mistral Latest" },
  { id: "llama3.1:8b", label: "Llama 3.1 8B" },
  { id: "gemma3:4b", label: "Gemma 3" },
];

const DEFAULT_LOCAL_MODEL = "qwen3:8b";

const isFirefox = process.env.TARGET_BROWSER === "firefox";

// llama.cpp runs on both builds as plain loopback fetch, without the
// WebGPU dependency that keeps WebLLM off Firefox.
export const PROVIDERS = isFirefox
  ? {
      TRANSFORMERS: "transformers",
      LOCAL: "local",
      LLAMACPP: "llamacpp",
      OPENROUTER: "openrouter",
      OPENCODE: "opencode",
    }
  : {
      WEBLLM: "webllm",
      TRANSFORMERS: "transformers",
      LOCAL: "local",
      LLAMACPP: "llamacpp",
      OPENROUTER: "openrouter",
      OPENCODE: "opencode",
    };

export const LOCAL_PROVIDER_TYPES = [
  ...(PROVIDERS.WEBLLM ? [PROVIDERS.WEBLLM] : []),
  PROVIDERS.TRANSFORMERS,
  PROVIDERS.LOCAL,
  PROVIDERS.LLAMACPP,
];

export const DEFAULT_PROVIDER = isFirefox
  ? PROVIDERS.TRANSFORMERS
  : PROVIDERS.WEBLLM;

export const DEFAULT_OLLAMA_HOST = "http://127.0.0.1:11434";

export const DEFAULT_LLAMACPP_HOST = "http://127.0.0.1:8080";

export const OFFSCREEN_READY_TIMEOUT_MS = 8000;

// A healthy model document answers status checks and stream starts at once.
// Generation and the first embedding-model load can take minutes, so they
// get the longer cap.
export const OFFSCREEN_CALL_TIMEOUT_MS = 15 * 1000;
export const OFFSCREEN_WORK_TIMEOUT_MS = 5 * 60 * 1000;

// The WebGPU probe retries a few times behind a document that is still
// booting. A health check should not spend the full call timeout on each try.
export const OFFSCREEN_PROBE_TIMEOUT_MS = 2 * 1000;

// Router error code for a model document that stopped answering. The popup
// rethrows this instead of falling back to the extracted page text.
export const OFFSCREEN_UNRESPONSIVE_ERROR_CODE = "offscreen-unresponsive";

export const LLM_HEALTH_CHECK_TIMEOUT_MS = 3000;

// A router answers `/props?model=` only after that model is loaded, so this
// timeout covers a cold model load, not just a local HTTP round trip.
export const LLM_MODEL_LOAD_TIMEOUT_MS = 120 * 1000;

export const SPONSORBLOCK_FETCH_TIMEOUT_MS = 4000;

export const BILIBILI_FETCH_TIMEOUT_MS = 6000;

export const OFFSCREEN_STALL_NOTE_MS = 45 * 1000;

export const TRANSFORMERS_LOAD_RETRY_BASE_DELAY_MS = 1000;

export const WEBLLM_DOWNLOAD_RETRY_BASE_DELAY_MS = 2000;

export const DEFAULT_TRANSCRIPTION_MODEL = "onnx-community/whisper-tiny";
export const TRANSCRIPTION_MODELS = [
  DEFAULT_TRANSCRIPTION_MODEL,
  "onnx-community/whisper-base",
];
export const DEFAULT_TRANSCRIPTION_RUNTIME = "auto";
export const TRANSCRIPTION_RUNTIMES = ["auto", "webgpu", "wasm"];
export const TRANSCRIPTION_IDLE_TIMEOUT_MS = 5 * 60 * 1000;

export const DEFAULT_SETTINGS = {
  provider: DEFAULT_PROVIDER,
  autoEngine: false,
  webllmModel: DEFAULT_WEBLLM_MODEL,
  transformersModel: DEFAULT_TRANSFORMERS_MODEL,
  transcriptionModel: DEFAULT_TRANSCRIPTION_MODEL,
  transcriptionRuntime: DEFAULT_TRANSCRIPTION_RUNTIME,
  localModel: DEFAULT_LOCAL_MODEL,
  ollamaHost: DEFAULT_OLLAMA_HOST,
  // No list to pick from: the name fills in once the server answers, and
  // the key stays empty unless the server needs one.
  llamaHost: DEFAULT_LLAMACPP_HOST,
  llamaModel: "",
  llamaApiKey: "",
  openrouterApiKey: "",
  openrouterConsent: false,
  openrouterGenerationConsent: false,
  openrouterBackgroundConsent: false,
  openrouterSuggestionsConsent: false,
  openrouterGenerationRevision: 0,
  openrouterModel: "",
  opencodeApiKey: "",
  opencodeConsent: false,
  opencodeGenerationConsent: false,
  opencodeBackgroundConsent: false,
  opencodeSuggestionsConsent: false,
  opencodeGenerationRevision: 0,
  opencodeModel: "",
  responseFormat: "bullets",
  customInstructions: "",
  customExtractors: [],
  summaryLanguage: DEFAULT_SUMMARY_LANGUAGE,
  translationEngine: DEFAULT_TRANSLATION_ENGINE,
  theme: "system",
  saveHistory: true,
  privateHosts: "",
  useSponsorBlock: true,
  allowKeylessFallback: false,
  allowLocalJsRendering: false,
  identifySpeakers: false,
  speakerAnchors: "",
  debugLogs: false,
};
