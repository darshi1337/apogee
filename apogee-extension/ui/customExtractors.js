import {
  CUSTOM_EXTRACTORS_MAX_JSON_BYTES,
  parseCustomExtractorsJson,
} from "../lib/extract/customExtractors.js";

function setStatus(statusEl, message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.classList.toggle("error", Boolean(isError));
}

export function updateCustomExtractorsCount(input, countEl) {
  if (!input || !countEl) return;
  const len = (input.value || "").length;
  countEl.textContent = `${len} / ${CUSTOM_EXTRACTORS_MAX_JSON_BYTES}`;
}

export function renderCustomExtractorsSettings(
  extractors,
  { input, countEl, statusEl } = {},
) {
  const list = Array.isArray(extractors) ? extractors : [];
  if (input) {
    input.value = list.length > 0 ? JSON.stringify(list, null, 2) : "";
  }
  updateCustomExtractorsCount(input, countEl);
  if (statusEl) {
    setStatus(
      statusEl,
      list.length > 0 ? `${list.length} extractor(s) active.` : "",
      false,
    );
  }
}

export function wireCustomExtractorsSettings({
  input,
  saveBtn,
  clearBtn,
  statusEl,
  countEl,
  saveSettings,
}) {
  if (!input) return;

  input.addEventListener("input", () => {
    updateCustomExtractorsCount(input, countEl);
  });

  saveBtn?.addEventListener("click", async () => {
    try {
      const parsed = parseCustomExtractorsJson(input.value);
      await saveSettings({ customExtractors: parsed });
      renderCustomExtractorsSettings(parsed, { input, countEl });
      setStatus(
        statusEl,
        parsed.length > 0
          ? `Saved ${parsed.length} custom extractor(s).`
          : "Cleared custom extractors.",
        false,
      );
    } catch (err) {
      setStatus(
        statusEl,
        err?.message || "Invalid custom extractor configuration.",
        true,
      );
    }
  });

  clearBtn?.addEventListener("click", async () => {
    try {
      await saveSettings({ customExtractors: [] });
      renderCustomExtractorsSettings([], { input, countEl });
      setStatus(statusEl, "Cleared custom extractors.", false);
    } catch (err) {
      setStatus(
        statusEl,
        err?.message || "Failed to clear custom extractors.",
        true,
      );
    }
  });
}
