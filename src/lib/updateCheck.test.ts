import { fetch } from "@tauri-apps/plugin-http";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkForUpdate,
  checkForUpdateResult,
  compareSemverLike,
  formatUpdateCheckFailureDiagnostics,
} from "./updateCheck";

vi.mock("@tauri-apps/plugin-http", () => ({
  fetch: vi.fn(),
}));

const mockedFetch = vi.mocked(fetch);
const allowedReleaseUrlPrefix =
  "https://github.com/anywayuan/sky-music-play-lite/releases/";

beforeEach(() => {
  mockedFetch.mockReset();
});

describe("compareSemverLike", () => {
  it("detects newer patch, minor, and major versions", () => {
    expect(compareSemverLike("0.1.2", "0.1.3")).toBe(-1);
    expect(compareSemverLike("0.1.2", "0.2.0")).toBe(-1);
    expect(compareSemverLike("0.1.2", "1.0.0")).toBe(-1);
  });

  it("detects equal versions", () => {
    expect(compareSemverLike("0.1.2", "0.1.2")).toBe(0);
  });

  it("detects when the current version is newer", () => {
    expect(compareSemverLike("0.2.0", "0.1.9")).toBe(1);
  });

  it("supports v-prefixed versions", () => {
    expect(compareSemverLike("v0.1.2", "0.1.3")).toBe(-1);
  });

  it("orders prerelease versions before stable releases", () => {
    expect(compareSemverLike("0.2.0-alpha.1", "0.2.0-alpha.2")).toBe(-1);
    expect(compareSemverLike("0.2.0-alpha.1", "0.2.0")).toBe(-1);
    expect(compareSemverLike("0.2.0", "0.2.0-alpha.1")).toBe(1);
  });

  it("returns null for invalid versions", () => {
    expect(compareSemverLike("bad", "0.2.0")).toBeNull();
    expect(compareSemverLike("0.1", "0.2.0")).toBeNull();
  });
});

describe("checkForUpdate", () => {
  it("returns update info for a newer valid manifest", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        latestVersion: "0.2.0",
        releaseUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
        title: "SkyMusicPlay Lite v0.2.0",
        notes: ["A", "B"],
        updateKind: "recommended",
      }),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      latestVersion: "0.2.0",
      releaseUrl:
        "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
      title: "SkyMusicPlay Lite v0.2.0",
      notes: ["A", "B"],
      updateKind: "recommended",
    });
  });

  it("reads the latest GitHub release response", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        tag_name: "v0.2.0",
        name: "SkyMusicPlay Lite v0.2.0",
        html_url:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
        draft: false,
        body: "## 更新\n\n- 修复 `A`\n- **优化** B\n",
      }),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl:
          "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      latestVersion: "0.2.0",
      releaseUrl:
        "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
      title: "SkyMusicPlay Lite v0.2.0",
      notes: ["修复 A", "优化 B"],
      updateKind: "recommended",
    });
  });

  it("returns null when the response is not ok", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toBeNull();
  });

  it("returns null when the release URL is not allowed", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        latestVersion: "0.2.0",
        releaseUrl: "https://example.com/test",
      }),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toBeNull();
  });

  it("returns null when the latest version is not newer", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        latestVersion: "0.2.0",
        releaseUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
      }),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.2.0",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toBeNull();
  });

  it("normalizes a notes string to an array", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        latestVersion: "0.2.0",
        releaseUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
        notes: "Single note",
      }),
    } as Response);

    const result = await checkForUpdate({
      currentVersion: "0.1.2",
      manifestUrl: "https://example.test/latest.json",
      allowedReleaseUrlPrefix,
    });

    expect(result?.notes).toEqual(["Single note"]);
  });

  it("infers alpha update kind from version when updateKind is missing", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        latestVersion: "0.2.0-alpha.1",
        releaseUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0-alpha.1",
      }),
    } as Response);

    const result = await checkForUpdate({
      currentVersion: "0.1.2",
      manifestUrl: "https://example.test/latest.json",
      allowedReleaseUrlPrefix,
    });

    expect(result?.updateKind).toBe("alpha");
  });

  it("returns null for an invalid manifest shape", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ latestVersion: "", releaseUrl: "" }),
    } as Response);

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toBeNull();
  });

  it("returns null when fetch throws", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockedFetch.mockRejectedValue(new Error("network failed"));

    await expect(
      checkForUpdate({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toBeNull();

    warnSpy.mockRestore();
  });
});

describe("checkForUpdateResult", () => {
  it("returns available and up-to-date outcomes for valid releases", async () => {
    const release = {
      latestVersion: "0.2.0",
      releaseUrl:
        "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
    };
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => release,
    } as Response);

    await expect(
      checkForUpdateResult({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      status: "available",
      update: expect.objectContaining(release),
    });

    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => release,
    } as Response);

    await expect(
      checkForUpdateResult({
        currentVersion: "0.2.0",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({ status: "up-to-date" });
  });

  it("returns a failed outcome when the feed request fails", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({}),
    } as Response);

    await expect(
      checkForUpdateResult({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      failures: [{ code: "http_error", stage: "api", status: 500 }],
      status: "failed",
    });
  });

  it("records a timeout and still tries the public release redirect", async () => {
    mockedFetch.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({}),
    } as Response);

    await expect(
      checkForUpdateResult({
        allowedReleaseUrlPrefix,
        currentVersion: "0.1.2",
        manifestUrl: "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest",
        releaseRedirectUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/latest",
        requestTimeoutMs: 10,
      }),
    ).resolves.toEqual({
      failures: [
        { code: "timeout", stage: "api" },
        { code: "http_error", stage: "release-page", status: 503 },
      ],
      status: "failed",
    });
  });

  it("distinguishes malformed JSON from interrupted response bodies", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => {
        throw new SyntaxError("invalid JSON");
      },
    } as unknown as Response);
    await expect(
      checkForUpdateResult({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      failures: [{ code: "invalid_response", stage: "api" }],
      status: "failed",
    });

    mockedFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => {
        throw new TypeError("connection terminated");
      },
    } as unknown as Response);
    await expect(
      checkForUpdateResult({
        currentVersion: "0.1.2",
        manifestUrl: "https://example.test/latest.json",
        allowedReleaseUrlPrefix,
      }),
    ).resolves.toEqual({
      failures: [{ code: "network_error", stage: "api" }],
      status: "failed",
    });
  });

  it("falls back to the public release redirect when the API request is rate limited", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ message: "API rate limit exceeded" }),
    } as Response);
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      url: "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
    } as Response);

    await expect(
      checkForUpdateResult({
        allowedReleaseUrlPrefix,
        currentVersion: "0.1.2",
        manifestUrl: "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest",
        releaseRedirectUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/latest",
      }),
    ).resolves.toEqual({
      status: "available",
      update: {
        latestVersion: "0.2.0",
        releaseUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
        notes: [],
        updateKind: "recommended",
      },
    });
  });

  it("uses the public release redirect for up-to-date and rejects untrusted redirects", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({}),
    } as Response);
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      url: "https://github.com/anywayuan/sky-music-play-lite/releases/tag/v0.2.0",
    } as Response);
    await expect(
      checkForUpdateResult({
        allowedReleaseUrlPrefix,
        currentVersion: "0.2.0",
        manifestUrl: "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest",
        releaseRedirectUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/latest",
      }),
    ).resolves.toEqual({ status: "up-to-date" });

    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({}),
    } as Response);
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      url: "https://example.test/releases/tag/v9.9.9",
    } as Response);
    await expect(
      checkForUpdateResult({
        allowedReleaseUrlPrefix,
        currentVersion: "0.2.0",
        manifestUrl: "https://api.github.com/repos/anywayuan/sky-music-play-lite/releases/latest",
        releaseRedirectUrl:
          "https://github.com/anywayuan/sky-music-play-lite/releases/latest",
      }),
    ).resolves.toEqual({
      failures: [
        { code: "rate_limited", stage: "api", status: 403 },
        { code: "invalid_response", stage: "release-page" },
      ],
      status: "failed",
    });
  });

  it("formats failure diagnostics for the UI and logs", () => {
    expect(
      formatUpdateCheckFailureDiagnostics([
        { code: "rate_limited", stage: "api", status: 403 },
        { code: "timeout", stage: "release-page" },
      ]),
    ).toBe("api:rate_limited (HTTP 403); release-page:timeout");
    expect(formatUpdateCheckFailureDiagnostics([])).toBe("unknown");
  });
});
