const STORAGE_KEY = "devkit.theme";
export const THEMES = ["dark", "light", "system"];

export function normalizeTheme(value) {
  return THEMES.includes(value) ? value : "system";
}

export function readStoredTheme() {
  try {
    return normalizeTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "system";
  }
}

export function storeTheme(value) {
  const theme = normalizeTheme(value);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked. The choice still applies for this visit.
  }
  return theme;
}

export function applyTheme(value) {
  document.documentElement.dataset.theme = normalizeTheme(value);
}
