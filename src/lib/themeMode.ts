// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

export const themeModes = ["system", "light", "dark"] as const;

export type ThemeMode = (typeof themeModes)[number];
export type ResolvedTheme = Exclude<ThemeMode, "system">;

export const defaultThemeMode: ThemeMode = "system";

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return themeModes.some((mode) => mode === value);
}

export function normalizeThemeMode(value: unknown): ThemeMode {
  return isValidThemeMode(value) ? value : defaultThemeMode;
}

export function resolveThemeMode(
  themeMode: ThemeMode,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (themeMode === "system") {
    return systemPrefersDark ? "dark" : "light";
  }

  return themeMode;
}
