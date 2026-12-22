// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { setNativeWindowTheme } from "../lib/tauriApi";
import {
  applyDocumentTheme,
  readThemeModeHint,
  storeThemeModeHint,
  subscribeToSystemThemeChange,
  systemPrefersDark,
} from "../lib/themeRuntime";
import {
  normalizeThemeMode,
  resolveThemeMode,
  type ThemeMode,
} from "../lib/themeMode";

export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readThemeModeHint);
  const [, setSystemThemeRevision] = useState(0);

  const setThemeMode = useCallback((value: unknown) => {
    setThemeModeState(normalizeThemeMode(value));
  }, []);

  useEffect(() => {
    if (themeMode !== "system") {
      return;
    }

    return subscribeToSystemThemeChange(() => {
      setSystemThemeRevision((revision) => revision + 1);
    });
  }, [themeMode]);

  const resolvedTheme = resolveThemeMode(themeMode, systemPrefersDark());

  useLayoutEffect(() => {
    applyDocumentTheme(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    storeThemeModeHint(themeMode);
  }, [themeMode]);

  useEffect(() => {
    void setNativeWindowTheme(themeMode).catch(() => {
      // Native title-bar theming is best-effort; the CSS theme is independent.
    });
  }, [themeMode]);

  return {
    applyPersistedThemeMode: setThemeMode,
    resolvedTheme,
    setThemeMode,
    themeMode,
  };
}
