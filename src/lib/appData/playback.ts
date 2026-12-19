// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import {
  normalizePreviewVolume,
  type PreviewAudioPreferences,
} from "../previewAudioPreferences";
import type { PersistedAppData } from "../../types/appData";
import {
  defaultNoteIntervalDelayMs,
  defaultPlaybackMode,
  defaultPlaybackSpeed,
  normalizeNoteIntervalDelay,
  normalizePlaybackSpeed,
  playbackModes,
} from "../../types/playbackOptions";
import { isRecord, sanitizeEnum } from "./common";

export function sanitizePlaybackSettings(
  rawPlaybackSettings: unknown,
): PersistedAppData["playbackSettings"] {
  const playbackSettings = isRecord(rawPlaybackSettings)
    ? rawPlaybackSettings
    : {};

  const previewAudio = playbackSettings.previewAudio;
  return {
    ...(isRecord(previewAudio) && { previewAudio: sanitizePreviewAudio(previewAudio) }),
    isShuffleEnabled:
      typeof playbackSettings.isShuffleEnabled === "boolean"
        ? playbackSettings.isShuffleEnabled
        : false,
    noteIntervalDelayMs: normalizeNoteIntervalDelay(
      Number(playbackSettings.noteIntervalDelayMs),
      defaultNoteIntervalDelayMs,
    ),
    playbackMode: sanitizeEnum(
      playbackSettings.playbackMode,
      playbackModes,
      defaultPlaybackMode,
    ),
    playbackSpeed: normalizePlaybackSpeed(
      Number(playbackSettings.playbackSpeed),
      defaultPlaybackSpeed,
    ),
  };
}

export function sanitizePreviewAudio(value: Record<string, unknown>): PreviewAudioPreferences {
  return {
    volume: normalizePreviewVolume(value.volume),
    muted: value.muted !== false,
    ...(typeof value.instrumentId === "string" && /^(piano|guitar|[0-9a-f]{32})$/.test(value.instrumentId)
      ? { instrumentId: value.instrumentId }
      : {}),
  };
}
