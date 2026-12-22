// Keep the first paint on the saved/system theme before module scripts load.
// App data remains authoritative once the frontend has hydrated.
(() => {
  const storageKey = "skyMusicPlayLite.themeMode";
  let themeMode = "system";

  try {
    const savedThemeMode = window.localStorage.getItem(storageKey);
    if (
      savedThemeMode === "system" ||
      savedThemeMode === "light" ||
      savedThemeMode === "dark"
    ) {
      themeMode = savedThemeMode;
    }
  } catch {
    // A blocked hint falls back to the current system appearance.
  }

  const systemPrefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const prefersDark =
    themeMode === "dark" ||
    (themeMode === "system" && systemPrefersDark);

  document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
})();
