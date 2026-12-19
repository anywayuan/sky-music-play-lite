// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useRef, type RefObject } from "react";
import type { UiText } from "../../i18n/uiText";
import { formatText } from "../../lib/formatText";
import type { ImportedScoreSongLoader } from "../../lib/importedScoreSongLoader";
import {
  getLibrarySongFormatVersion,
  getLibrarySongName,
} from "../../lib/libraryCollections";
import {
  getIsScoreUpgradeInProgress as readScoreUpgradeInProgress,
  runWithScoreUpgradeInProgress,
} from "../../lib/scoreUpgradeOperation";
import { saveImportedScoreSong as saveImportedScoreSongFile } from "../../lib/tauriApi";
import type { V1ToV2ConversionOptions } from "../../lib/v1ToV2Conversion";
import {
  createV2LocalLibraryCopy,
  getV2UpgradeDuplicateNotice,
} from "../../lib/v1ToV2LibraryUpgrade";
import type {
  LibrarySong,
  LibrarySongId,
  LocalLibrarySong,
} from "../../types/library";
import type { Song } from "../../types/score";
import {
  formatUpgradeError,
  getConversionFailureMessage,
} from "./scoreLibraryErrors";
import type { UpgradeSongToV2Result } from "./types";

type UpgradeSongToV2ExecutionOptions = {
  getBlockedMessage?: () => string | null;
  resolvedSourceSong?: Song;
};

type UseScoreLibraryUpgradeOptions = {
  appendLog: (entry: string) => void;
  applyCreatedScoreToLibrary: (librarySong: LocalLibrarySong) => void;
  importedScoreSongLoaderRef: RefObject<ImportedScoreSongLoader>;
  librarySongsRef: RefObject<LibrarySong[]>;
  resolveLibrarySong: (
    songIndex: number,
    options: { shouldLogFailure: boolean },
  ) => Promise<Song | null>;
  showNotice?: (message: string) => void;
  text: UiText;
};

export function useScoreLibraryUpgrade({
  appendLog,
  applyCreatedScoreToLibrary,
  importedScoreSongLoaderRef,
  librarySongsRef,
  resolveLibrarySong,
  showNotice,
  text,
}: UseScoreLibraryUpgradeOptions) {
  const isScoreUpgradeInProgressRef = useRef(false);

  async function handleUpgradeSongToV2(
    sourceSongId: LibrarySongId,
    conversionOptions: V1ToV2ConversionOptions,
    executionOptions: UpgradeSongToV2ExecutionOptions = {},
  ): Promise<UpgradeSongToV2Result> {
    if (getIsScoreUpgradeInProgress()) {
      return reportUpgradeFailure(text.logs.scoreUpgradeAlreadyInProgress);
    }

    const sourceLibrarySong = librarySongsRef.current.find(
      (librarySong) => librarySong.id === sourceSongId,
    );

    if (!sourceLibrarySong) {
      return reportUpgradeFailure(
        formatText(text.logs.scoreUpgradeSourceLoadFailed, {
          songName: text.logs.queueUnknownSong,
        }),
      );
    }

    const knownFormatVersion =
      getLibrarySongFormatVersion(sourceLibrarySong);

    if (knownFormatVersion !== 1) {
      return reportUpgradeFailure(
        knownFormatVersion === 2
          ? text.logs.scoreUpgradeAlreadyV2
          : text.logs.scoreUpgradeUnknownFormat,
      );
    }

    const blockedMessage = executionOptions.getBlockedMessage?.() ?? null;

    if (blockedMessage !== null) {
      return reportUpgradeFailure(blockedMessage);
    }

    return runWithScoreUpgradeInProgress(
      isScoreUpgradeInProgressRef,
      async () => {
        const result = await createV2LocalLibraryCopy({
          conversionOptions,
          getExistingLibrarySongs: () => librarySongsRef.current,
          isMutationBlocked: () =>
            (executionOptions.getBlockedMessage?.() ?? null) !== null,
          loadSourceSong: () => {
            if (executionOptions.resolvedSourceSong) {
              return Promise.resolve(
                executionOptions.resolvedSourceSong,
              );
            }

            const currentSongIndex = librarySongsRef.current.findIndex(
              (librarySong) => librarySong.id === sourceSongId,
            );

            return currentSongIndex < 0
              ? Promise.resolve(null)
              : resolveLibrarySong(currentSongIndex, {
                  shouldLogFailure: false,
                });
          },
          loadExistingSong: async (songId) => {
            const currentSongIndex = librarySongsRef.current.findIndex(
              (librarySong) => librarySong.id === songId,
            );

            return currentSongIndex < 0
              ? null
              : resolveLibrarySong(currentSongIndex, {
                  shouldLogFailure: false,
                });
          },
          saveImportedScoreSong: saveImportedScoreSongFile,
          seedImportedScoreSong: (songId, song) => {
            importedScoreSongLoaderRef.current.seed(songId, song);
          },
          sourceSongId,
        });

        if (result.status === "duplicate") {
          const message = getV2UpgradeDuplicateNotice(
            result.existingLibrarySong,
            text.logs.scoreUpgradeDuplicate,
          );

          appendLog(message);
          showNotice?.(message);
          return { message, status: "duplicate" };
        }

        if (result.status === "failed") {
          if (result.reason === "blocked") {
            return reportUpgradeFailure(
              executionOptions.getBlockedMessage?.() ??
                text.logs.scoreUpgradeMutationBlocked,
            );
          }

          if (result.reason === "source-load") {
            return reportUpgradeFailure(
              formatText(text.logs.scoreUpgradeSourceLoadFailed, {
                songName: getLibrarySongName(sourceLibrarySong),
              }),
            );
          }

          if (result.reason === "storage") {
            return reportUpgradeFailure(
              formatText(text.logs.scoreUpgradeStorageFailed, {
                error: formatUpgradeError(result.error),
                songName: conversionOptions.name.trim(),
              }),
            );
          }

          return reportUpgradeFailure(
            getConversionFailureMessage(result.error, text),
          );
        }

        applyCreatedScoreToLibrary(result.librarySong);

        const message = formatText(text.logs.scoreUpgradeSucceeded, {
          songName: result.librarySong.metadata.name,
        });

        appendLog(message);
        showNotice?.(message);
        return { librarySong: result.librarySong, status: "created" };
      },
    );
  }

  function reportUpgradeSourceLoadFailure(
    sourceSongId: LibrarySongId,
  ) {
    const sourceLibrarySong = librarySongsRef.current.find(
      (librarySong) => librarySong.id === sourceSongId,
    );
    reportUpgradeFailure(
      formatText(text.logs.scoreUpgradeSourceLoadFailed, {
        songName: sourceLibrarySong
          ? getLibrarySongName(sourceLibrarySong)
          : text.logs.queueUnknownSong,
      }),
    );
  }

  function getIsScoreUpgradeInProgress() {
    return readScoreUpgradeInProgress(isScoreUpgradeInProgressRef);
  }

  function reportUpgradeFailure(message: string): UpgradeSongToV2Result {
    appendLog(message);
    showNotice?.(message);
    return { message, status: "failed" };
  }

  return {
    getIsScoreUpgradeInProgress,
    handleUpgradeSongToV2,
    reportUpgradeSourceLoadFailure,
  };
}
