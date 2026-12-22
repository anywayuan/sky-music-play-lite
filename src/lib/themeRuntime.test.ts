import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyStartupThemeMode,
  readThemeModeHint,
  subscribeToSystemThemeChange,
  themeModeStorageKey,
} from "./themeRuntime";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(getItem: (key: string) => string | null) {
  vi.stubGlobal("window", { localStorage: { getItem } });
}

describe("theme startup hint", () => {
  it("reads the stored preference", () => {
    stubStorage((key) =>
      key === themeModeStorageKey ? "dark" : null,
    );
    expect(readThemeModeHint()).toBe("dark");
  });

  it("uses system when the hint is missing or invalid", () => {
    stubStorage(() => null);
    expect(readThemeModeHint()).toBe("system");
    stubStorage(() => "sepia");
    expect(readThemeModeHint()).toBe("system");
  });

  it("uses system when localStorage is unavailable", () => {
    stubStorage(() => {
      throw new Error("storage blocked");
    });
    expect(readThemeModeHint()).toBe("system");
  });

  it("resolves the hint with the current system appearance before rendering", () => {
    const dataset: Record<string, string> = {};
    vi.stubGlobal("document", { documentElement: { dataset } });
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) =>
          key === themeModeStorageKey ? "system" : null,
      },
      matchMedia: () => ({ matches: true }),
    });

    applyStartupThemeMode();

    expect(dataset.theme).toBe("dark");
  });

  it("subscribes to system appearance changes and removes the listener on cleanup", () => {
    const media = {
      changeHandler: null as ((event: { matches: boolean }) => void) | null,
    };
    const removeEventListener = vi.fn();
    vi.stubGlobal("window", {
      matchMedia: () => ({
        matches: false,
        addEventListener: (
          _type: string,
          handler: (event: { matches: boolean }) => void,
        ) => {
          media.changeHandler = handler;
        },
        removeEventListener,
      }),
    });
    const listener = vi.fn();

    const unsubscribe = subscribeToSystemThemeChange(listener);
    media.changeHandler?.({ matches: true });
    expect(listener).toHaveBeenCalledWith(true);

    unsubscribe();
    expect(removeEventListener).toHaveBeenCalledWith(
      "change",
      media.changeHandler,
    );
  });
});
