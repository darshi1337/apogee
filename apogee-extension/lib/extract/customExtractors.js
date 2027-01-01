export const CUSTOM_EXTRACTORS_MAX_COUNT = 25;
export const CUSTOM_EXTRACTORS_MAX_JSON_BYTES = 32 * 1024;
export const CUSTOM_EXTRACTOR_MAX_HOSTS = 20;
export const CUSTOM_EXTRACTOR_MAX_HOST_LEN = 253;
export const CUSTOM_EXTRACTOR_MAX_NAME_LEN = 80;
export const CUSTOM_EXTRACTOR_MAX_SELECTOR_LEN = 300;
export const CUSTOM_EXTRACTOR_MAX_EXCLUDES = 20;
export const CUSTOM_EXTRACTOR_MAX_PATH_PREFIX_LEN = 200;

export const CUSTOM_EXTRACTOR_ALLOWED_TYPES = new Set([
  "article",
  "thread",
  "generic",
]);

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

function defaultSelectorValidator(selector) {
  if (typeof document !== "undefined" && document?.createDocumentFragment) {
    document.createDocumentFragment().querySelector(selector);
  }
}

export function validateHostPattern(rawHost) {
  if (typeof rawHost !== "string") {
    throw new Error("Host pattern must be a string.");
  }
  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed || trimmed.length > CUSTOM_EXTRACTOR_MAX_HOST_LEN) {
    throw new Error(
      `Host pattern must be 1-${CUSTOM_EXTRACTOR_MAX_HOST_LEN} characters.`,
    );
  }
  if (CONTROL_CHARS_RE.test(trimmed)) {
    throw new Error("Host pattern contains invalid control characters.");
  }

  const isWildcard = trimmed.startsWith("*.");
  const domain = isWildcard ? trimmed.slice(2) : trimmed;
  if (!domain) {
    throw new Error("Wildcard host pattern must include a domain.");
  }

  if (domain === "localhost") {
    if (isWildcard) {
      throw new Error("Wildcard localhost is not allowed.");
    }
    return "localhost";
  }

  const labels = domain.split(".");
  if (
    labels.length < 2 ||
    !labels.every((label) => DOMAIN_LABEL_RE.test(label))
  ) {
    throw new Error(`Invalid host pattern: "${rawHost}".`);
  }

  return isWildcard ? `*.${domain}` : domain;
}

export function validateCssSelector(
  rawSelector,
  fieldName,
  { required = false, validateSyntax = defaultSelectorValidator } = {},
) {
  if (rawSelector === undefined || rawSelector === null || rawSelector === "") {
    if (required) {
      throw new Error(`${fieldName} is required.`);
    }
    return "";
  }
  if (typeof rawSelector !== "string") {
    throw new Error(`${fieldName} must be a string.`);
  }
  const trimmed = rawSelector.trim();
  if (!trimmed) {
    if (required) {
      throw new Error(`${fieldName} is required.`);
    }
    return "";
  }
  if (trimmed.length > CUSTOM_EXTRACTOR_MAX_SELECTOR_LEN) {
    throw new Error(
      `${fieldName} must be at most ${CUSTOM_EXTRACTOR_MAX_SELECTOR_LEN} characters.`,
    );
  }
  if (CONTROL_CHARS_RE.test(trimmed)) {
    throw new Error(`${fieldName} contains invalid control characters.`);
  }
  try {
    validateSyntax(trimmed);
  } catch (err) {
    throw new Error(
      `${fieldName} is not a valid CSS selector: ${err?.message || "syntax error"}`,
      { cause: err },
    );
  }
  return trimmed;
}

export function validateCustomExtractor(raw, index = 0, options = {}) {
  const prefix = `Extractor #${index + 1}`;
  if (!isPlainObject(raw)) {
    throw new Error(`${prefix} must be a JSON object.`);
  }
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new Error(`${prefix} contains forbidden property "${key}".`);
    }
  }

  if (typeof raw.name !== "string") {
    throw new Error(`${prefix}: name must be a string.`);
  }
  const name = raw.name.trim();
  if (!name || name.length > CUSTOM_EXTRACTOR_MAX_NAME_LEN) {
    throw new Error(
      `${prefix}: name must be 1-${CUSTOM_EXTRACTOR_MAX_NAME_LEN} characters.`,
    );
  }
  if (CONTROL_CHARS_RE.test(name)) {
    throw new Error(`${prefix}: name contains invalid control characters.`);
  }

  let enabled = true;
  if (raw.enabled !== undefined) {
    if (typeof raw.enabled !== "boolean") {
      throw new Error(`${prefix}: enabled must be a boolean.`);
    }
    enabled = raw.enabled;
  }

  if (!Array.isArray(raw.hosts) || raw.hosts.length === 0) {
    throw new Error(`${prefix}: hosts must be a non-empty array.`);
  }
  if (raw.hosts.length > CUSTOM_EXTRACTOR_MAX_HOSTS) {
    throw new Error(
      `${prefix}: hosts may contain at most ${CUSTOM_EXTRACTOR_MAX_HOSTS} entries.`,
    );
  }
  const hosts = [...new Set(raw.hosts.map((h) => validateHostPattern(h)))];

  let pathPrefix = "";
  if (
    raw.pathPrefix !== undefined &&
    raw.pathPrefix !== null &&
    raw.pathPrefix !== ""
  ) {
    if (typeof raw.pathPrefix !== "string") {
      throw new Error(`${prefix}: pathPrefix must be a string.`);
    }
    const trimmedPath = raw.pathPrefix.trim();
    if (trimmedPath.length > CUSTOM_EXTRACTOR_MAX_PATH_PREFIX_LEN) {
      throw new Error(
        `${prefix}: pathPrefix must be at most ${CUSTOM_EXTRACTOR_MAX_PATH_PREFIX_LEN} characters.`,
      );
    }
    if (CONTROL_CHARS_RE.test(trimmedPath)) {
      throw new Error(
        `${prefix}: pathPrefix contains invalid control characters.`,
      );
    }
    if (!trimmedPath.startsWith("/")) {
      throw new Error(`${prefix}: pathPrefix must start with "/".`);
    }
    pathPrefix = trimmedPath;
  }

  let type = "article";
  if (raw.type !== undefined) {
    if (
      typeof raw.type !== "string" ||
      !CUSTOM_EXTRACTOR_ALLOWED_TYPES.has(raw.type)
    ) {
      throw new Error(
        `${prefix}: type must be one of ${[...CUSTOM_EXTRACTOR_ALLOWED_TYPES].join(", ")}.`,
      );
    }
    type = raw.type;
  }

  const contentSelector = validateCssSelector(
    raw.contentSelector,
    `${prefix}: contentSelector`,
    { required: true, validateSyntax: options.validateSyntax },
  );
  const titleSelector = validateCssSelector(
    raw.titleSelector,
    `${prefix}: titleSelector`,
    { required: false, validateSyntax: options.validateSyntax },
  );
  const authorSelector = validateCssSelector(
    raw.authorSelector,
    `${prefix}: authorSelector`,
    { required: false, validateSyntax: options.validateSyntax },
  );
  const dateSelector = validateCssSelector(
    raw.dateSelector,
    `${prefix}: dateSelector`,
    { required: false, validateSyntax: options.validateSyntax },
  );

  let excludeSelectors = [];
  if (raw.excludeSelectors !== undefined) {
    if (!Array.isArray(raw.excludeSelectors)) {
      throw new Error(`${prefix}: excludeSelectors must be an array.`);
    }
    if (raw.excludeSelectors.length > CUSTOM_EXTRACTOR_MAX_EXCLUDES) {
      throw new Error(
        `${prefix}: excludeSelectors may contain at most ${CUSTOM_EXTRACTOR_MAX_EXCLUDES} entries.`,
      );
    }
    excludeSelectors = raw.excludeSelectors
      .map((sel, i) =>
        validateCssSelector(sel, `${prefix}: excludeSelectors[${i}]`, {
          required: true,
          validateSyntax: options.validateSyntax,
        }),
      )
      .filter(Boolean);
  }

  return {
    name,
    enabled,
    hosts,
    ...(pathPrefix ? { pathPrefix } : {}),
    type,
    contentSelector,
    ...(titleSelector ? { titleSelector } : {}),
    ...(authorSelector ? { authorSelector } : {}),
    ...(dateSelector ? { dateSelector } : {}),
    ...(excludeSelectors.length > 0 ? { excludeSelectors } : {}),
  };
}

export function parseCustomExtractorsJson(jsonText, options = {}) {
  if (typeof jsonText !== "string") {
    throw new Error("Custom extractors input must be a JSON string.");
  }
  const trimmed = jsonText.trim();
  if (!trimmed) {
    return [];
  }
  if (trimmed.length > CUSTOM_EXTRACTORS_MAX_JSON_BYTES) {
    throw new Error(
      `Custom extractors JSON exceeds ${CUSTOM_EXTRACTORS_MAX_JSON_BYTES} character limit.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed, (key, value) => {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Forbidden property "${key}" in JSON.`);
      }
      return value;
    });
  } catch (err) {
    throw new Error(`Invalid JSON: ${err?.message || "parse error"}`, {
      cause: err,
    });
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      "Custom extractors JSON must be an array of extractor rules.",
    );
  }
  if (parsed.length > CUSTOM_EXTRACTORS_MAX_COUNT) {
    throw new Error(
      `At most ${CUSTOM_EXTRACTORS_MAX_COUNT} custom extractors are allowed.`,
    );
  }

  return parsed.map((item, idx) => validateCustomExtractor(item, idx, options));
}

export function sanitizeCustomExtractors(list) {
  if (!Array.isArray(list)) return [];
  const clean = [];
  for (
    let i = 0;
    i < list.length && clean.length < CUSTOM_EXTRACTORS_MAX_COUNT;
    i++
  ) {
    try {
      clean.push(
        validateCustomExtractor(list[i], i, { validateSyntax: () => {} }),
      );
    } catch {
      // Drop corrupted or invalid stored entries rather than failing settings load.
    }
  }
  return clean;
}
