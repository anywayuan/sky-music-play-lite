import { beforeEach, describe, expect, it, vi } from "vitest";
import { setNativeWindowTheme } from "./tauriApi";

const nativeWindow = vi.hoisted(() => ({
  setTheme: vi.fn(),
}));

const tauriCore = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => true),
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => nativeWindow,
}));
vi.mock("@tauri-apps/api/core", () => tauriCore);

describe("native window theme", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    tauriCore.isTauri.mockReturnValue(true);
  });

  it.each([
    ["system", null],
    ["light", "light"],
    ["dark", "dark"],
  ] as const)("maps %s to the native theme %s", async (themeMode, expected) => {
    await setNativeWindowTheme(themeMode);

    expect(nativeWindow.setTheme).toHaveBeenCalledWith(expected);
  });

  it("skips native calls outside Tauri", async () => {
    tauriCore.isTauri.mockReturnValue(false);

    await setNativeWindowTheme("dark");

    expect(nativeWindow.setTheme).not.toHaveBeenCalled();
  });
});
