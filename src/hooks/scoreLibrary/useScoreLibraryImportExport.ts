// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import type { LibraryCategoryId } from "../../components/AppShell";
import type { UiText } from "../../i18n/uiText";
import { formatText } from "../../lib/formatText";
import type { ImportedScoreSongLoader } from "../../lib/importedScoreSongLoader";
import {
  formatImportError,
  formatImportFailureSummary,
  type ImportFailure,
} from "../../lib/importErrors";
import { persistRecordedSong } from "../../lib/recordedScoreLibrary";
import {
  isSupportedScoreFileName,
  parseScoreFileContent,
} from "../../lib/scoreFileImport";
import {
  storeUniqueImportedSongs,
  type ParsedImportedSong,
} from "../../lib/scoreLibraryImport";
import {
  exportImportedScoreSong,
  openExportedScoresDirectory,
  saveImportedScoreSong as saveImportedScoreSongFile,
} from "../../lib/tauriApi";
import type {
  LibrarySong,
  LibrarySongId,
  LocalLibrarySong,
} from "../../types/library";
import type { Song } from "../../types/score";
import { formatUpgradeError } from "./scoreLibraryErrors";

type UseScoreLibraryImportExportOptions = {
  appendLog: (entry: string) => void;
  applyCreatedScoreToLibrary: (librarySong: LocalLibrarySong) => void;
  importedScoreSongLoaderRef: RefObject<ImportedScoreSongLoader>;
  librarySongsRef: RefObject<LibrarySong[]>;
  localLibrarySongsRef: RefObject<LocalLibrarySong[]>;
  onBeforeLibraryMutation: () => void;
  requestLocateSong: (songId: LibrarySongId) => void;
  setImportError: Dispatch<SetStateAction<string>>;
  setLocalLibrarySongs: Dispatch<SetStateAction<LocalLibrarySong[]>>;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  setSelectedLibraryCategory: Dispatch<SetStateAction<LibraryCategoryId>>;
  showNotice?: (message: string) => void;
  text: UiText;
  updateSelectedSongId: (songId: LibrarySongId | null) => void;
};

export function useScoreLibraryImportExport({
  appendLog,
  applyCreatedScoreToLibrary,
  importedScoreSongLoaderRef,
  librarySongsRef,
  localLibrarySongsRef,
  onBeforeLibraryMutation,
  requestLocateSong,
  setImportError,
  setLocalLibrarySongs,
  setSearchQuery,
  setSelectedLibraryCategory,
  showNotice,
  text,
  updateSelectedSongId,
}: UseScoreLibraryImportExportOptions) {
  const [exportingLocalSongIds, setExportingLocalSongIds] = useState<
    Set<LibrarySongId>
  >(new Set());
  const exportingLocalSongIdsRef = useRef(new Set<LibrarySongId>());

  async function handleImportScoreFiles(files: File[]) {
    if (files.length === 0) {
      return;
    }

    const failedImports: ImportFailure[] = [];
    const importedSongsFromFiles: ParsedImportedSong[] = [];
    let successfulFileCount = 0;

    for (const file of files) {
      try {
        if (!isSupportedScoreFileName(file.name)) {
          throw new Error(text.score.unsupportedFile);
        }

        const content = await file.text();
        const songs = parseScoreFileContent(content);

        importedSongsFromFiles.push(
          ...songs.map((song) => ({
            fileName: file.name,
            song,
          })),
        );
        successfulFileCount += 1;
      } catch (error) {
        failedImports.push({
          error: formatImportError(error, text),
          fileName: file.name,
        });
      }
    }

    if (importedSongsFromFiles.length > 0) {
      const storedImportResult = await storeUniqueImportedSongs({
        existingLibrarySongs: librarySongsRef.current,
        importedSongs: importedSongsFromFiles,
        saveImportedScoreSong: async (songId, song) => {
          await saveImportedScoreSongFile(songId, song);
          importedScoreSongLoaderRef.current.seed(songId, song);
        },
      });
      const { skippedDuplicateSongs, storedLibrarySongs } = storedImportResult;

      failedImports.push(...storedImportResult.failedImports);

      skippedDuplicateSongs.forEach((song) => {
        appendLog(
          formatText(text.logs.duplicateImportSkipped, {
            songName: song.name,
          }),
        );
      });

      if (skippedDuplicateSongs.length > 0) {
        const skippedMessage =
          skippedDuplicateSongs.length === 1
            ? formatText(text.logs.duplicateImportSkipped, {
                songName: skippedDuplicateSongs[0]?.name ?? "",
              })
            : formatText(text.logs.duplicateImportSkippedSummary, {
                count: skippedDuplicateSongs.length,
              });

        showNotice?.(skippedMessage);
      }

      if (storedLibrarySongs.length === 0) {
        if (failedImports.length === 0) {
          setImportError("");
        }
      } else {
        const firstImportedLibrarySong = storedLibrarySongs[0];

        setLocalLibrarySongs((currentSongs) => {
          const nextSongs = [...currentSongs, ...storedLibrarySongs];

          localLibrarySongsRef.current = nextSongs;
          return nextSongs;
        });

        if (firstImportedLibrarySong) {
          updateSelectedSongId(firstImportedLibrarySong.id);
          setSelectedLibraryCategory("local-imports");
          setSearchQuery("");
          requestLocateSong(firstImportedLibrarySong.id);
        }

        setImportError("");
        appendLog(
          formatText(text.logs.importedScoresFromFiles, {
            count: storedLibrarySongs.length,
            fileCount: successfulFileCount,
          }),
        );
      }
    }

    if (failedImports.length > 0) {
      setImportError(formatImportFailureSummary(failedImports));

      failedImports.forEach(({ error, fileName }) => {
        appendLog(
          formatText(text.logs.importFailed, {
            error,
            fileName,
          }),
        );
      });
    }
  }

  async function handleSaveRecordedSong(
    song: Song,
  ): Promise<LocalLibrarySong> {
    onBeforeLibraryMutation();

    const librarySong = await persistRecordedSong({
      saveImportedScoreSong: saveImportedScoreSongFile,
      song,
    });

    importedScoreSongLoaderRef.current.seed(librarySong.id, song);
    applyCreatedScoreToLibrary(librarySong);

    return librarySong;
  }

  async function handleExportLocalSong(songId: LibrarySongId) {
    const librarySong = localLibrarySongsRef.current.find(
      (candidate) => candidate.id === songId,
    );

    if (!librarySong || exportingLocalSongIdsRef.current.has(songId)) {
      return;
    }

    exportingLocalSongIdsRef.current.add(songId);
    setExportingLocalSongIds(new Set(exportingLocalSongIdsRef.current));

    try {
      const exportedFile = await exportImportedScoreSong(songId);
      const successMessage = formatText(text.logs.localScoreExported, {
        fileName: exportedFile.fileName,
      });
      appendLog(successMessage);
      showNotice?.(successMessage);

      try {
        await openExportedScoresDirectory();
      } catch (error) {
        const warningMessage = formatText(
          text.logs.exportedScoreFolderOpenFailed,
          {
            error: formatUpgradeError(error),
            path: exportedFile.path,
          },
        );
        appendLog(warningMessage);
        showNotice?.(warningMessage);
      }
    } catch (error) {
      const failureMessage = formatText(text.logs.localScoreExportFailed, {
        error: formatUpgradeError(error),
        songName: librarySong.metadata.name,
      });
      appendLog(failureMessage);
      showNotice?.(failureMessage);
    } finally {
      exportingLocalSongIdsRef.current.delete(songId);
      setExportingLocalSongIds(new Set(exportingLocalSongIdsRef.current));
    }
  }

  function isLocalSongExporting(songId: LibrarySongId) {
    return exportingLocalSongIds.has(songId);
  }

  return {
    handleExportLocalSong,
    handleImportScoreFiles,
    handleSaveRecordedSong,
    isLocalSongExporting,
  };
}
