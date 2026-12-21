// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  startTransition,
  useMemo,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { LibraryCategoryId } from "../../components/AppShell";
import { filterSongsByQuery } from "../../lib/libraryCollections";
import {
  getLibraryPageItems,
  getLibrarySongPage,
} from "../../lib/libraryPagination";
import { supportsAdditionSort } from "../../lib/librarySorting";
import type {
  LibrarySongId,
  LibrarySongListItem,
  LikedSongEntry,
  UserPlaylist,
} from "../../types/library";
import type { LibrarySortingControls } from "../../types/librarySorting";
import { useLibrarySorting } from "../useLibrarySorting";

export const BUILT_IN_PAGE_SIZE = 10;

type UseLibraryViewStateOptions = {
  allLibraryItems: LibrarySongListItem[];
  builtInPage: number;
  categoryLibraryItems: LibrarySongListItem[];
  catalogReady: boolean;
  deferredSearchQuery: string;
  likedSongs: LikedSongEntry[];
  playlists: UserPlaylist[];
  searchQuery: string;
  selectedLibraryCategory: LibraryCategoryId;
  selectedPlaylistId: string | null;
  selectedSongId: LibrarySongId | null;
  setBuiltInPage: Dispatch<SetStateAction<number>>;
  setPlaylists: Dispatch<SetStateAction<UserPlaylist[]>>;
};

export function useLibraryViewState({
  allLibraryItems,
  builtInPage,
  categoryLibraryItems,
  catalogReady,
  deferredSearchQuery,
  likedSongs,
  playlists,
  searchQuery,
  selectedLibraryCategory,
  selectedPlaylistId,
  selectedSongId,
  setBuiltInPage,
  setPlaylists,
}: UseLibraryViewStateOptions) {
  const librarySorting = useLibrarySorting({
    allItems: allLibraryItems,
    categoryItems: categoryLibraryItems,
    category: selectedLibraryCategory,
    playlistId: selectedPlaylistId,
    playlists,
    setPlaylists,
    likedSongs,
    searchQuery,
    deferredQuery: deferredSearchQuery,
    catalogReady,
  });
  // Playback captures the existing category/search sequence. Display sorting
  // must not silently change repeat/shuffle context when a sort mode changes.
  const visibleLibraryItems = useMemo(
    () => filterSongsByQuery(categoryLibraryItems, deferredSearchQuery),
    [categoryLibraryItems, deferredSearchQuery],
  );
  const sortedVisibleLibraryItems = useMemo(
    () => filterSongsByQuery(librarySorting.sortedItems, deferredSearchQuery),
    [librarySorting.sortedItems, deferredSearchQuery],
  );
  const builtInPagination = useMemo(() => {
    if (selectedLibraryCategory !== "built-in") {
      return null;
    }

    const total = visibleLibraryItems.length;
    const pageCount = Math.max(1, Math.ceil(total / BUILT_IN_PAGE_SIZE));
    const page = Math.min(Math.max(builtInPage, 1), pageCount);
    const start = total === 0 ? 0 : (page - 1) * BUILT_IN_PAGE_SIZE + 1;
    const end = Math.min(page * BUILT_IN_PAGE_SIZE, total);

    return {
      end,
      // Navigate from the clamped page shown to the user; the stored page can
      // remain higher while a search temporarily has fewer results.
      onNextPage: () =>
        startTransition(() => {
          setBuiltInPage((currentPage) => {
            const currentVisiblePage = Math.min(Math.max(currentPage, 1), pageCount);
            return Math.min(currentVisiblePage + 1, pageCount);
          });
        }),
      onPageChange: (nextPage: number) => {
        if (!Number.isSafeInteger(nextPage)) {
          return;
        }

        startTransition(() => {
          setBuiltInPage(Math.min(Math.max(nextPage, 1), pageCount));
        });
      },
      onPreviousPage: () =>
        startTransition(() => {
          setBuiltInPage((currentPage) => {
            const currentVisiblePage = Math.min(Math.max(currentPage, 1), pageCount);
            return Math.max(currentVisiblePage - 1, 1);
          });
        }),
      page,
      pageCount,
      pageSize: BUILT_IN_PAGE_SIZE,
      start,
      total,
    };
  }, [builtInPage, selectedLibraryCategory, visibleLibraryItems.length]);
  const pagedVisibleLibraryItems = useMemo(() => {
    if (selectedLibraryCategory !== "built-in" || builtInPagination === null) {
      return sortedVisibleLibraryItems;
    }

    return getLibraryPageItems(
      sortedVisibleLibraryItems, builtInPagination.page, builtInPagination.pageSize,
    );
  }, [builtInPagination, selectedLibraryCategory, sortedVisibleLibraryItems]);
  const sortingControls: LibrarySortingControls = {
    mode: librarySorting.mode,
    supportsAdded: supportsAdditionSort(selectedLibraryCategory),
    canEdit: librarySorting.canEdit,
    isEditing: librarySorting.isEditing,
    canReorder: librarySorting.canReorder,
    onToggleEditing: librarySorting.toggleEditing,
    onModeChange: (mode) => {
      const nextItems = librarySorting.setMode(mode);
      if (nextItems) {
        // Keep the selected built-in song visible after sorting; the bottom
        // player still resolves selection against the current visible page.
        setBuiltInPage(selectedLibraryCategory === "built-in"
          ? getLibrarySongPage(filterSongsByQuery(nextItems, deferredSearchQuery), selectedSongId, BUILT_IN_PAGE_SIZE)
          : 1);
      }
    },
    onReorder: (songId, targetId, position) => librarySorting.reorder(
      songId, targetId, position, pagedVisibleLibraryItems.map(item => item.librarySong.id),
    ),
  };

  return {
    builtInPagination,
    librarySorting,
    pagedVisibleLibraryItems,
    sortingControls,
    visibleLibraryItems,
  };
}
