import { describe, expect, it } from "vitest";
import {
  defaultAccentColor,
  deriveAccentContrastColor,
  deriveAccentHoverColor,
  deriveAccentRgb,
  deriveAccentTextColor,
  isValidAccentColor,
  normalizeAccentColor,
} from "./accentColor";

describe("accent color", () => {
  it("uses the existing blue as the default", () => {
    expect(defaultAccentColor).toBe("#2f80ed");
  });

  it("accepts a valid lowercase color", () => {
    expect(normalizeAccentColor("#ff00aa")).toBe("#ff00aa");
  });

  it("normalizes a valid uppercase color", () => {
    expect(normalizeAccentColor("#12ABEF")).toBe("#12abef");
  });

  it.each(["red", "#123", "#zzzzzz", "var(--whatever)"])(
    "rejects invalid color %s",
    (value) => {
      expect(normalizeAccentColor(value)).toBe(defaultAccentColor);
    },
  );

  it("uses the default for a missing value", () => {
    expect(normalizeAccentColor(undefined)).toBe(defaultAccentColor);
  });

  it.each([
    ["#8952EE", true],
    ["#8952ee", true],
    ["#8952E", false],
    ["8952EE", false],
    ["#8952EEEE", false],
    ["#ZZ52EE", false],
  ])("validates six-digit HEX color %s", (value, expected) => {
    expect(isValidAccentColor(value)).toBe(expected);
  });

  it("derives the CSS RGB channel list", () => {
    expect(deriveAccentRgb("#2f80ed")).toBe("47, 128, 237");
  });

  it("derives a deterministic darker hover color", () => {
    expect(deriveAccentHoverColor("#2f80ed")).toBe("#2971d1");
  });

  it("keeps the darker hover fill in dark mode so filled controls retain contrast", () => {
    expect(deriveAccentHoverColor("#2f80ed")).toBe("#2971d1");
  });

  it("uses the old light hover color as light accent text", () => {
    expect(deriveAccentTextColor("#2f80ed", "light")).toBe("#2971d1");
    expect(deriveAccentTextColor("#2f80ed")).toBe("#2971d1");
  });

  it("mixes dark accent text 60% toward white", () => {
    expect(deriveAccentTextColor("#2f80ed", "dark")).toBe("#acccf8");
    expect(deriveAccentTextColor("#000000", "dark")).toBe("#999999");
  });

  it("keeps the darkest accent text readable on a dark content surface", () => {
    expect(
      getContrastRatio(deriveAccentTextColor("#000000", "dark"), "#202126"),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("uses a light foreground for a dark accent", () => {
    expect(deriveAccentContrastColor("#29104a")).toBe("#ffffff");
  });

  it("uses a dark foreground for a very light accent", () => {
    expect(deriveAccentContrastColor("#fff4b8")).toBe("#111827");
  });
});

function getContrastRatio(first: string, second: string) {
  const lighter = Math.max(getLuminance(first), getLuminance(second));
  const darker = Math.min(getLuminance(first), getLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

function getLuminance(hexColor: string) {
  const channels = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hexColor.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (channels[0] ?? 0) +
    0.7152 * (channels[1] ?? 0) +
    0.0722 * (channels[2] ?? 0)
  );
}
