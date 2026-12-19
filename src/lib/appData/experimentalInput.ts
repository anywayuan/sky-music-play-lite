// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import {
  type ExperimentalInputPreferences,
  type PersistedAppData,
} from "../../types/appData";
import type { ExperimentalInputMode } from "../../types/experimentalInput";
import {
  defaultExperimentalInputEnabled,
  defaultExperimentalInputMode,
  normalizeTargetWindowCompatibilityProfile,
  normalizeTargetWindowMessageMethod,
} from "../experimentalInputPreferences";
import { clampNumber, isRecord, sanitizeEnum } from "./common";

const experimentalInputModes: ExperimentalInputMode[] = [
  "target-window-message",
  "foreground",
];
const defaultTargetWindowKeyHoldMs = 30;
const targetWindowKeyHoldMinMs = 10;
const targetWindowKeyHoldMaxMs = 200;

export function sanitizeExperimentalInputPreferences(
  rawPreferences: unknown,
): PersistedAppData["experimentalInputPreferences"] | undefined {
  if (!isRecord(rawPreferences)) {
    return undefined;
  }

  return {
    experimentalInputEnabled:
      typeof rawPreferences.experimentalInputEnabled === "boolean"
        ? rawPreferences.experimentalInputEnabled
        : defaultExperimentalInputEnabled,
    experimentalInputMode: sanitizeEnum(
      rawPreferences.experimentalInputMode,
      experimentalInputModes,
      defaultExperimentalInputMode,
    ),
    selectedWindowHwnd:
      typeof rawPreferences.selectedWindowHwnd === "string"
        ? rawPreferences.selectedWindowHwnd
        : null,
    selectedWindowSnapshot: sanitizeSelectedWindowSnapshot(
      rawPreferences.selectedWindowSnapshot,
    ),
    targetWindowCompatibilityProfile: normalizeTargetWindowCompatibilityProfile(
      rawPreferences.targetWindowCompatibilityProfile,
    ),
    targetWindowKeyHoldMs: clampNumber(
      Number(rawPreferences.targetWindowKeyHoldMs),
      targetWindowKeyHoldMinMs,
      targetWindowKeyHoldMaxMs,
      defaultTargetWindowKeyHoldMs,
    ),
    targetWindowMessageMethod: normalizeTargetWindowMessageMethod(
      rawPreferences.targetWindowMessageMethod,
    ),
  };
}

function sanitizeSelectedWindowSnapshot(
  rawSnapshot: unknown,
): ExperimentalInputPreferences["selectedWindowSnapshot"] {
  if (!isRecord(rawSnapshot) || typeof rawSnapshot.hwnd !== "string") {
    return undefined;
  }

  return {
    className:
      typeof rawSnapshot.className === "string" ? rawSnapshot.className : "",
    hwnd: rawSnapshot.hwnd,
    processName:
      typeof rawSnapshot.processName === "string"
        ? rawSnapshot.processName
        : undefined,
    title: typeof rawSnapshot.title === "string" ? rawSnapshot.title : "",
  };
}
