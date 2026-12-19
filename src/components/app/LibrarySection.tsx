// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { useExperimentalInput } from "../../hooks/useExperimentalInput";
import type { useLibraryDialogs } from "../../hooks/useLibraryDialogs";
import type { useMultiSelect } from "../../hooks/useMultiSelect";
import type { usePlaybackCoordinator } from "../../hooks/usePlaybackCoordinator";
import type { usePlaybackOutput } from "../../hooks/usePlaybackOutput";
import type { usePreviewPlayback } from "../../hooks/usePreviewPlayback";
import type { useScoreLibrary } from "../../hooks/useScoreLibrary";
import type { useScoreUpgradeGuard } from "../../hooks/useScoreUpgradeGuard";
import type { useV1ToV2UpgradePreferences } from "../../hooks/useV1ToV2UpgradePreferences";
import { getLocalLibraryMoveTarget } from "../../lib/libraryGroups";
import { getV1ToV2UpgradePreferenceReadiness } from "../../lib/libraryUpgradePresentation";
import { LibraryPanel } from "../LibraryPanel";

type LibrarySectionProps = {
  multiSelect: ReturnType<typeof useMultiSelect>;
  libraryDialogs: ReturnType<typeof useLibraryDialogs>;
  playbackCoordinator: ReturnType<typeof usePlaybackCoordinator>;
  playbackOutput: ReturnType<typeof usePlaybackOutput>;
  previewPlayback: ReturnType<typeof usePreviewPlayback>;
  scoreLibrary: ReturnType<typeof useScoreLibrary>;
  scoreUpgradeGuard: ReturnType<typeof useScoreUpgradeGuard>;
  experimentalInput: ReturnType<typeof useExperimentalInput>;
  v1ToV2UpgradePreferences: ReturnType<typeof useV1ToV2UpgradePreferences>;
  isAppDataLoaded: boolean;
  isAnyPlaybackActive: boolean;
  isLocalSongDeleteBlocked: boolean;
  isQueueOpen: boolean;
  onAddSongToQueue: (songIndex: number) => void;
  onPlaySongNext: (songIndex: number) => void;
  onImportFiles: (files: File[]) => void;
  onPrepareSong: (songIndex: number) => void;
  onCreatePlaylistRequest: () => void;
  onSearchToolbarVisibilityChange: (isVisible: boolean) => void;
  onSelectSong: (songIndex: number) => void;
  onNotice: (message: string) => void;
  text: UiText["library"];
};

export function LibrarySection({
  multiSelect,
  libraryDialogs,
  playbackCoordinator,
  playbackOutput,
  previewPlayback,
  scoreLibrary,
  scoreUpgradeGuard,
  experimentalInput,
  v1ToV2UpgradePreferences,
  isAppDataLoaded,
  isAnyPlaybackActive,
  isLocalSongDeleteBlocked,
  isQueueOpen,
  onAddSongToQueue,
  onPlaySongNext,
  onImportFiles,
  onPrepareSong,
  onCreatePlaylistRequest,
  onSearchToolbarVisibilityChange,
  onSelectSong,
  onNotice,
  text,
}: LibrarySectionProps) {
  return (
    <LibraryPanel
      builtInPagination={scoreLibrary.builtInPagination}
      playbackSongId={
        playbackOutput.mode === "preview"
          ? previewPlayback.getActivePreviewPlaybackSongId()
          : experimentalInput.getActiveManualPlaybackSongId() ??
            (playbackOutput.mode === "experimental-foreground"
              ? experimentalInput.getActiveForegroundPlaybackSongId()
              : experimentalInput.getActiveTargetWindowPlaybackSongId())
      }
      playbackState={playbackOutput.playbackState}
      manualState={
        playbackOutput.isRealInputOutput &&
        experimentalInput.getActiveManualPlaybackSongId() !== null
          ? playbackOutput.manualState
          : "idle"
      }
      importError={scoreLibrary.importError}
      importDisabled={isAnyPlaybackActive}
      isV1ToV2UpgradePreferenceReady={
        getV1ToV2UpgradePreferenceReadiness(isAppDataLoaded)
      }
      isQueueOpen={isQueueOpen}
      hasSearchQuery={scoreLibrary.hasSearchQuery}
      items={scoreLibrary.pagedVisibleLibraryItems}
      sorting={scoreLibrary.sortingControls}
      locateScoreRequest={scoreLibrary.locateScoreRequest}
      multiSelect={multiSelect}
      onAddSongToPlaylist={scoreLibrary.handleAddSongToPlaylist}
      onAddToQueue={onAddSongToQueue}
      onCreatePlaylistWithSong={scoreLibrary.handleCreatePlaylistWithSong}
      onCreatePlaylistWithSongs={scoreLibrary.handleCreatePlaylistWithSongs}
      onCreatePlaylistRequest={onCreatePlaylistRequest}
      onDeleteLocalSong={libraryDialogs.requestDeleteLocalSong}
      onExportLocalSong={(songId) => {
        void scoreLibrary.handleExportLocalSong(songId);
      }}
      hasSelectionToMoveToImports={
        multiSelect.count > 0 &&
        scoreLibrary.localLibrarySongs.some(
          (song) =>
            multiSelect.selected.has(song.id) &&
            getLocalLibraryMoveTarget(song) === "imported",
        )
      }
      convertibleSelectionCount={
        multiSelect.count === 0
          ? 0
          : scoreLibrary.localLibrarySongs.filter(
              (song) =>
                multiSelect.selected.has(song.id) &&
                getLocalLibraryMoveTarget(song) === "converted",
            ).length
      }
      onMoveLocalSong={scoreLibrary.handleMoveLocalSong}
      onMoveSelectedSongs={(group) =>
        scoreLibrary.handleMoveLocalSongs([...multiSelect.selected], group)
      }
      onDeletePlaylist={libraryDialogs.requestDeletePlaylist}
      onImportFiles={onImportFiles}
      onLocateSelectedSong={scoreLibrary.handleLocateSelectedSong}
      onPaginationNotice={onNotice}
      onPrepareSong={onPrepareSong}
      onPlayAll={playbackCoordinator.handlePlayAllPlaylist}
      onPlaySong={playbackCoordinator.handlePlayLibraryItem}
      onPlaySongNext={onPlaySongNext}
      onRemoveFromLiked={playbackCoordinator.handleRemoveFromLiked}
      likedSongs={scoreLibrary.likedSongs}
      onAddSongsToLiked={scoreLibrary.handleAddSongsToLiked}
      onRemoveSongsFromLiked={playbackCoordinator.handleRemoveSongsFromLiked}
      onRemoveSongFromPlaylist={
        playbackCoordinator.handleRemoveSongFromPlaylist
      }
      onDeleteLocalSongs={
        isLocalSongDeleteBlocked
          ? undefined
          : playbackCoordinator.handleDeleteLocalSongs
      }
      onAddSongsToPlaylist={scoreLibrary.handleAddSongsToPlaylist}
      onRemoveSongsFromPlaylist={playbackCoordinator.handleRemoveSongsFromPlaylist}
      onResolveUpgradeSource={scoreLibrary.preloadSong}
      onUpgradeSourceLoadFailed={(item) =>
        scoreLibrary.reportUpgradeSourceLoadFailure(item.librarySong.id)
      }
      onRenamePlaylist={libraryDialogs.requestRenamePlaylist}
      onSearchQueryChange={scoreLibrary.setSearchQuery}
      onSearchToolbarVisibilityChange={onSearchToolbarVisibilityChange}
      onSelectSong={onSelectSong}
      onToggleLiked={playbackCoordinator.handleToggleLikedSong}
      onUpgradeBlocked={scoreUpgradeGuard.reportBlocked}
      onUpgradeSongToV2={(songId, sourceSong, options) =>
        scoreLibrary.handleUpgradeSongToV2(songId, options, {
          getBlockedMessage: scoreUpgradeGuard.getBlockedMessage,
          resolvedSourceSong: sourceSong,
        })
      }
      onV1ToV2UpgradePreferencesChange={
        v1ToV2UpgradePreferences.updatePreferences
      }
      playlists={scoreLibrary.playlists}
      searchQuery={scoreLibrary.searchQuery}
      selectedCategory={scoreLibrary.selectedLibraryCategory}
      selectedPlaylist={scoreLibrary.selectedPlaylist}
      selectedPlaylistId={scoreLibrary.selectedPlaylistId}
      selectedSongIndex={scoreLibrary.selectedSongIndex}
      upgradeBlocked={scoreUpgradeGuard.isBlocked}
      v1ToV2UpgradePreferences={v1ToV2UpgradePreferences.preferences}
      isBuiltInSongLoading={scoreLibrary.isBuiltInSongLoading}
      isLocalSongExporting={scoreLibrary.isLocalSongExporting}
      text={text}
    />
  );
}
