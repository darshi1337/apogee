import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

export default [
  {
    ignores: ["dist/**", "node_modules/**", "content/Readability.js"],
  },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.webextensions,
        process: "readonly",
      },
    },
    rules: {
      "no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-empty": ["error", { allowEmptyCatch: false }],
    },
  },
  {
    files: ["vite.config.js", "tests/**/*.js", "scripts/**/*.mjs"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
  {
    files: ["content/**/*.js"],
    ignores: ["content/highlight.js"],
    languageOptions: { sourceType: "script" },
    rules: {
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^extract" },
      ],
    },
  },
  // Bundled by Vite as an ES module entry (imports the passage matcher).
  {
    files: ["content/highlight.js"],
    languageOptions: { sourceType: "module" },
  },
  {
    files: ["content/content.js"],
    languageOptions: {
      globals: {
        extractGeneric: "readonly",
        extractDomSnapshot: "readonly",
        extractGmail: "readonly",
        extractYoutube: "readonly",
        extractBilibili: "readonly",
        extractHackerNews: "readonly",
        extractReddit: "readonly",
        extractLobsters: "readonly",
        extractGitHub: "readonly",
        extractGitLab: "readonly",
        extractWikipedia: "readonly",
        extractArxiv: "readonly",
        extractMastodon: "readonly",
        extractStackOverflow: "readonly",
        extractLemmy: "readonly",
        extractDiscourse: "readonly",
        extractDevto: "readonly",
        extractBluesky: "readonly",
        extractFeed: "readonly",
        extractSocialVideo: "readonly",
        extractCustom: "readonly",
        detectEmbeddedMediaOnPage: "readonly",
      },
    },
  },
  {
    files: ["content/extractors/generic.js"],
    languageOptions: {
      globals: { Readability: "readonly" },
    },
  },
  {
    files: ["content/extractors/thread.js"],
    rules: {
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern:
            "^(buildThreadNodes|selectThreadComments|elAuthor|renderThreadPage|collectForgeComments|renderForgePage)$",
        },
      ],
    },
  },
  {
    files: ["content/extractors/video.js"],
    rules: {
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern:
            "^(formatVideoTimestamp|markTranscriptSegments|truncateVideoDescription|findEmbeddedJson|tryParseUrl)$",
        },
      ],
    },
  },
  // Every site extractor runs in the shared content-script scope behind
  // thread.js/video.js, so all of them may use the shared helpers.
  {
    files: [
      "content/extractors/hackernews.js",
      "content/extractors/reddit.js",
      "content/extractors/lobsters.js",
      "content/extractors/github.js",
      "content/extractors/gitlab.js",
      "content/extractors/mastodon.js",
      "content/extractors/stackoverflow.js",
      "content/extractors/lemmy.js",
      "content/extractors/discourse.js",
      "content/extractors/devto.js",
      "content/extractors/bluesky.js",
      "content/extractors/gmail.js",
      "content/extractors/youtube.js",
      "content/extractors/bilibili.js",
      "content/extractors/feed.js",
      "content/extractors/embeddedMedia.js",
    ],
    languageOptions: {
      globals: {
        threadTruncate: "readonly",
        buildThreadNodes: "readonly",
        selectThreadComments: "readonly",
        formatThreadComments: "readonly",
        elText: "readonly",
        elAuthor: "readonly",
        liveEls: "readonly",
        renderThreadPage: "readonly",
        truncateKeepLines: "readonly",
        collectForgeComments: "readonly",
        renderForgePage: "readonly",
        formatVideoTimestamp: "readonly",
        markTranscriptSegments: "readonly",
        truncateVideoDescription: "readonly",
        findEmbeddedJson: "readonly",
        tryParseUrl: "readonly",
      },
    },
  },
  prettier,
];
