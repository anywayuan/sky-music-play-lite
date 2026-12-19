import type { CandidateWindow } from "../../types/experimentalInput";
import type { BackgroundHandoffTiming, SelectedWindowSnapshot } from "./types";

export const defaultTargetWindowKeyHoldMs = 30;
const targetWindowKeyHoldMinMs = 10;
const targetWindowKeyHoldMaxMs = 200;

export function clampTargetWindowKeyHoldMs(keyHoldMs: number) {
  if (!Number.isFinite(keyHoldMs)) {
    return defaultTargetWindowKeyHoldMs;
  }

  return Math.min(
    targetWindowKeyHoldMaxMs,
    Math.max(targetWindowKeyHoldMinMs, Math.round(keyHoldMs)),
  );
}

export function createBackgroundHandoffTiming(
  label: string,
): BackgroundHandoffTiming {
  if (!import.meta.env.DEV) {
    return {
      finish() {},
      mark() {},
    };
  }

  const startedAt = performance.now();
  let previousAt = startedAt;
  const marks: string[] = [];

  return {
    finish(finalLabel) {
      const now = performance.now();

      console.debug(
        `[background-handoff timing] ${label}: ${finalLabel}; total=${(
          now - startedAt
        ).toFixed(1)}ms; ${marks.join("; ")}`,
      );
    },
    mark(markLabel) {
      const now = performance.now();

      marks.push(
        `${markLabel}=+${(now - previousAt).toFixed(1)}ms (${(
          now - startedAt
        ).toFixed(1)}ms)`,
      );
      previousAt = now;
    },
  };
}

export function candidateWindowToSnapshot(
  candidateWindow: CandidateWindow,
): SelectedWindowSnapshot {
  return {
    className: candidateWindow.class_name,
    hwnd: candidateWindow.hwnd,
    processName: candidateWindow.process_name ?? undefined,
    title: candidateWindow.title,
  };
}

export function getTargetLabelFromSnapshot(
  snapshot: SelectedWindowSnapshot,
  hwnd: string,
) {
  if (snapshot?.title) {
    return `${snapshot.title} / HWND ${hwnd}`;
  }

  if (snapshot?.className) {
    return `${snapshot.className} / HWND ${hwnd}`;
  }

  return `HWND ${hwnd}`;
}

export function isTargetWindowInvalidError(errorMessage: string) {
  const normalizedMessage = errorMessage.toLowerCase();

  return (
    normalizedMessage.includes("window") &&
    (normalizedMessage.includes("invalid") ||
      normalizedMessage.includes("no longer available"))
  );
}
