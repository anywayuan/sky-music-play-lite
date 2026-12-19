// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { Dispatch, RefObject, SetStateAction } from "react";
import type { ImportedScoreSongLoader } from "../../lib/importedScoreSongLoader";
import {
  cleanupMissingImportedScores,
  type MissingImportedScoresCleanupResult,
} from "../../lib/missingImportedScores";
import {
  collectRemovedLibrarySongs,
  type RemovedLibrarySong,
} from "../../lib/missingScorePlaybackSync";
import type {
  LibrarySong,
  LibrarySongId,
  LikedSongEntry,
  LocalLibrarySong,
  MigrationFallbackSongs,
  UserPlaylist,
} from "../../types/library";
import type { LocateScoreRequest } from "./types";

type UseMissingLocalSongsCleanupOptions = {
  clearLocalSongLoading: (songId: LibrarySongId) => void;
  importedScoreSongLoaderRef: RefObject<ImportedScoreSongLoader>;
  librarySongsRef: RefObject<LibrarySong[]>;
  likedSongsRef: RefObject<LikedSongEntry[]>;
  localLibrarySongsRef: RefObject<LocalLibrarySong[]>;
  migrationFallbackSongsRef: RefObject<MigrationFallbackSongs>;
  onBeforeMissingPlaybackSongRemoval?: (songId: LibrarySongId) => void;
  onMissingLocalSongsRemoved?: (removedSongs: RemovedLibrarySong[]) => void;
  playbackSongIdRef: RefObject<LibrarySongId | null>;
  playlistsRef: RefObject<UserPlaylist[]>;
  selectedSongIdRef: RefObject<LibrarySongId | null>;
  setLikedSongs: Dispatch<SetStateAction<LikedSongEntry[]>>;
  setLocalLibrarySongs: Dispatch<SetStateAction<LocalLibrarySong[]>>;
  setLocateScoreRequest: Dispatch<SetStateAction<LocateScoreRequest | null>>;
  setMigrationFallbackSongs: Dispatch<SetStateAction<MigrationFallbackSongs>>;
  setPlaylists: Dispatch<SetStateAction<UserPlaylist[]>>;
  updatePlaybackSongId: (songId: LibrarySongId | null) => void;
  updateSelectedSongId: (songId: LibrarySongId | null) => void;
};

export function useMissingLocalSongsCleanup({
  clearLocalSongLoading,
  importedScoreSongLoaderRef,
  librarySongsRef,
  likedSongsRef,
  localLibrarySongsRef,
  migrationFallbackSongsRef,
  onBeforeMissingPlaybackSongRemoval,
  onMissingLocalSongsRemoved,
  playbackSongIdRef,
  playlistsRef,
  selectedSongIdRef,
  setLikedSongs,
  setLocalLibrarySongs,
  setLocateScoreRequest,
  setMigrationFallbackSongs,
  setPlaylists,
  updatePlaybackSongId,
  updateSelectedSongId,
}: UseMissingLocalSongsCleanupOptions) {
  function removeMissingLocalSongs(
    missingSongIds: LibrarySongId[],
  ): MissingImportedScoresCleanupResult {
    const cleanup = cleanupMissingImportedScores({
      likedSongs: likedSongsRef.current,
      localLibrarySongs: localLibrarySongsRef.current,
      migrationFallbackSongs: migrationFallbackSongsRef.current,
      missingSongIds,
      playbackSongId: playbackSongIdRef.current,
      playlists: playlistsRef.current,
      selectedSongId: selectedSongIdRef.current,
    });

    if (cleanup.removedSongIds.length === 0) {
      return cleanup;
    }

    const removedSongIds = new Set(cleanup.removedSongIds);
    const removedLibrarySongs = collectRemovedLibrarySongs(
      librarySongsRef.current,
      cleanup.removedSongIds,
    );

    cleanup.removedSongIds.forEach((songId) => {
      importedScoreSongLoaderRef.current.invalidate(songId);
      clearLocalSongLoading(songId);
    });
    localLibrarySongsRef.current = cleanup.localLibrarySongs;
    librarySongsRef.current = librarySongsRef.current.filter(
      (librarySong) => !removedSongIds.has(librarySong.id),
    );
    migrationFallbackSongsRef.current = cleanup.migrationFallbackSongs;
    likedSongsRef.current = cleanup.likedSongs;
    playlistsRef.current = cleanup.playlists;
    setLocalLibrarySongs(cleanup.localLibrarySongs);
    setMigrationFallbackSongs(cleanup.migrationFallbackSongs);
    setLikedSongs(cleanup.likedSongs);
    setPlaylists(cleanup.playlists);

    if (cleanup.selectedSongId !== selectedSongIdRef.current) {
      updateSelectedSongId(cleanup.selectedSongId);
    }

    const removedPlaybackSongId = playbackSongIdRef.current;
    if (cleanup.playbackSongId !== removedPlaybackSongId) {
      if (removedPlaybackSongId !== null) {
        onBeforeMissingPlaybackSongRemoval?.(removedPlaybackSongId);
      }
      updatePlaybackSongId(cleanup.playbackSongId);
    }

    onMissingLocalSongsRemoved?.(removedLibrarySongs);

    setLocateScoreRequest((currentRequest) =>
      currentRequest !== null && removedSongIds.has(currentRequest.songId)
        ? null
        : currentRequest,
    );

    return cleanup;
  }

  return { removeMissingLocalSongs };
}
