import { useCallback, useLayoutEffect, useState } from "react";
import {
  defaultAccentColor,
  deriveAccentContrastColor,
  deriveAccentHoverColor,
  deriveAccentRgb,
  deriveAccentTextColor,
  normalizeAccentColor,
} from "../lib/accentColor";
import type { ResolvedTheme } from "../lib/themeMode";

export function useAccentColor(resolvedTheme: ResolvedTheme) {
  const [accentColor, setAccentColorState] = useState(defaultAccentColor);

  const setAccentColor = useCallback((value: string) => {
    setAccentColorState(normalizeAccentColor(value));
  }, []);

  const resetAccentColor = useCallback(() => {
    setAccentColorState(defaultAccentColor);
  }, []);

  useLayoutEffect(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--app-primary", accentColor);
    rootStyle.setProperty(
      "--app-primary-hover",
      deriveAccentHoverColor(accentColor),
    );
    rootStyle.setProperty("--app-primary-rgb", deriveAccentRgb(accentColor));
    rootStyle.setProperty(
      "--app-primary-contrast",
      deriveAccentContrastColor(accentColor),
    );
    rootStyle.setProperty(
      "--app-accent-text",
      deriveAccentTextColor(accentColor, resolvedTheme),
    );
  }, [accentColor, resolvedTheme]);

  return {
    accentColor,
    applyPersistedAccentColor: setAccentColor,
    resetAccentColor,
    setAccentColor,
  };
}
