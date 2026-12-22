// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import type { LibraryCategoryId } from "../../components/AppShell";
import type { LanguageCode } from "../../i18n/uiText";
import { appDataVersion, type PersistedAppData } from "../../types/appData";
import type { KeyMapping } from "../../types/keyMapping";
import {
  normalizeNoteIntervalDelay,
  normalizePlaybackSpeed,
  type PlaybackMode,
} from "../../types/playbackOptions";
import type { PlaybackShortcuts } from "../../types/playbackShortcuts";
import type {
  LikedSongEntry,
  LocalLibrarySong,
  MigrationFallbackSongs,
  UserPlaylist,
} from "../../types/library";
import {
  createDefaultV1ToV2UpgradePreferences,
  sanitizeV1ToV2UpgradePreferences,
} from "../v1ToV2UpgradePreferences";
import type { V1ToV2UpgradePreferences } from "../../types/v1ToV2Upgrade";
import { defaultAccentColor, normalizeAccentColor } from "../accentColor";
import { defaultUiScale, normalizeUiScale, type UiScale } from "../uiScale";
import {
  defaultThemeMode,
  normalizeThemeMode,
  type ThemeMode,
} from "../themeMode";
import { sanitizeLibrarySorting } from "../librarySorting";
import type { LibrarySortingPreferences } from "../../types/librarySorting";
import type { PreviewAudioPreferences } from "../previewAudioPreferences";
import { normalizeExperimentalInputPreferences } from "../experimentalInputPreferences";
import { isRecord, sanitizeEnum } from "./common";
import { getPersistedAppDataVersion } from "./version";
import { sanitizePlaybackShortcuts } from "./shortcuts";
import { sanitizePlaybackSettings, sanitizePreviewAudio } from "./playback";
import { sanitizeExperimentalInputPreferences } from "./experimentalInput";
import { sanitizeKeyMapping } from "./keyMapping";
import { sanitizeLibraryForVersion, sanitizeV3Library } from "./library/songs";
import {
  sanitizeLikedSongs,
  sanitizePlaylists,
  sanitizeSelectedPlaylistId,
  sanitizeSelectedSongIndex,
} from "./library/collections";

const languageCodes: LanguageCode[] = ["zh-CN", "en-US"];
const libraryCategoryIds: LibraryCategoryId[] = [
  "built-in",
  "local-imports",
  "converted",
  "playlists",
  "liked",
];

export const defaultConfirmBeforeExit = true;

export function sanitizePersistedAppData(
  rawData: unknown,
): PersistedAppData | null {
  if (!isRecord(rawData)) {
    return null;
  }

  const rawVersion = getPersistedAppDataVersion(rawData);

  if (rawVersion === null) {
    return null;
  }

  const rawLibrary = isRecord(rawData.library) ? rawData.library : {};
  const { librarySongs, migrationFallbackSongs } = sanitizeLibraryForVersion(
    rawVersion,
    rawLibrary,
  );
  const likedSongs = sanitizeLikedSongs(rawLibrary.likedSongs, null);
  const playlists = sanitizePlaylists(rawLibrary.playlists, null);
  const selectedPlaylistId = sanitizeSelectedPlaylistId(
    rawLibrary.selectedPlaylistId,
    playlists,
  );

  return {
    accentColor: normalizeAccentColor(rawData.accentColor),
    alwaysOnTop:
      typeof rawData.alwaysOnTop === "boolean"
        ? rawData.alwaysOnTop
        : false,
    appDataVersion,
    confirmBeforeExit:
      typeof rawData.confirmBeforeExit === "boolean"
        ? rawData.confirmBeforeExit
        : defaultConfirmBeforeExit,
    ...(typeof rawData.importedScoreStoragePath === "string" &&
    rawData.importedScoreStoragePath.trim().length > 0
      ? { importedScoreStoragePath: rawData.importedScoreStoragePath }
      : {}),
    experimentalInputPreferences:
      sanitizeExperimentalInputPreferences(
        rawData.experimentalInputPreferences,
      ),
    keyMapping: sanitizeKeyMapping(rawData.keyMapping),
    language: sanitizeEnum(rawData.language, languageCodes, "zh-CN"),
    library: {
      sorting: sanitizeLibrarySorting(rawLibrary.sorting, playlists),
      librarySongs,
      likedSongs,
      ...(Object.keys(migrationFallbackSongs).length > 0
        ? { migrationFallbackSongs }
        : {}),
      playlists,
      selectedLibraryCategory: sanitizeEnum(
        rawLibrary.selectedLibraryCategory,
        libraryCategoryIds,
        "local-imports",
      ),
      selectedPlaylistId,
      selectedSongIndex: sanitizeSelectedSongIndex(
        rawLibrary.selectedSongIndex,
        librarySongs.length,
      ),
    },
    playbackShortcuts: sanitizePlaybackShortcuts(rawData.playbackShortcuts),
    playbackSettings: sanitizePlaybackSettings(rawData.playbackSettings),
    themeMode: normalizeThemeMode(rawData.themeMode),
    uiScale: normalizeUiScale(rawData.uiScale),
    v1ToV2UpgradePreferences: sanitizeV1ToV2UpgradePreferences(
      rawData.v1ToV2UpgradePreferences,
    ),
  };
}

export function buildPersistedAppData({
  accentColor = defaultAccentColor,
  alwaysOnTop = false,
  confirmBeforeExit = defaultConfirmBeforeExit,
  experimentalInputPreferences,
  librarySongs,
  librarySorting = {},
  likedSongs,
  isShuffleEnabled,
  importedScoreStoragePath,
  keyMapping,
  language,
  migrationFallbackSongs = {},
  noteIntervalDelayMs,
  playbackMode,
  playbackShortcuts,
  playbackSpeed,
  previewAudio,
  playlists,
  validCollectionSongIds,
  selectedLibraryCategory,
  selectedPlaylistId,
  selectedSongIndex,
  themeMode = defaultThemeMode,
  uiScale = defaultUiScale,
  v1ToV2UpgradePreferences =
    createDefaultV1ToV2UpgradePreferences(),
}: {
  accentColor?: string;
  alwaysOnTop?: boolean;
  confirmBeforeExit?: boolean;
  experimentalInputPreferences?: PersistedAppData["experimentalInputPreferences"];
  librarySongs: LocalLibrarySong[];
  librarySorting?: LibrarySortingPreferences;
  likedSongs: LikedSongEntry[];
  isShuffleEnabled: boolean;
  importedScoreStoragePath?: string;
  keyMapping: KeyMapping;
  language: LanguageCode;
  migrationFallbackSongs?: MigrationFallbackSongs;
  noteIntervalDelayMs: number;
  playbackMode: PlaybackMode;
  playbackShortcuts: PlaybackShortcuts;
  playbackSpeed: number;
  previewAudio?: PreviewAudioPreferences;
  playlists: UserPlaylist[];
  validCollectionSongIds?: string[];
  selectedLibraryCategory: LibraryCategoryId;
  selectedPlaylistId: string | null;
  selectedSongIndex: number | null;
  themeMode?: ThemeMode;
  uiScale?: UiScale;
  v1ToV2UpgradePreferences?: V1ToV2UpgradePreferences;
}): PersistedAppData {
  const sanitizedLibrary = sanitizeV3Library(
    librarySongs,
    migrationFallbackSongs,
  );
  const sanitizedLibrarySongs = sanitizedLibrary.librarySongs;
  const validSongIds = new Set(
    sanitizedLibrarySongs.map((librarySong) => librarySong.id),
  );
  const validCollectionSongIdSet = new Set(
    validCollectionSongIds ?? Array.from(validSongIds),
  );
  const sanitizedPlaylists = sanitizePlaylists(
    playlists,
    validCollectionSongIdSet,
  );

  return {
    accentColor: normalizeAccentColor(accentColor),
    alwaysOnTop,
    appDataVersion,
    confirmBeforeExit,
    ...(importedScoreStoragePath === undefined
      ? {}
      : { importedScoreStoragePath }),
    experimentalInputPreferences:
      experimentalInputPreferences === undefined
        ? undefined
        : normalizeExperimentalInputPreferences(experimentalInputPreferences),
    keyMapping: sanitizeKeyMapping(keyMapping),
    language,
    library: {
      sorting: sanitizeLibrarySorting(librarySorting, sanitizedPlaylists, validCollectionSongIdSet),
      librarySongs: sanitizedLibrarySongs,
      likedSongs: sanitizeLikedSongs(likedSongs, validCollectionSongIdSet),
      ...(Object.keys(sanitizedLibrary.migrationFallbackSongs).length > 0
        ? {
            migrationFallbackSongs:
              sanitizedLibrary.migrationFallbackSongs,
          }
        : {}),
      playlists: sanitizedPlaylists,
      selectedLibraryCategory,
      selectedPlaylistId: sanitizeSelectedPlaylistId(
        selectedPlaylistId,
        sanitizedPlaylists,
      ),
      selectedSongIndex: sanitizeSelectedSongIndex(
        selectedSongIndex,
        sanitizedLibrarySongs.length,
      ),
    },
    playbackShortcuts: sanitizePlaybackShortcuts(playbackShortcuts),
    playbackSettings: {
      ...(previewAudio && { previewAudio: sanitizePreviewAudio(previewAudio) }),
      isShuffleEnabled,
      noteIntervalDelayMs: normalizeNoteIntervalDelay(noteIntervalDelayMs),
      playbackMode,
      playbackSpeed: normalizePlaybackSpeed(playbackSpeed),
    },
    themeMode: normalizeThemeMode(themeMode),
    uiScale: normalizeUiScale(uiScale),
    v1ToV2UpgradePreferences: sanitizeV1ToV2UpgradePreferences(
      v1ToV2UpgradePreferences,
    ),
  };
}
