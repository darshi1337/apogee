const THEME_PREFERENCES = new Set(["system", "light", "dark"]);

export function createThemeController(root, colorScheme, requestFrame) {
  let preference = "system";
  let initialized = false;
  let revealed = false;

  function apply() {
    const activeTheme =
      preference === "system"
        ? colorScheme.matches
          ? "dark"
          : "light"
        : preference;
    root.classList.toggle("theme-dark", activeTheme === "dark");
    root.classList.toggle("theme-light", activeTheme === "light");
  }

  colorScheme.addEventListener("change", () => {
    if (initialized && preference === "system") apply();
  });

  return {
    setPreference(nextPreference) {
      if (!THEME_PREFERENCES.has(nextPreference)) {
        throw new TypeError("Unsupported theme preference");
      }

      preference = nextPreference;
      initialized = true;
      apply();

      if (!revealed) {
        revealed = true;
        requestFrame(() => root.classList.add("theme-ready"));
      }
    },
  };
}
