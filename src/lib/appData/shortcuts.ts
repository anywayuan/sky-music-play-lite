// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import {
  defaultPlaybackShortcuts,
  type PlaybackShortcutBinding,
  type PlaybackShortcutAction,
  type PlaybackShortcuts,
} from "../../types/playbackShortcuts";
import {
  isModifierShortcutCode,
  normalizeGlobalPlaybackShortcutScope,
} from "../playbackShortcuts";
import { isRecord } from "./common";

export function sanitizePlaybackShortcuts(
  rawPlaybackShortcuts: unknown,
): PlaybackShortcuts {
  const playbackShortcuts = isRecord(rawPlaybackShortcuts)
    ? rawPlaybackShortcuts
    : {};

  return {
    manualStep: sanitizeManualPlaybackShortcutBinding(
      playbackShortcuts.manualStep,
    ),
    next: sanitizeRequiredPlaybackShortcutBinding(
      playbackShortcuts.next,
      defaultPlaybackShortcuts.next,
      "next",
    ),
    pauseResume: sanitizeRequiredPlaybackShortcutBinding(
      playbackShortcuts.pauseResume,
      defaultPlaybackShortcuts.pauseResume,
      "pauseResume",
    ),
    stop: sanitizeRequiredPlaybackShortcutBinding(
      playbackShortcuts.stop,
      defaultPlaybackShortcuts.stop,
      "stop",
    ),
  };
}

function sanitizeRequiredPlaybackShortcutBinding(
  rawBinding: unknown,
  defaultBinding: PlaybackShortcutBinding,
  action: PlaybackShortcutAction,
): PlaybackShortcutBinding {
  const binding =
    typeof rawBinding === "string"
      ? rawBinding
      : isRecord(rawBinding)
        ? rawBinding
        : null;

  if (binding === null) {
    return { ...defaultBinding };
  }

  return sanitizePlaybackShortcutBinding(binding, defaultBinding, action);
}

function sanitizeManualPlaybackShortcutBinding(
  rawBinding: unknown,
): PlaybackShortcutBinding | null {
  if (!isRecord(rawBinding)) return null;

  const code =
    typeof rawBinding.code === "string" ? rawBinding.code.trim() : "";
  if (code === "" || isModifierShortcutCode(code)) return null;
  if (rawBinding.scope !== "in-app" && rawBinding.scope !== "global") {
    return null;
  }

  return normalizeGlobalPlaybackShortcutScope({
    alt: rawBinding.alt === true,
    code,
    ctrl: rawBinding.ctrl === true,
    shift: rawBinding.shift === true,
    scope: rawBinding.scope,
  });
}

function sanitizePlaybackShortcutBinding(
  rawBinding: string | Record<string, unknown>,
  defaultBinding: PlaybackShortcutBinding,
  action: PlaybackShortcutAction,
): PlaybackShortcutBinding {
  const code =
    typeof rawBinding === "string"
      ? rawBinding.trim()
      : typeof rawBinding.code === "string"
        ? rawBinding.code.trim()
        : "";
  if (code === "") {
    return { ...defaultBinding };
  }
  if (isModifierShortcutCode(code)) {
    return { ...defaultBinding };
  }

  if (typeof rawBinding === "string") {
    return sanitizeLegacyPlaybackShortcutBinding(
      action,
      code,
      action === "stop" ? "global" : "in-app",
      defaultBinding,
    );
  }

  const scope =
    rawBinding.scope === "in-app" || rawBinding.scope === "global"
      ? rawBinding.scope
      : defaultBinding.scope;
  const hasModifierFields =
    "ctrl" in rawBinding || "alt" in rawBinding || "shift" in rawBinding;

  if (!hasModifierFields) {
    return sanitizeLegacyPlaybackShortcutBinding(
      action,
      code,
      scope,
      defaultBinding,
    );
  }

  return normalizeGlobalPlaybackShortcutScope({
    alt: rawBinding.alt === true,
    code,
    ctrl: rawBinding.ctrl === true,
    shift: rawBinding.shift === true,
    scope,
  });
}

function sanitizeLegacyPlaybackShortcutBinding(
  action: PlaybackShortcutAction,
  code: string,
  scope: PlaybackShortcutBinding["scope"],
  defaultBinding: PlaybackShortcutBinding,
) {
  const isOldDefault =
    (action === "pauseResume" && code === "Space" && scope === "in-app") ||
    (action === "next" && code === "ArrowRight" && scope === "in-app") ||
    (action === "stop" && code === "F9" && scope === "global");

  if (isOldDefault) {
    return { ...defaultBinding };
  }

  return normalizeGlobalPlaybackShortcutScope({
    alt: false,
    code,
    ctrl: false,
    shift: false,
    scope,
  });
}
