// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { UiText } from "../../i18n/uiText";
import { loadBuiltInScoreById } from "../../lib/builtinScoreLoader";
import { formatText } from "../../lib/formatText";
import { InFlightByKey } from "../../lib/inFlightByKey";
import type { ImportedScoreSongLoader } from "../../lib/importedScoreSongLoader";
import { enrichLocalSongFormatVersion } from "../../lib/libraryCollections";
import {
  loadLocalImportedSongForPlayback,
  validateLoadedLocalSong,
} from "../../lib/localImportedSongPlayback";
import {
  resolveImportedScoreAfterExistenceCheck,
  type MissingImportedScoresCleanupResult,
} from "../../lib/missingImportedScores";
import {
  importedScoreFileExists,
  readImportedScoreSong,
} from "../../lib/tauriApi";
import type {
  BuiltInLibrarySong,
  LibrarySong,
  LibrarySongId,
  LocalLibrarySong,
  MigrationFallbackSongs,
} from "../../types/library";
import type { Song } from "../../types/score";

type UseScoreLibrarySongLoadersOptions = {
  appendLog: (entry: string) => void;
  beginLocalSongLoading: (songId: LibrarySongId) => () => void;
  importedScoreSongLoaderRef: RefObject<ImportedScoreSongLoader>;
  librarySongsRef: RefObject<LibrarySong[]>;
  localLibrarySongsRef: RefObject<LocalLibrarySong[]>;
  migrationFallbackSongsRef: RefObject<MigrationFallbackSongs>;
  removeMissingLocalSongs: (
    missingSongIds: LibrarySongId[],
  ) => MissingImportedScoresCleanupResult;
  setBuiltInLibrarySongs: Dispatch<SetStateAction<BuiltInLibrarySong[]>>;
  setBuiltInSongLoading: (songId: LibrarySongId, isLoading: boolean) => void;
  setLocalLibrarySongs: Dispatch<SetStateAction<LocalLibrarySong[]>>;
  showNotice?: (message: string) => void;
  text: UiText;
};

export function useScoreLibrarySongLoaders({
  appendLog,
  beginLocalSongLoading,
  importedScoreSongLoaderRef,
  librarySongsRef,
  localLibrarySongsRef,
  migrationFallbackSongsRef,
  removeMissingLocalSongs,
  setBuiltInLibrarySongs,
  setBuiltInSongLoading,
  setLocalLibrarySongs,
  showNotice,
  text,
}: UseScoreLibrarySongLoadersOptions) {
  const builtInSongLoadRef = useRef(new InFlightByKey<Song | null>());

  function preloadSong(songIndex: number) {
    return resolveLibrarySong(songIndex, { shouldLogFailure: false });
  }

  function preloadBuiltInSong(songIndex: number) {
    return loadBuiltInSong(songIndex, { shouldLogFailure: false });
  }

  function resolveSongForPlayback(songIndex: number) {
    return resolveLibrarySong(songIndex, { shouldLogFailure: true });
  }

  function resolveSongForWarmPreparation(songIndex: number) {
    return resolveLibrarySong(songIndex, { shouldLogFailure: false });
  }

  function resolveLibrarySong(
    songIndex: number,
    { shouldLogFailure }: { shouldLogFailure: boolean },
  ) {
    const librarySong = librarySongsRef.current[songIndex];

    if (!librarySong) {
      if (shouldLogFailure) {
        appendLog(text.logs.noSelectedScore);
      }
      return Promise.resolve(null);
    }

    if (librarySong.source === "built-in") {
      return loadBuiltInSong(songIndex, { shouldLogFailure });
    }

    return loadLocalImportedSong(librarySong, { shouldLogFailure });
  }

  async function loadBuiltInSong(
    songIndex: number,
    { shouldLogFailure }: { shouldLogFailure: boolean },
  ) {
    const librarySong = librarySongsRef.current[songIndex];

    if (!librarySong) {
      if (shouldLogFailure) {
        appendLog(text.logs.noSelectedScore);
      }
      return null;
    }

    if (librarySong.source !== "built-in") {
      return null;
    }

    if (librarySong.isBuiltInLoaded) {
      return librarySong.song;
    }

    const songId = librarySong.id;
    const { promise } = builtInSongLoadRef.current.getOrStart(
      songId,
      async () => {
        setBuiltInSongLoading(songId, true);

        try {
          const loadedSong = await loadBuiltInScoreById(songId);

          if (loadedSong === null) {
            return null;
          }

          setBuiltInLibrarySongs((currentBuiltInLibrarySongs) => {
            const nextBuiltInLibrarySongs = currentBuiltInLibrarySongs.map(
              (currentSong) =>
                currentSong.id === songId
                  ? {
                      ...currentSong,
                      isBuiltInLoaded: true,
                      song: loadedSong,
                    }
                  : currentSong,
            );
            const nextLibrarySongs = [
              ...nextBuiltInLibrarySongs,
              ...localLibrarySongsRef.current,
            ];

            librarySongsRef.current = nextLibrarySongs;
            return nextBuiltInLibrarySongs;
          });

          return loadedSong;
        } finally {
          setBuiltInSongLoading(songId, false);
        }
      },
    );
    const loadedSong = await promise;

    if (loadedSong === null && shouldLogFailure) {
      appendLog(
        formatText(text.logs.builtInScoreLoadFailed, {
          songName: librarySong.song.name,
        }),
      );
    }

    return loadedSong;
  }

  async function loadLocalImportedSong(
    librarySong: LocalLibrarySong,
    { shouldLogFailure }: { shouldLogFailure: boolean },
  ) {
    const loadSong = () => loadLocalImportedSongForPlayback({
      appendLog,
      formatLoadFailure: (songName, failedSongId, error) =>
        formatText(text.logs.localScoreLoadFailed, {
          error: String(error instanceof Error ? error.message : error),
          songId: failedSongId,
          songName,
        }),
      formatRecoveryWarning: (songName, recoveredSongId, error) =>
        formatText(text.logs.localScoreRecoveryFallbackUsed, {
          error: String(error instanceof Error ? error.message : error),
          songId: recoveredSongId,
          songName,
        }),
      getMigrationFallbackSong: (currentSongId) =>
        migrationFallbackSongsRef.current[currentSongId] ?? null,
      isSongStillInLibrary: (currentSongId) =>
        librarySongsRef.current.some(
          (currentLibrarySong) =>
            currentLibrarySong.id === currentSongId &&
            currentLibrarySong.source === "local-import",
        ),
      librarySong,
      loadSongById: (currentSongId) =>
        importedScoreSongLoaderRef.current.load(
          currentSongId,
          async (loadingSongId) => {
            const finishLoading = beginLocalSongLoading(loadingSongId);

            try {
              const loadedSong = await readImportedScoreSong(loadingSongId);
              const validatedSong = validateLoadedLocalSong(
                librarySong,
                loadedSong,
              );

              setLocalLibrarySongs((currentSongs) => {
                const nextSongs = enrichLocalSongFormatVersion(
                  currentSongs,
                  loadingSongId,
                  validatedSong,
                );

                if (nextSongs === currentSongs) {
                  return currentSongs;
                }

                localLibrarySongsRef.current = nextSongs;
                librarySongsRef.current = [
                  ...librarySongsRef.current.filter(
                    (currentSong) => currentSong.source === "built-in",
                  ),
                  ...nextSongs,
                ];
                return nextSongs;
              });

              return validatedSong;
            } finally {
              finishLoading();
            }
          },
        ),
      onStaleLoad: (staleSongId) => {
        importedScoreSongLoaderRef.current.invalidate(staleSongId);
      },
      shouldLogFailure,
      showNotice,
    });

    if (!shouldLogFailure) {
      return loadSong();
    }

    return resolveImportedScoreAfterExistenceCheck({
      fileExists: () => importedScoreFileExists(librarySong.id),
      load: loadSong,
      onMissing: () => {
        const cleanup = removeMissingLocalSongs([librarySong.id]);

        if (!cleanup.removedSongIds.includes(librarySong.id)) {
          return false;
        }

        const message = formatText(text.logs.localScoreMissingRemoved, {
          songName: librarySong.metadata.name,
        });

        appendLog(message);
        showNotice?.(message);
        return true;
      },
    });
  }

  return {
    preloadBuiltInSong,
    preloadSong,
    resolveLibrarySong,
    resolveSongForPlayback,
    resolveSongForWarmPreparation,
  };
}
