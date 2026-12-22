import { describe, expect, it } from "vitest";
import {
  defaultThemeMode,
  normalizeThemeMode,
  resolveThemeMode,
  themeModes,
} from "./themeMode";

describe("theme mode", () => {
  it("defaults to following the system appearance", () => {
    expect(defaultThemeMode).toBe("system");
    expect(themeModes).toEqual(["system", "light", "dark"]);
  });

  it.each(["system", "light", "dark"] as const)(
    "keeps the valid stored mode %s",
    (themeMode) => {
      expect(normalizeThemeMode(themeMode)).toBe(themeMode);
    },
  );

  it.each([undefined, null, "", "auto", "SYSTEM", 1, {}])(
    "falls back to system for invalid stored mode %j",
    (themeMode) => {
      expect(normalizeThemeMode(themeMode)).toBe("system");
    },
  );

  it("resolves system from the current system appearance", () => {
    expect(resolveThemeMode("system", true)).toBe("dark");
    expect(resolveThemeMode("system", false)).toBe("light");
  });

  it("does not let system appearance changes override manual modes", () => {
    expect(resolveThemeMode("light", true)).toBe("light");
    expect(resolveThemeMode("dark", false)).toBe("dark");
  });
});
