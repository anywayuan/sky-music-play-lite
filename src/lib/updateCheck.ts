import { fetch } from "@tauri-apps/plugin-http";

export type UpdateManifest = {
  latestVersion: string;
  releaseUrl: string;
  title?: string;
  notes?: string | string[];
  updateKind?: UpdateKind;
};

export type UpdateKind = "alpha" | "recommended";

export type UpdateInfo = {
  latestVersion: string;
  releaseUrl: string;
  title?: string;
  notes: string[];
  updateKind: UpdateKind;
};

export type UpdateCheckFailureStage = "app" | "api" | "release-page";
export type UpdateCheckFailureCode =
  | "rate_limited"
  | "not_found"
  | "http_error"
  | "timeout"
  | "network_error"
  | "invalid_response"
  | "invalid_version"
  | "unexpected";

export type UpdateCheckFailure = {
  code: UpdateCheckFailureCode;
  stage: UpdateCheckFailureStage;
  status?: number;
};

export type UpdateCheckOutcome =
  | { status: "available"; update: UpdateInfo }
  | { status: "up-to-date" }
  | { status: "failed"; failures: UpdateCheckFailure[] };

type UpdateCheckOptions = {
  currentVersion: string;
  manifestUrl: string;
  allowedReleaseUrlPrefix: string;
  releaseRedirectUrl?: string;
  requestTimeoutMs?: number;
};

type UpdateAttemptResult =
  | { failure?: undefined; outcome: UpdateCheckOutcome }
  | { failure: UpdateCheckFailure; outcome?: undefined };

type ParsedVersion = {
  core: [number, number, number];
  prerelease: string[] | null;
};

export const defaultUpdateRequestTimeoutMs = 8000;

class UpdateRequestTimeoutError extends Error {}

export function compareSemverLike(
  currentVersion: string,
  latestVersion: string,
): number | null {
  const current = parseSemverLike(currentVersion);
  const latest = parseSemverLike(latestVersion);

  if (current === null || latest === null) {
    return null;
  }

  for (let index = 0; index < current.core.length; index += 1) {
    if (current.core[index] < latest.core[index]) {
      return -1;
    }

    if (current.core[index] > latest.core[index]) {
      return 1;
    }
  }

  return comparePrerelease(current.prerelease, latest.prerelease);
}

export async function checkForUpdate(
  options: UpdateCheckOptions,
): Promise<UpdateInfo | null> {
  const outcome = await checkForUpdateResult(options);
  return outcome.status === "available" ? outcome.update : null;
}

export async function checkForUpdateResult(
  options: UpdateCheckOptions,
): Promise<UpdateCheckOutcome> {
  const manifestAttempt = await fetchManifestUpdateAttempt(
    options.manifestUrl,
    options,
  );

  if (manifestAttempt.outcome !== undefined) {
    return manifestAttempt.outcome;
  }

  const failures: UpdateCheckFailure[] = [manifestAttempt.failure];

  if (options.releaseRedirectUrl !== undefined) {
    const redirectAttempt = await fetchReleaseRedirectAttempt(options);

    if (redirectAttempt.outcome !== undefined) {
      return redirectAttempt.outcome;
    }

    failures.push(redirectAttempt.failure);
  }

  return { status: "failed", failures };
}

export function formatUpdateCheckFailureDiagnostics(
  failures: UpdateCheckFailure[],
): string {
  if (failures.length === 0) {
    return "unknown";
  }

  return failures
    .map(({ code, stage, status }) => {
      const statusSuffix =
        status === undefined ? "" : ` (HTTP ${status})`;
      return `${stage}:${code}${statusSuffix}`;
    })
    .join("; ");
}

async function fetchManifestUpdateAttempt(
  manifestUrl: string,
  options: UpdateCheckOptions,
): Promise<UpdateAttemptResult> {
  try {
    return await runWithRequestTimeout(
      options.requestTimeoutMs ?? defaultUpdateRequestTimeoutMs,
      async (signal) => {
        const response = await fetch(manifestUrl, {
          method: "GET",
          signal,
        });

        if (!response.ok) {
          return createHttpFailure("api", response.status);
        }

        let payload: unknown;
        try {
          payload = await response.json();
        } catch (error) {
          if (signal.aborted || !(error instanceof SyntaxError)) {
            throw error;
          }

          console.warn("[update-check] response parse failed", error);
          return createAttemptFailure("api", "invalid_response");
        }

        try {
          const manifest =
            validateUpdateManifest(payload, options.allowedReleaseUrlPrefix) ??
            validateGitHubRelease(payload, options.allowedReleaseUrlPrefix);

          if (manifest === null) {
            return createAttemptFailure("api", "invalid_response");
          }

          return getUpdateAttemptResult("api", options.currentVersion, manifest);
        } catch (error) {
          console.warn("[update-check] validation failed", error);
          return createAttemptFailure("api", "invalid_response");
        }
      },
    );
  } catch (error) {
    console.warn("[update-check] failed", error);
    return createAttemptFailure("api", getRequestFailureCode(error));
  }
}

async function fetchReleaseRedirectAttempt(
  options: UpdateCheckOptions,
): Promise<UpdateAttemptResult> {
  const releaseRedirectUrl = options.releaseRedirectUrl;

  if (releaseRedirectUrl === undefined) {
    return createAttemptFailure("release-page", "unexpected");
  }

  try {
    return await runWithRequestTimeout(
      options.requestTimeoutMs ?? defaultUpdateRequestTimeoutMs,
      async (signal) => {
        // The unauthenticated GitHub API is rate limited per egress IP. The
        // public release redirect has no API quota and resolves to the latest
        // tag URL.
        const response = await fetch(releaseRedirectUrl, {
          method: "HEAD",
          signal,
        });

        if (!response.ok) {
          return createHttpFailure("release-page", response.status);
        }

        const manifest = validateReleaseRedirect(
          response.url,
          options.allowedReleaseUrlPrefix,
        );

        if (manifest === null) {
          return createAttemptFailure("release-page", "invalid_response");
        }

        return getUpdateAttemptResult(
          "release-page",
          options.currentVersion,
          manifest,
        );
      },
    );
  } catch (error) {
    console.warn("[update-check] release redirect failed", error);
    return createAttemptFailure(
      "release-page",
      getRequestFailureCode(error),
    );
  }
}

function getUpdateAttemptResult(
  stage: UpdateCheckFailureStage,
  currentVersion: string,
  manifest: UpdateInfo,
): UpdateAttemptResult {
  const comparison = compareSemverLike(
    currentVersion,
    manifest.latestVersion,
  );

  if (comparison === null) {
    return createAttemptFailure(stage, "invalid_version");
  }

  return {
    outcome:
      comparison === -1
        ? { status: "available", update: manifest }
        : { status: "up-to-date" },
  };
}

async function runWithRequestTimeout<T>(
  timeoutMs: number,
  request: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let didTimeout = false;
  const timeout = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await request(controller.signal);
  } catch (error) {
    if (didTimeout) {
      throw new UpdateRequestTimeoutError();
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function getRequestFailureCode(
  error: unknown,
): UpdateCheckFailureCode {
  if (error instanceof UpdateRequestTimeoutError) {
    return "timeout";
  }

  if (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  ) {
    return "timeout";
  }

  return "network_error";
}

function createHttpFailure(
  stage: UpdateCheckFailureStage,
  status: number,
): UpdateAttemptResult {
  const code: UpdateCheckFailureCode =
    status === 403 || status === 429
      ? "rate_limited"
      : status === 404
        ? "not_found"
        : "http_error";

  return {
    failure: {
      code,
      stage,
      ...(typeof status === "number" && status > 0 ? { status } : {}),
    },
  };
}

function createAttemptFailure(
  stage: UpdateCheckFailureStage,
  code: UpdateCheckFailureCode,
): UpdateAttemptResult {
  return { failure: { code, stage } };
}

function validateReleaseRedirect(
  finalUrl: unknown,
  allowedReleaseUrlPrefix: string,
): UpdateInfo | null {
  if (typeof finalUrl !== "string") {
    return null;
  }

  const normalizedPrefix = allowedReleaseUrlPrefix.replace(/\/+$/, "");
  const tagPrefix = `${normalizedPrefix}/tag/`;

  if (!finalUrl.startsWith(tagPrefix)) {
    return null;
  }

  const tag = finalUrl.slice(tagPrefix.length).split(/[?#]/, 1)[0];
  if (tag === undefined || tag.length === 0 || tag.includes("/")) {
    return null;
  }

  const latestVersion = tag.replace(/^[vV]/, "");
  if (parseSemverLike(latestVersion) === null) {
    return null;
  }

  return {
    latestVersion,
    releaseUrl: finalUrl.split(/[?#]/, 1)[0],
    notes: [],
    updateKind: inferUpdateKind({ latestVersion }),
  };
}

function validateUpdateManifest(
  value: unknown,
  allowedReleaseUrlPrefix: string,
): UpdateInfo | null {
  if (!isRecord(value)) {
    return null;
  }

  const latestVersion = readRequiredString(value.latestVersion);
  const releaseUrl = readRequiredString(value.releaseUrl);

  if (
    latestVersion === null ||
    releaseUrl === null ||
    !releaseUrl.startsWith(allowedReleaseUrlPrefix)
  ) {
    return null;
  }

  const title = readOptionalString(value.title);
  const notes = readOptionalNotes(value.notes);
  const updateKind = readOptionalUpdateKind(value.updateKind);

  if (title === null || notes === null || updateKind === null) {
    return null;
  }

  return {
    latestVersion,
    releaseUrl,
    ...(title === undefined ? {} : { title }),
    notes: notes ?? [],
    updateKind:
      updateKind ??
      inferUpdateKind({
        latestVersion,
        title,
      }),
  };
}

function validateGitHubRelease(
  value: unknown,
  allowedReleaseUrlPrefix: string,
): UpdateInfo | null {
  if (!isRecord(value) || value.draft === true) {
    return null;
  }

  const tagName = readRequiredString(value.tag_name);
  const releaseUrl = readRequiredString(value.html_url);

  if (
    tagName === null ||
    releaseUrl === null ||
    !releaseUrl.startsWith(allowedReleaseUrlPrefix)
  ) {
    return null;
  }

  const latestVersion = tagName.replace(/^[vV]/, "");
  if (latestVersion.length === 0) {
    return null;
  }

  const rawTitle = readOptionalString(value.name);
  const notes = readGitHubReleaseNotes(value.body);

  if (rawTitle === null || notes === null) {
    return null;
  }

  const title = rawTitle?.trim() || undefined;

  return {
    latestVersion,
    releaseUrl,
    ...(title === undefined ? {} : { title }),
    notes,
    updateKind: inferUpdateKind({ latestVersion, title }),
  };
}

function readGitHubReleaseNotes(value: unknown): string[] | null {
  if (value === undefined || value === null) {
    return [];
  }

  if (typeof value !== "string") {
    return null;
  }

  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line))
    .map((line) =>
      line
        .replace(/^[-*]\s+/, "")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

function parseSemverLike(version: string): ParsedVersion | null {
  const match = version
    .trim()
    .match(
      /^[vV]?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/,
    );

  if (match === null) {
    return null;
  }

  const core = [Number(match[1]), Number(match[2]), Number(match[3])] as [
    number,
    number,
    number,
  ];

  if (core.some((part) => !Number.isSafeInteger(part))) {
    return null;
  }

  return {
    core,
    prerelease: match[4]?.split(".") ?? null,
  };
}

function comparePrerelease(
  current: string[] | null,
  latest: string[] | null,
) {
  if (current === null && latest === null) {
    return 0;
  }

  if (current === null) {
    return 1;
  }

  if (latest === null) {
    return -1;
  }

  const length = Math.max(current.length, latest.length);

  for (let index = 0; index < length; index += 1) {
    const currentPart = current[index];
    const latestPart = latest[index];

    if (currentPart === undefined) {
      return -1;
    }

    if (latestPart === undefined) {
      return 1;
    }

    if (currentPart === latestPart) {
      continue;
    }

    const currentNumber = /^\d+$/.test(currentPart)
      ? Number(currentPart)
      : null;
    const latestNumber = /^\d+$/.test(latestPart)
      ? Number(latestPart)
      : null;

    if (currentNumber !== null && latestNumber !== null) {
      return currentNumber < latestNumber ? -1 : 1;
    }

    if (currentNumber !== null) {
      return -1;
    }

    if (latestNumber !== null) {
      return 1;
    }

    return currentPart < latestPart ? -1 : 1;
  }

  return 0;
}

function readRequiredString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function readOptionalString(value: unknown): string | undefined | null {
  if (value === undefined) {
    return undefined;
  }

  return typeof value === "string" ? value : null;
}

function readOptionalNotes(value: unknown): string[] | undefined | null {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === "string") {
    return value.trim().length > 0 ? [value] : [];
  }

  if (Array.isArray(value)) {
    const notes = value
      .map((note) => (typeof note === "string" ? note.trim() : null))
      .filter((note): note is string => note !== null && note.length > 0);

    return notes.length === value.length ? notes : null;
  }

  return null;
}

function readOptionalUpdateKind(value: unknown): UpdateKind | undefined | null {
  if (value === undefined) {
    return undefined;
  }

  return value === "alpha" || value === "recommended" ? value : null;
}

function inferUpdateKind({
  latestVersion,
  title,
}: {
  latestVersion: string;
  title?: string;
}): UpdateKind {
  const searchableText = `${latestVersion} ${title ?? ""}`;

  return searchableText.toLowerCase().includes("alpha")
    ? "alpha"
    : "recommended";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
