// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  defaultThemeMode,
  normalizeThemeMode,
  resolveThemeMode,
  type ResolvedTheme,
  type ThemeMode,
} from "./themeMode";

export const themeModeStorageKey = "skyMusicPlayLite.themeMode";
const darkThemeMediaQuery = "(prefers-color-scheme: dark)";

function getDarkThemeMediaQueryList() {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
    ? window.matchMedia(darkThemeMediaQuery)
    : null;
}

export function systemPrefersDark(): boolean {
  return getDarkThemeMediaQueryList()?.matches ?? false;
}

export function subscribeToSystemThemeChange(
  listener: (prefersDark: boolean) => void,
): () => void {
  const mediaQueryList = getDarkThemeMediaQueryList();
  if (mediaQueryList === null) {
    return () => {};
  }

  const handleChange = (event: MediaQueryListEvent) => {
    listener(event.matches);
  };
  mediaQueryList.addEventListener("change", handleChange);

  return () => {
    mediaQueryList.removeEventListener("change", handleChange);
  };
}

export function applyDocumentTheme(resolvedTheme: ResolvedTheme): void {
  document.documentElement.dataset.theme = resolvedTheme;
}

// The startup hint is only a best-effort cache of the last preference. App
// data remains the source of truth once it has loaded.
export function readThemeModeHint(): ThemeMode {
  try {
    return normalizeThemeMode(window.localStorage.getItem(themeModeStorageKey));
  } catch {
    return defaultThemeMode;
  }
}

export function storeThemeModeHint(themeMode: ThemeMode): void {
  try {
    window.localStorage.setItem(themeModeStorageKey, themeMode);
  } catch {
    // A missing hint only falls back to the system appearance on startup.
  }
}

export function applyStartupThemeMode(): void {
  applyDocumentTheme(
    resolveThemeMode(readThemeModeHint(), systemPrefersDark()),
  );
}
