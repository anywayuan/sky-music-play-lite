// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useRef, useState } from "react";
import type { LibrarySongId } from "../../types/library";

export function useScoreLibrarySongLoadingState() {
  const [loadingBuiltInSongIds, setLoadingBuiltInSongIds] = useState<
    Set<LibrarySongId>
  >(new Set());
  const [loadingLocalSongIds, setLoadingLocalSongIds] = useState<
    Set<LibrarySongId>
  >(new Set());
  const localSongLoadCountsRef = useRef(new Map<LibrarySongId, number>());

  function isBuiltInSongLoading(songId: LibrarySongId) {
    return loadingBuiltInSongIds.has(songId);
  }

  function isSongLoading(songId: LibrarySongId) {
    return loadingBuiltInSongIds.has(songId) || loadingLocalSongIds.has(songId);
  }

  function setBuiltInSongLoading(songId: LibrarySongId, isLoading: boolean) {
    setLoadingBuiltInSongIds((currentLoadingIds) => {
      const nextLoadingIds = new Set(currentLoadingIds);

      if (isLoading) {
        nextLoadingIds.add(songId);
      } else {
        nextLoadingIds.delete(songId);
      }

      return nextLoadingIds;
    });
  }

  function beginLocalSongLoading(songId: LibrarySongId) {
    localSongLoadCountsRef.current.set(
      songId,
      (localSongLoadCountsRef.current.get(songId) ?? 0) + 1,
    );
    setLocalSongLoading(songId, true);

    return () => {
      const nextCount = (localSongLoadCountsRef.current.get(songId) ?? 1) - 1;

      if (nextCount <= 0) {
        localSongLoadCountsRef.current.delete(songId);
        setLocalSongLoading(songId, false);
        return;
      }

      localSongLoadCountsRef.current.set(songId, nextCount);
    };
  }

  function clearLocalSongLoading(songId: LibrarySongId) {
    localSongLoadCountsRef.current.delete(songId);
    setLocalSongLoading(songId, false);
  }

  function clearAllLocalSongLoading() {
    localSongLoadCountsRef.current.clear();
    setLoadingLocalSongIds(new Set());
  }

  function setLocalSongLoading(songId: LibrarySongId, isLoading: boolean) {
    setLoadingLocalSongIds((currentLoadingIds) => {
      const nextLoadingIds = new Set(currentLoadingIds);

      if (isLoading) {
        nextLoadingIds.add(songId);
      } else {
        nextLoadingIds.delete(songId);
      }

      return nextLoadingIds;
    });
  }

  return {
    beginLocalSongLoading,
    clearAllLocalSongLoading,
    clearLocalSongLoading,
    isBuiltInSongLoading,
    isSongLoading,
    setBuiltInSongLoading,
  };
}
