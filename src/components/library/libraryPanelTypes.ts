// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { LocateScoreRequest, UpgradeSongToV2Result } from "../../hooks/useScoreLibrary";
import type { MultiSelectState } from "../../hooks/useMultiSelect";
import type { UiText } from "../../i18n/uiText";
import type { ManualPlaybackUiState } from "../../lib/manualPlaybackState";
import type { V1ToV2ConversionOptions } from "../../lib/v1ToV2Conversion";
import type { LibrarySortingControls } from "../../types/librarySorting";
import type {
  AddSongToPlaylistResult,
  LibrarySongId,
  LibrarySongListItem,
  LocalLibraryGroup,
  UserPlaylist,
} from "../../types/library";
import type { PlaybackState } from "../../types/playback";
import type { Song } from "../../types/score";
import type { V1ToV2UpgradePreferences } from "../../types/v1ToV2Upgrade";
import type { LibraryCategoryId } from "../AppShell";

export type LibraryPanelProps = {
  playbackSongId: LibrarySongId | null;
  playbackState: PlaybackState;
  manualState: ManualPlaybackUiState;
  builtInPagination: {
    end: number;
    onNextPage: () => void;
    onPageChange: (page: number) => void;
    onPreviousPage: () => void;
    page: number;
    pageCount: number;
    pageSize: number;
    start: number;
    total: number;
  } | null;
  hasSearchQuery: boolean;
  importDisabled: boolean;
  importError: string;
  isQueueOpen: boolean;
  items: LibrarySongListItem[];
  sorting: LibrarySortingControls;
  locateScoreRequest: LocateScoreRequest | null;
  onAddSongToPlaylist: (
    playlistId: string,
    songIndex: number,
  ) => AddSongToPlaylistResult;
  onAddToQueue: (songIndex: number) => void;
  onCreatePlaylistWithSong: (
    songIndex: number,
    playlistName?: string,
  ) => void;
  onCreatePlaylistRequest: () => void;
  onDeleteLocalSong: (songIndex: number) => void;
  onExportLocalSong: (songId: LibrarySongId) => void;
  onMoveLocalSong: (songId: LibrarySongId, group: LocalLibraryGroup) => void;
  hasSelectionToMoveToImports?: boolean;
  convertibleSelectionCount?: number;
  likedSongs?: readonly { songId: LibrarySongId }[];
  onAddSongsToLiked?: (songIds: LibrarySongId[]) => void;
  onRemoveSongsFromLiked?: (songIds: LibrarySongId[]) => void;
  onMoveSelectedSongs?: (group: LocalLibraryGroup) => LibrarySongId[];
  onDeletePlaylist: (playlistId: string) => void;
  onImportFiles: (files: File[]) => void;
  onLocateSelectedSong: () => void;
  onPaginationNotice: (message: string) => void;
  onPrepareSong: (songIndex: number) => void;
  onPlaySong: (item: LibrarySongListItem) => void;
  onPlayAll: () => void;
  onPlaySongNext: (songIndex: number) => void;
  onRemoveFromLiked: (songId: LibrarySongId) => void;
  onRemoveSongFromPlaylist: (playlistId: string, songId: LibrarySongId) => void;
  multiSelect: MultiSelectState;
  onDeleteLocalSongs?: (songIds: LibrarySongId[]) => Promise<LibrarySongId[]>;
  onCreatePlaylistWithSongs?: (songIds: LibrarySongId[], playlistName: string) => void;
  onAddSongsToPlaylist?: (playlistId: string, songIds: LibrarySongId[]) => void;
  onRemoveSongsFromPlaylist?: (playlistId: string, songIds: LibrarySongId[]) => void;
  onRenamePlaylist: (playlistId: string) => void;
  onResolveUpgradeSource: (songIndex: number) => Promise<Song | null>;
  onUpgradeSourceLoadFailed: (
    item: LibrarySongListItem,
  ) => void;
  onSearchQueryChange: (query: string) => void;
  onSearchToolbarVisibilityChange?: (isVisible: boolean) => void;
  onSelectSong: (songIndex: number) => void;
  onToggleLiked: (songIndex: number) => void;
  onUpgradeBlocked: () => void;
  onUpgradeSongToV2: (
    songId: LibrarySongId,
    sourceSong: Song,
    options: V1ToV2ConversionOptions,
  ) => Promise<UpgradeSongToV2Result>;
  onV1ToV2UpgradePreferencesChange: (
    preferences: V1ToV2UpgradePreferences,
  ) => void;
  playlists: UserPlaylist[];
  searchQuery: string;
  selectedCategory: LibraryCategoryId;
  selectedPlaylist: UserPlaylist | null;
  selectedPlaylistId: string | null;
  selectedSongIndex: number | null;
  isV1ToV2UpgradePreferenceReady: boolean;
  upgradeBlocked: boolean;
  v1ToV2UpgradePreferences: V1ToV2UpgradePreferences;
  isBuiltInSongLoading: (songId: LibrarySongId) => boolean;
  isLocalSongExporting: (songId: LibrarySongId) => boolean;
  text: UiText["library"];
};

export type BuiltInLibraryPaginationState = NonNullable<
  LibraryPanelProps["builtInPagination"]
>;
