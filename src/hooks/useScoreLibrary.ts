// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { LibraryCategoryId } from "../components/AppShell";
import { getLibrarySongPage } from "../lib/libraryPagination";
import {
  getLibraryCategoryItems,
  getLibrarySongCategory,
  moveLocalLibrarySong,
  moveLocalLibrarySongs,
} from "../lib/libraryGroups";
import type { UiText } from "../i18n/uiText";
import { loadBuiltInLibrarySongs } from "../lib/builtinScores";
import { formatText } from "../lib/formatText";
import { ImportedScoreSongLoader } from "../lib/importedScoreSongLoader";
import {
  isSongLiked,
  removeSongFromAllCollections,
} from "../lib/libraryCollections";
import { deleteLocalSongWithScoreFile } from "../lib/localSongDeletion";
import { deleteImportedScoreFile } from "../lib/tauriApi";
import type { PersistedAppData } from "../types/appData";
import type {
  BuiltInLibrarySong,
  LibrarySong,
  LibrarySongId,
  LikedSongEntry,
  LocalLibraryGroup,
  LocalLibrarySong,
  MigrationFallbackSongs,
  UserPlaylist,
} from "../types/library";
import { getCreatedV2LibraryCopyState } from "../lib/v1ToV2LibraryUpgrade";
import type { RemovedLibrarySong } from "../lib/missingScorePlaybackSync";
import { useLibraryCollections } from "./scoreLibrary/useLibraryCollections";
import {
  BUILT_IN_PAGE_SIZE,
  useLibraryViewState,
} from "./scoreLibrary/useLibraryViewState";
import { useMissingLocalSongsCleanup } from "./scoreLibrary/useMissingLocalSongsCleanup";
import { useScoreLibraryImportExport } from "./scoreLibrary/useScoreLibraryImportExport";
import { useScoreLibrarySongLoadingState } from "./scoreLibrary/useScoreLibrarySongLoadingState";
import { useScoreLibrarySongLoaders } from "./scoreLibrary/useScoreLibrarySongLoaders";
import { useScoreLibraryUpgrade } from "./scoreLibrary/useScoreLibraryUpgrade";
import type { LocateScoreRequest } from "./scoreLibrary/types";

export type {
  LocateScoreRequest,
  UpgradeSongToV2Result,
} from "./scoreLibrary/types";

type UseScoreLibraryOptions = {
  appendLog: (entry: string) => void;
  onBeforeLibraryMutation: () => void;
  onBeforeMissingPlaybackSongRemoval?: (songId: LibrarySongId) => void;
  onMissingLocalSongsRemoved?: (removedSongs: RemovedLibrarySong[]) => void;
  showNotice?: (message: string) => void;
  text: UiText;
};

type DeleteLocalSongOptions = {
  stopPlaybackBeforeDelete?: boolean;
};

export function useScoreLibrary({
  appendLog,
  onBeforeLibraryMutation,
  onBeforeMissingPlaybackSongRemoval,
  onMissingLocalSongsRemoved,
  showNotice,
  text,
}: UseScoreLibraryOptions) {
  const [builtInLibrarySongs, setBuiltInLibrarySongs] = useState<
    BuiltInLibrarySong[]
  >([]);
  const [hasLoadedBuiltInSongs, setHasLoadedBuiltInSongs] = useState(false);
  const librarySongsRef = useRef<LibrarySong[]>([]);
  const localLibrarySongsRef = useRef<LocalLibrarySong[]>([]);
  const [localLibrarySongs, setLocalLibrarySongs] = useState<
    LocalLibrarySong[]
  >([]);
  const migrationFallbackSongsRef = useRef<MigrationFallbackSongs>({});
  const [migrationFallbackSongs, setMigrationFallbackSongs] =
    useState<MigrationFallbackSongs>({});
  const [likedSongs, setLikedSongs] = useState<LikedSongEntry[]>([]);
  const likedSongsRef = useRef<LikedSongEntry[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const playlistsRef = useRef<UserPlaylist[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null,
  );
  const [importError, setImportError] = useState("");
  const importedScoreSongLoaderRef = useRef(new ImportedScoreSongLoader());
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [builtInPage, setBuiltInPage] = useState(1);
  const [selectedSongId, setSelectedSongId] = useState<LibrarySongId | null>(
    null,
  );
  const selectedSongIdRef = useRef<LibrarySongId | null>(null);
  const [playbackSongId, setPlaybackSongId] = useState<LibrarySongId | null>(
    null,
  );
  const playbackSongIdRef = useRef<LibrarySongId | null>(null);
  const [locateScoreRequest, setLocateScoreRequest] =
    useState<LocateScoreRequest | null>(null);
  const [selectedLibraryCategory, setSelectedLibraryCategory] =
    useState<LibraryCategoryId>("local-imports");
  const librarySongs = useMemo(
    () => [...builtInLibrarySongs, ...localLibrarySongs],
    [builtInLibrarySongs, localLibrarySongs],
  );
  const selectedSongIndex = useMemo(() => {
    if (selectedSongId === null) {
      return null;
    }

    const index = librarySongs.findIndex(
      (librarySong) => librarySong.id === selectedSongId,
    );

    return index >= 0 ? index : null;
  }, [librarySongs, selectedSongId]);
  const playbackSongIndex = useMemo(() => {
  if (playbackSongId === null) {
    return null;
  }

  const index = librarySongs.findIndex(
    (librarySong) => librarySong.id === playbackSongId,
  );

  return index >= 0 ? index : null;
  }, [librarySongs, playbackSongId]);
  const currentSelectedSong =
    selectedSongIndex === null ? null : librarySongs[selectedSongIndex] ?? null;
  const currentPlaybackSong =
  playbackSongIndex === null ? null : librarySongs[playbackSongIndex] ?? null;

  const currentPlaybackLibrarySong =
  playbackSongIndex === null ? null : librarySongs[playbackSongIndex] ?? null;
    const selectedPlaylist =
    selectedPlaylistId === null
      ? null
      : playlists.find((playlist) => playlist.id === selectedPlaylistId) ?? null;
  const allLibraryItems = useMemo(
    () =>
      librarySongs.map((librarySong, songIndex) => ({
        isLiked: isSongLiked(likedSongs, librarySong.id),
        librarySong,
        songIndex,
      })),
    [librarySongs, likedSongs],
  );
  const categoryLibraryItems = useMemo(
    () => getLibraryCategoryItems(allLibraryItems, selectedLibraryCategory, selectedPlaylist),
    [allLibraryItems, selectedLibraryCategory, selectedPlaylist],
  );
  const {
    builtInPagination,
    librarySorting,
    pagedVisibleLibraryItems,
    sortingControls,
    visibleLibraryItems,
  } = useLibraryViewState({
    allLibraryItems,
    builtInPage,
    categoryLibraryItems,
    catalogReady: hasLoadedBuiltInSongs,
    deferredSearchQuery,
    likedSongs,
    playlists,
    searchQuery,
    selectedLibraryCategory,
    selectedPlaylistId: selectedPlaylist?.id ?? null,
    selectedSongId,
    setBuiltInPage,
    setPlaylists,
  });
  const hasSearchQuery = searchQuery.trim().length > 0;
  const validCollectionSongIds = useMemo(
    () => librarySongs.map((librarySong) => librarySong.id),
    [librarySongs],
  );
  const persistedSelectedSongIndex = useMemo(() => {
    if (selectedSongIndex === null) {
      return null;
    }

    const selectedLibrarySong = librarySongs[selectedSongIndex];

    if (!selectedLibrarySong || selectedLibrarySong.source !== "local-import") {
      return null;
    }

    const localSongIndex = localLibrarySongs.findIndex(
      (librarySong) => librarySong.id === selectedLibrarySong.id,
    );

    return localSongIndex >= 0 ? localSongIndex : null;
  }, [librarySongs, localLibrarySongs, selectedSongIndex]);

  useEffect(() => {
    let isCancelled = false;

    async function loadBuiltInSongs() {
      const result = await loadBuiltInLibrarySongs();

      if (isCancelled) {
        return;
      }

      setBuiltInLibrarySongs(result.songs);
      setHasLoadedBuiltInSongs(true);
    }

    void loadBuiltInSongs().catch((error) => {
      console.warn("[built-in-scores] load failed", error);

      if (!isCancelled) {
        setBuiltInLibrarySongs([]);
        setHasLoadedBuiltInSongs(true);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    librarySongsRef.current = librarySongs;
  }, [librarySongs]);

  useEffect(() => {
    localLibrarySongsRef.current = localLibrarySongs;
  }, [localLibrarySongs]);

  useEffect(() => {
    likedSongsRef.current = likedSongs;
  }, [likedSongs]);

  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);

  useEffect(() => {
    selectedSongIdRef.current = selectedSongId;
  }, [selectedSongId]);

  useEffect(() => {
    playbackSongIdRef.current = playbackSongId;
  }, [playbackSongId]);

  function updateSelectedSongId(songId: LibrarySongId | null) {
    selectedSongIdRef.current = songId;
    setSelectedSongId(songId);
  }

  function updatePlaybackSongId(songId: LibrarySongId | null) {
    playbackSongIdRef.current = songId;
    setPlaybackSongId(songId);
  }

  function requestLocateSong(songId: LibrarySongId) {
    setLocateScoreRequest((currentRequest) => ({
      requestId: (currentRequest?.requestId ?? 0) + 1,
      songId,
    }));
  }

  function applyCreatedScoreToLibrary(librarySong: LocalLibrarySong) {
    const successState = getCreatedV2LibraryCopyState(
      localLibrarySongsRef.current,
      librarySong,
    );

    localLibrarySongsRef.current = successState.localLibrarySongs;
    librarySongsRef.current = [
      ...librarySongsRef.current.filter(
        (currentSong) => currentSong.source === "built-in",
      ),
      ...successState.localLibrarySongs,
    ];
    setLocalLibrarySongs(successState.localLibrarySongs);
    updateSelectedSongId(successState.selectedSongId);
    setSelectedLibraryCategory(successState.selectedCategory);
    setSearchQuery(successState.searchQuery);
    requestLocateSong(successState.locateSongId);
  }

  const {
    beginLocalSongLoading,
    clearAllLocalSongLoading,
    clearLocalSongLoading,
    isBuiltInSongLoading,
    isSongLoading,
    setBuiltInSongLoading,
  } = useScoreLibrarySongLoadingState();
  const { removeMissingLocalSongs } = useMissingLocalSongsCleanup({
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
  });
  const {
    preloadBuiltInSong,
    preloadSong,
    resolveLibrarySong,
    resolveSongForPlayback,
    resolveSongForWarmPreparation,
  } = useScoreLibrarySongLoaders({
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
  });
  const {
    getIsScoreUpgradeInProgress,
    handleUpgradeSongToV2,
    reportUpgradeSourceLoadFailure,
  } = useScoreLibraryUpgrade({
    appendLog,
    applyCreatedScoreToLibrary,
    importedScoreSongLoaderRef,
    librarySongsRef,
    resolveLibrarySong,
    showNotice,
    text,
  });
  const {
    handleExportLocalSong,
    handleImportScoreFiles,
    handleSaveRecordedSong,
    isLocalSongExporting,
  } = useScoreLibraryImportExport({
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
  });
  const {
    handleAddSongToPlaylist,
    handleAddSongsToLiked,
    handleAddSongsToPlaylist,
    handleCreatePlaylist,
    handleCreatePlaylistWithSong,
    handleCreatePlaylistWithSongs,
    handleDeletePlaylist,
    handleRemoveSongsFromLiked,
    handleRemoveSongsFromPlaylist,
    handleRenamePlaylist,
    handleToggleLikedSong,
  } = useLibraryCollections({
    appendLog,
    librarySongsRef,
    playlists,
    selectedPlaylistId,
    setLikedSongs,
    setPlaylists,
    setSelectedLibraryCategory,
    setSelectedPlaylistId,
    showNotice,
    text,
  });

  function handleSelectImportedSong(songIndex: number | null) {
    selectSongByIndex(songIndex);

    if (songIndex !== null) {
      void preloadSong(songIndex);
    }
  }

  function selectSongByIndex(songIndex: number | null) {
    if (songIndex === null) {
      updateSelectedSongId(null);
      return;
    }

    const nextSelectedSongId = librarySongsRef.current[songIndex]?.id ?? null;

    updateSelectedSongId(nextSelectedSongId);
  }

  function setSelectedSongIndex(songIndex: number | null) {
    selectSongByIndex(songIndex);
  }
  function setPlaybackSongIndex(songIndex: number | null) {
  if (songIndex === null) {
    updatePlaybackSongId(null);
    return;
  }

  const nextPlaybackSongId = librarySongsRef.current[songIndex]?.id ?? null;

  updatePlaybackSongId(nextPlaybackSongId);
  }
  function handleLibraryCategoryChange(category: LibraryCategoryId) {
    startTransition(() => {
      setSelectedLibraryCategory(category);
      // Keep the in-memory built-in page when switching categories. An app restart resets it.
      if (category === "playlists" && selectedPlaylistId === null) {
        setSelectedPlaylistId(playlists[0]?.id ?? null);
      }
    });
  }

  function handleSearchQueryChange(query: string) {
    // Like category switches, keep the in-memory built-in page across query
    // edits so clearing or changing the search can return to that page.
    setSearchQuery(query);
  }

  function handleLocateSelectedSong() {
    if (selectedSongId === null) {
      return;
    }

    const selectedLibrarySong = librarySongsRef.current.find(
      (librarySong) => librarySong.id === selectedSongId,
    );

    if (!selectedLibrarySong) {
      return;
    }

    setSearchQuery("");

    if (selectedLibrarySong.source === "built-in") {
      const builtInItems = librarySorting.sortForScope(
        allLibraryItems.filter(item => item.librarySong.source === "built-in"), "built-in",
      );

      setSelectedLibraryCategory("built-in");
      setBuiltInPage(getLibrarySongPage(builtInItems, selectedLibrarySong.id, BUILT_IN_PAGE_SIZE));
    } else {
      setSelectedLibraryCategory(getLibrarySongCategory(selectedLibrarySong));
    }

    requestLocateSong(selectedLibrarySong.id);
  }

  function handleMoveLocalSong(songId: LibrarySongId, group: LocalLibraryGroup) {
    const nextSongs = moveLocalLibrarySong(localLibrarySongsRef.current, songId, group);
    if (nextSongs === localLibrarySongsRef.current) return;
    librarySorting.moveSongToCategory(songId, group === "converted" ? "converted" : "local-imports");
    applyLocalSongGroupChanges(nextSongs);
  }

  function applyLocalSongGroupChanges(nextSongs: LocalLibrarySong[]) {
    localLibrarySongsRef.current = nextSongs;
    const byId = new Map(nextSongs.map(song => [song.id, song]));
    librarySongsRef.current = librarySongsRef.current.map(song => byId.get(song.id) ?? song);
    setLocalLibrarySongs(nextSongs);
  }

  function handleMoveLocalSongs(songIds: LibrarySongId[], group: LocalLibraryGroup) {
    const { songs: nextSongs, movedSongIds } = moveLocalLibrarySongs(
      localLibrarySongsRef.current, songIds, group,
    );
    if (movedSongIds.length === 0) return movedSongIds;

    librarySorting.moveSongsToCategory(
      movedSongIds, group === "converted" ? "converted" : "local-imports",
    );
    applyLocalSongGroupChanges(nextSongs);
    return movedSongIds;
  }

  async function handleDeleteLocalSong(
    songIndex: number,
    onDeleted?: (deletedSongIndex: number, deletedSongId: LibrarySongId) => void,
    options: DeleteLocalSongOptions = {},
  ): Promise<boolean> {
    return deleteLocalSongWithScoreFile({
      appendLog,
      deleteScoreFile: async (songId) => {
        const deleteResult = await deleteImportedScoreFile(songId);

        importedScoreSongLoaderRef.current.invalidate(songId);
        clearLocalSongLoading(songId);

        return deleteResult;
      },
      formatDeleteFailure: (songName, error) =>
        formatText(text.logs.localScoreDeleteFailed, {
          error: String(error instanceof Error ? error.message : error),
          songName,
        }),
      librarySongs: librarySongsRef.current,
      onBeforeLibraryMutation,
      onDeleted,
      onSuccessfulDelete: (librarySong) => {
        const nextFallbackSongs = {
          ...migrationFallbackSongsRef.current,
        };

        delete nextFallbackSongs[librarySong.id];
        migrationFallbackSongsRef.current = nextFallbackSongs;
        setMigrationFallbackSongs(nextFallbackSongs);
        const removedCollections = removeSongFromAllCollections({
          likedSongs: likedSongsRef.current,
          playlists: playlistsRef.current,
          songId: librarySong.id,
        });
        likedSongsRef.current = removedCollections.likedSongs;
        playlistsRef.current = removedCollections.playlists;
        setLikedSongs(removedCollections.likedSongs);
        setPlaylists(removedCollections.playlists);
        const keepSong = (song: LibrarySong) => song.id !== librarySong.id;
        librarySongsRef.current = librarySongsRef.current.filter(keepSong);
        localLibrarySongsRef.current = localLibrarySongsRef.current.filter(keepSong);
        setLocalLibrarySongs(localLibrarySongsRef.current);
        if (selectedSongIdRef.current === librarySong.id) {
          updateSelectedSongId(null);
        }
        if (playbackSongIdRef.current === librarySong.id) {
          updatePlaybackSongId(null);
        }
      },
      showNotice,
      songIndex,
      stopPlaybackBeforeDelete: options.stopPlaybackBeforeDelete,
    });
  }

  function applyScoreLibrary(library: PersistedAppData["library"]) {
    const nextLocalLibrarySongs = library.librarySongs;
    const nextLibrarySongs = [...builtInLibrarySongs, ...nextLocalLibrarySongs];
    const nextSelectedPlaylistId =
      library.selectedPlaylistId !== null &&
      library.playlists.some((playlist) => playlist.id === library.selectedPlaylistId)
        ? library.selectedPlaylistId
        : library.playlists[0]?.id ?? null;
    const nextSelectedSongId =
      library.selectedSongIndex !== null
        ? nextLocalLibrarySongs[library.selectedSongIndex]?.id ?? null
        : null;

    localLibrarySongsRef.current = nextLocalLibrarySongs;
    librarySongsRef.current = nextLibrarySongs;
    importedScoreSongLoaderRef.current.clear();
    const nextFallbackSongs = library.migrationFallbackSongs ?? {};

    migrationFallbackSongsRef.current = nextFallbackSongs;
    likedSongsRef.current = library.likedSongs;
    playlistsRef.current = library.playlists;
    selectedSongIdRef.current = nextSelectedSongId;
    clearAllLocalSongLoading();
    setLocalLibrarySongs(nextLocalLibrarySongs);
    setMigrationFallbackSongs(nextFallbackSongs);
    setLikedSongs(library.likedSongs);
    setPlaylists(library.playlists);
    librarySorting.applyPreferences(library.sorting, library.playlists);
    setSelectedPlaylistId(nextSelectedPlaylistId);
    setSelectedLibraryCategory(library.selectedLibraryCategory);
    setBuiltInPage(1);
    updateSelectedSongId(nextSelectedSongId);
    setImportError("");
    setSearchQuery("");
  }

  return {
    sortingControls,
    librarySortingPreferences: librarySorting.preferences,
    libraryOrderRevision: librarySorting.orderRevision,
    allLibraryItems,
    applyScoreLibrary,
    currentSelectedSong,
    handleAddSongToPlaylist,
    handleAddSongsToPlaylist,
    handleRemoveSongsFromPlaylist,
    handleCreatePlaylist,
    handleCreatePlaylistWithSong,
    handleCreatePlaylistWithSongs,
    handleDeleteLocalSong,
    handleDeletePlaylist,
    handleExportLocalSong,
    handleMoveLocalSong,
    handleMoveLocalSongs,
    handleImportScoreFiles,
    handleLibraryCategoryChange,
    handleLocateSelectedSong,
    handleAddSongsToLiked,
    handleRemoveSongsFromLiked,
    handleRenamePlaylist,
    handleSaveRecordedSong,
    handleSelectImportedSong,
    handleToggleLikedSong,
    handleUpgradeSongToV2,
    reportUpgradeSourceLoadFailure,
    getIsScoreUpgradeInProgress,
    builtInPagination,
    hasSearchQuery,
    hasLoadedBuiltInSongs,
    importError,
    isBuiltInSongLoading,
    isLocalSongExporting,
    isSongLoading,
    librarySongs,
    librarySongsRef,
    likedSongs,
    localLibrarySongs,
    locateScoreRequest,
    pagedVisibleLibraryItems,
    persistedSelectedSongIndex,
    playlists,
    preloadBuiltInSong,
    preloadSong,
    resolveSongForPlayback,
    resolveSongForWarmPreparation,
    searchQuery,
    selectSongByIndex,
    selectedLibraryCategory,
    selectedPlaylist,
    selectedPlaylistId,
    selectedSongId,
    selectedSongIndex,
    setSearchQuery: handleSearchQueryChange,
    setSelectedPlaylistId,
    setSelectedSongId: updateSelectedSongId,
    setSelectedSongIndex,
    validCollectionSongIds,
    visibleLibraryItems,
    currentPlaybackLibrarySong,
    currentPlaybackSong,
    migrationFallbackSongs,
    playbackSongIndex,
    setPlaybackSongId: updatePlaybackSongId,
    setPlaybackSongIndex,
  };
}
