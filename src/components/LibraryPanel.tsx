// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { ListChecks } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLibraryToolbarVisibility } from "../hooks/useLibraryToolbarVisibility";
import { getLibraryEditModeActions } from "../lib/librarySortEditing";
import { requestUpgradeSourceWhenReady } from "../lib/libraryUpgradePresentation";
import type {
  LibrarySongId,
  LibrarySongListItem,
  LocalLibraryGroup,
} from "../types/library";
import type { Song } from "../types/score";
import { CreatePlaylistDialog } from "./CreatePlaylistDialog";
import { LibrarySortingControl } from "./LibrarySortingControl";
import { MultiSelectToolbar } from "./MultiSelectToolbar";
import { UpgradeScoreToV2Dialog } from "./UpgradeScoreToV2Dialog";
import { AddToPlaylistPopup } from "./library/AddToPlaylistPopup";
import { BuiltInLibraryPagination } from "./library/BuiltInLibraryPagination";
import { LibraryImportArea } from "./library/LibraryImportArea";
import { LibraryLocateIcon } from "./library/LibraryIcons";
import { LibrarySongTable } from "./library/LibrarySongTable";
import { PlaylistHeader } from "./library/PlaylistHeader";
import type { LibraryPanelProps } from "./library/libraryPanelTypes";
import { getLibraryEmptyState } from "./library/libraryPanelEmptyState";

export function LibraryPanel({
  playbackSongId,
  playbackState,
  manualState,
  builtInPagination,
  hasSearchQuery,
  importDisabled,
  importError,
  isV1ToV2UpgradePreferenceReady,
  isQueueOpen,
  items,
  sorting,
  locateScoreRequest,
  onAddSongToPlaylist,
  onAddToQueue,
  onCreatePlaylistWithSong,
  onCreatePlaylistRequest,
  onDeleteLocalSong,
  onExportLocalSong,
  onMoveLocalSong,
  onMoveSelectedSongs,
  convertibleSelectionCount = 0,
  hasSelectionToMoveToImports = false,
  likedSongs = [],
  onAddSongsToLiked,
  onRemoveSongsFromLiked,
  onDeletePlaylist,
  onImportFiles,
  onLocateSelectedSong,
  onPaginationNotice,
  onPlayAll,
  onPlaySong,
  onPlaySongNext,
  onPrepareSong,
  onRemoveFromLiked,
  onRemoveSongFromPlaylist,
  onDeleteLocalSongs,
  onAddSongsToPlaylist,
  onCreatePlaylistWithSongs,
  onRemoveSongsFromPlaylist,
  multiSelect,
  onResolveUpgradeSource,
  onUpgradeSourceLoadFailed,
  onUpgradeBlocked,
  onUpgradeSongToV2,
  onV1ToV2UpgradePreferencesChange,
  onRenamePlaylist,
  onSearchQueryChange,
  onSearchToolbarVisibilityChange,
  onSelectSong,
  onToggleLiked,
  playlists,
  searchQuery,
  selectedCategory,
  selectedPlaylist,
  selectedPlaylistId,
  selectedSongIndex,
  upgradeBlocked,
  v1ToV2UpgradePreferences,
  isBuiltInSongLoading,
  isLocalSongExporting,
  text,
}: LibraryPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const searchToolbarRef = useRef<HTMLDivElement | null>(null);
  const [showLocateButton, setShowLocateButton] = useState(false);
  const locateHideTimerRef = useRef<number | null>(null);
  const selectionScope = JSON.stringify([selectedCategory, selectedCategory === "playlists" ? selectedPlaylistId : null]);
  const [playlistTarget, setPlaylistTarget] = useState<
    { item: LibrarySongListItem } | { songIds: LibrarySongId[]; scope: string } | null
  >(null);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  if (playlistTarget && "songIds" in playlistTarget &&
      (playlistTarget.scope !== selectionScope || !multiSelect.enabled)) {
    setPlaylistTarget(null);
    setIsCreatingPlaylist(false);
  }
  const [upgradeDialogState, setUpgradeDialogState] = useState<{
    item: LibrarySongListItem;
    sourceSong: Song;
  } | null>(null);
  const latestUpgradeSourceRequestIdRef = useRef(0);
  const [openActionMenuSongId, setOpenActionMenuSongId] =
    useState<LibrarySongId | null>(null);
  useLibraryToolbarVisibility(searchToolbarRef, onSearchToolbarVisibilityChange);

  const { toggleMultiSelect, toggleSorting } = useMemo(
    () => getLibraryEditModeActions(multiSelect, sorting),
    [multiSelect, sorting],
  );

  // Ctrl+Shift+M
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        event.shiftKey &&
        (event.key === "M" || event.key === "m")
      ) {
        event.preventDefault();
        if (!event.repeat) toggleMultiSelect();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleMultiSelect]);
  const isLocalImports = selectedCategory === "local-imports";
  const showDeleteSelected = isLocalImports || selectedCategory === "converted";
  const isPlaylists = selectedCategory === "playlists";
  const isBuiltIn = selectedCategory === "built-in";

  // 批量移动分类的目标组：只有这两个分类支持互相移动。
  // 「本地导入 → 已转换」只对 V2 曲谱有效，所以还要求选中集合里
  // 至少有一首可移动的曲谱，否则按钮点了没有任何效果。
  const batchMoveTarget = useMemo<LocalLibraryGroup | null>(() => {
    if (isLocalImports) {
      return convertibleSelectionCount > 0 ? "converted" : null;
    }
    if (selectedCategory === "converted") {
      return hasSelectionToMoveToImports ? "imported" : null;
    }
    return null;
  }, [isLocalImports, selectedCategory, hasSelectionToMoveToImports, convertibleSelectionCount]);
  const likedIds = new Set(likedSongs.map(entry => entry.songId));
  const canAddToLiked = [...multiSelect.selected].some(id => !likedIds.has(id));
  const emptyState = text.categoryEmptyStates[selectedCategory];
  const listEmptyState = getLibraryEmptyState({
    hasSearchQuery,
    selectedCategory,
    text,
  });

  function requestUpgrade(item: LibrarySongListItem) {
    setOpenActionMenuSongId(null);

    if (!isV1ToV2UpgradePreferenceReady) {
      return;
    }

    if (upgradeBlocked) {
      onUpgradeBlocked();
      return;
    }

    void requestUpgradeSourceWhenReady({
      getLatestRequestId: () =>
        latestUpgradeSourceRequestIdRef.current,
      isV1ToV2UpgradePreferenceReady,
      loadSource: () => onResolveUpgradeSource(item.songIndex),
      onFailed: () => onUpgradeSourceLoadFailed(item),
      onLoaded: (sourceSong) =>
        setUpgradeDialogState({ item, sourceSong }),
      setLatestRequestId: (requestId) => {
        latestUpgradeSourceRequestIdRef.current = requestId;
      },
    });
  }
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPlaylistTarget(null);
        setIsCreatingPlaylist(false);
        setOpenActionMenuSongId(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function clearLocateHideTimer() {
      if (locateHideTimerRef.current !== null) {
        window.clearTimeout(locateHideTimerRef.current);
        locateHideTimerRef.current = null;
      }
    }

    clearLocateHideTimer();
    setShowLocateButton(false);

    if (isQueueOpen || selectedSongIndex === null) {
      return;
    }

    const scrollContainer = panelRef.current?.closest(".app-layout");

    if (!(scrollContainer instanceof HTMLElement)) {
      return;
    }
    const scrollElement = scrollContainer;

    function handleScroll() {
      clearLocateHideTimer();

      if (scrollElement.scrollTop <= 120) {
        setShowLocateButton(false);
        return;
      }

      setShowLocateButton(true);
      locateHideTimerRef.current = window.setTimeout(() => {
        setShowLocateButton(false);
        locateHideTimerRef.current = null;
      }, 3000);
    }

    scrollElement.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      scrollElement.removeEventListener("scroll", handleScroll);
      clearLocateHideTimer();
    };
  }, [isQueueOpen, selectedSongIndex]);

  return (
    <section ref={panelRef} className="library-panel" aria-label={text.aria}>
      <div className="library-content">
        <div ref={searchToolbarRef} className="library-content-header">
          <div className="library-search-actions">
            <label className="library-search">
              <span className="sr-only">{text.searchPlaceholder}</span>
              <input
                type="search"
                value={searchQuery}
                placeholder={text.searchPlaceholder}
                onChange={(event) => onSearchQueryChange(event.currentTarget.value)}
              />
            </label>
            <button
              className="library-multi-select-control"
              type="button"
              aria-pressed={multiSelect.enabled}
              onClick={toggleMultiSelect}
            >
              <ListChecks className="library-title-icon" aria-hidden="true" />
              {multiSelect.enabled ? text.multiSelectExit : text.multiSelectMode}
            </button>
          </div>
          <div className="library-content-actions">
            <div className="library-sort-group">
              <LibrarySortingControl
                sorting={{ ...sorting, onToggleEditing: toggleSorting }}
                disabled={isPlaylists && !selectedPlaylist}
                text={text.sorting}
              />
            </div>
            {isLocalImports ? (
              <LibraryImportArea
                importDisabled={importDisabled}
                onImportFiles={onImportFiles}
                text={text}
              />
            ) : null}
          </div>
        </div>
        {sorting.mode === "custom" && !sorting.canEdit && (!isPlaylists || selectedPlaylist) ? (
          <p className="library-sort-hint">{text.sorting.searchDisabled}</p>
        ) : sorting.isEditing ? (
          <p className="library-sort-hint">
            {text.sorting.customHint}{isBuiltIn ? ` ${text.sorting.pageHint}` : ""}
          </p>
        ) : selectedCategory === "liked" && sorting.mode.startsWith("added-") ? (
          <p className="library-sort-hint">{text.sorting.likedTime}</p>
        ) : null}
        <MultiSelectToolbar
          key={selectionScope}
          multiSelect={multiSelect}
          text={text}
          visibleSongIds={items.map((item) => item.librarySong.id)}
          selectedPlaylistId={selectedPlaylistId}
          isViewingPlaylist={isPlaylists}
          onAddSongsToLiked={selectedCategory !== "liked" && canAddToLiked ? onAddSongsToLiked : undefined}
          onRemoveSongsFromLiked={selectedCategory === "liked" ? onRemoveSongsFromLiked : undefined}
          showDeleteSelected={showDeleteSelected}
          onDeleteLocalSongs={showDeleteSelected ? onDeleteLocalSongs : undefined}
          onOpenAddToPlaylist={onAddSongsToPlaylist && onCreatePlaylistWithSongs
            ? (songIds) => setPlaylistTarget({ songIds, scope: selectionScope })
            : undefined}
          onRemoveSongsFromPlaylist={onRemoveSongsFromPlaylist}
          moveTargetGroup={batchMoveTarget}
          convertibleSelectionCount={convertibleSelectionCount}
          onMoveSelectedSongs={onMoveSelectedSongs}
        />
        {isLocalImports && importError ? (
          <p className="parse-error library-import-error" role="alert">
            {importError}
          </p>
        ) : null}
        {isPlaylists && selectedPlaylist ? (
          <PlaylistHeader
            onDeletePlaylist={onDeletePlaylist}
            onPlayAll={onPlayAll}
            onRenamePlaylist={onRenamePlaylist}
            selectedPlaylist={selectedPlaylist}
            selectedPlaylistId={selectedPlaylistId}
            visibleSongCount={selectedPlaylist.songIds.length}
            text={text}
          />
        ) : null}
        {isBuiltIn && items.length === 0 && !hasSearchQuery ? (
          <div className="library-empty">
            <h3>{emptyState.title}</h3>
            <p>{emptyState.description}</p>
          </div>
        ) : isPlaylists && !selectedPlaylist ? (
          <div className="library-empty">
            <h3>
              {playlists.length === 0
                ? text.noPlaylistsTitle
                : text.playlistEmptyTitle}
            </h3>
            <p>
              {playlists.length === 0
                ? text.noPlaylistsDescription
                : text.playlistEmptyDescription}
            </p>
            <button
              className="library-empty-action"
              type="button"
              onClick={onCreatePlaylistRequest}
            >
              {text.createPlaylist}
            </button>
          </div>
        ) : (
          <LibrarySongTable
            multiSelect={multiSelect}
            sorting={sorting}
            rowNumberStart={isBuiltIn ? builtInPagination?.start || 1 : 1}
            playbackSongId={playbackSongId}
            playbackState={playbackState}
            manualState={manualState}
            isV1ToV2UpgradePreferenceReady={
              isV1ToV2UpgradePreferenceReady
            }
            emptyDescription={listEmptyState.description}
            emptyTitle={listEmptyState.title}
            items={items}
            locateScoreRequest={locateScoreRequest}
            isBuiltInSongLoading={isBuiltInSongLoading}
            onAddToQueue={onAddToQueue}
            onCloseActionMenu={() => setOpenActionMenuSongId(null)}
            onDeleteLocalSong={onDeleteLocalSong}
            onExportLocalSong={onExportLocalSong}
            onMoveLocalSong={onMoveLocalSong}
            onOpenActionMenu={(songId) => setOpenActionMenuSongId(songId)}
            onOpenCollectDialog={(item) => {
              setOpenActionMenuSongId(null);
              setPlaylistTarget({ item });
            }}
            onPlaySong={onPlaySong}
            onPlaySongNext={onPlaySongNext}
            onPrepareSong={onPrepareSong}
            onRemoveFromLiked={onRemoveFromLiked}
            onRemoveSongFromPlaylist={onRemoveSongFromPlaylist}
            onRequestUpgrade={requestUpgrade}
            onSelectSong={onSelectSong}
            onToggleLiked={onToggleLiked}
            selectedCategory={selectedCategory}
            selectedPlaylist={selectedPlaylist}
            selectedSongIndex={selectedSongIndex}
            text={text}
            isLocalSongExporting={isLocalSongExporting}
            openActionMenuSongId={openActionMenuSongId}
          />
        )}
        {isBuiltIn &&
        builtInPagination &&
        (builtInPagination.total > builtInPagination.pageSize ||
          hasSearchQuery) ? (
          <BuiltInLibraryPagination
            hasSearchQuery={hasSearchQuery}
            onPaginationNotice={onPaginationNotice}
            pagination={builtInPagination}
            text={text}
          />
        ) : null}
      </div>
      {showLocateButton && selectedSongIndex !== null && !isQueueOpen ? (
        <button
          className="library-locate-floating-button"
          type="button"
          aria-label={text.locateCurrentScore}
          title={text.locateCurrentScore}
          onClick={onLocateSelectedSong}
        >
          <LibraryLocateIcon />
        </button>
      ) : null}
      {playlistTarget ? (
        <AddToPlaylistPopup
          onAdd={(playlistId) => {
            if ("item" in playlistTarget) {
              const result = onAddSongToPlaylist(playlistId, playlistTarget.item.songIndex);
              if (result.status === "missing") return;
            } else {
              onAddSongsToPlaylist?.(playlistId, playlistTarget.songIds);
              multiSelect.deselect(playlistTarget.songIds);
            }
            setPlaylistTarget(null);
          }}
          onClose={() => {
            setPlaylistTarget(null);
            setIsCreatingPlaylist(false);
          }}
          onCreatePlaylist={() => setIsCreatingPlaylist(true)}
          playlists={playlists}
          text={text}
        />
      ) : null}
      {playlistTarget && isCreatingPlaylist ? (
        <CreatePlaylistDialog
          onClose={() => setIsCreatingPlaylist(false)}
          onCreate={(playlistName) => {
            if ("item" in playlistTarget) {
              onCreatePlaylistWithSong(playlistTarget.item.songIndex, playlistName);
            } else {
              onCreatePlaylistWithSongs?.(playlistTarget.songIds, playlistName);
              multiSelect.deselect(playlistTarget.songIds);
            }
            setIsCreatingPlaylist(false);
            setPlaylistTarget(null);
          }}
          text={text}
        />
      ) : null}
      {upgradeDialogState ? (
        <UpgradeScoreToV2Dialog
          preferences={v1ToV2UpgradePreferences}
          sourceSong={upgradeDialogState.sourceSong}
          text={text.upgradeToV2}
          onClose={() => setUpgradeDialogState(null)}
          onCreate={(options) =>
            onUpgradeSongToV2(
              upgradeDialogState.item.librarySong.id,
              upgradeDialogState.sourceSong,
              options,
            )
          }
          onPreferencesChange={onV1ToV2UpgradePreferencesChange}
        />
      ) : null}
    </section>
  );
}
