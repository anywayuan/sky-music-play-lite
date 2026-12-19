// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import type { LikedSongEntry, UserPlaylist } from "../../../types/library";
import { isRecord } from "../common";

export function sanitizeLikedSongs(
  rawLikedSongs: unknown,
  validSongIds: Set<string> | null,
): LikedSongEntry[] {
  if (!Array.isArray(rawLikedSongs)) {
    return [];
  }

  const seenSongIds = new Set<string>();

  return rawLikedSongs.reduce<LikedSongEntry[]>((nextEntries, rawEntry) => {
    if (
      !isRecord(rawEntry) ||
      typeof rawEntry.songId !== "string" ||
      (validSongIds !== null && !validSongIds.has(rawEntry.songId)) ||
      seenSongIds.has(rawEntry.songId)
    ) {
      return nextEntries;
    }

    seenSongIds.add(rawEntry.songId);
    nextEntries.push({
      likedAt: typeof rawEntry.likedAt === "number" ? rawEntry.likedAt : Date.now(),
      songId: rawEntry.songId,
    });

    return nextEntries;
  }, []);
}

export function sanitizePlaylists(
  rawPlaylists: unknown,
  validSongIds: Set<string> | null,
): UserPlaylist[] {
  if (!Array.isArray(rawPlaylists)) {
    return [];
  }

  return rawPlaylists.reduce<UserPlaylist[]>((nextPlaylists, rawPlaylist) => {
    if (
      !isRecord(rawPlaylist) ||
      typeof rawPlaylist.id !== "string" ||
      typeof rawPlaylist.name !== "string"
    ) {
      return nextPlaylists;
    }

    const songIds = Array.isArray(rawPlaylist.songIds)
      ? Array.from(
          new Set(
            rawPlaylist.songIds.filter(
              (songId): songId is string =>
                typeof songId === "string" &&
                (validSongIds === null || validSongIds.has(songId)),
            ),
          ),
        )
      : [];

    nextPlaylists.push({
      createdAt:
        typeof rawPlaylist.createdAt === "number"
          ? rawPlaylist.createdAt
          : Date.now(),
      id: rawPlaylist.id,
      name: rawPlaylist.name.trim() || "Playlist",
      songIds,
      updatedAt:
        typeof rawPlaylist.updatedAt === "number"
          ? rawPlaylist.updatedAt
          : Date.now(),
    });

    return nextPlaylists;
  }, []);
}

export function sanitizeSelectedPlaylistId(
  rawPlaylistId: unknown,
  playlists: UserPlaylist[],
) {
  if (
    typeof rawPlaylistId === "string" &&
    playlists.some((playlist) => playlist.id === rawPlaylistId)
  ) {
    return rawPlaylistId;
  }

  return playlists[0]?.id ?? null;
}

export function sanitizeSelectedSongIndex(
  rawSongIndex: unknown,
  songCount: number,
) {
  if (
    typeof rawSongIndex !== "number" ||
    !Number.isInteger(rawSongIndex) ||
    rawSongIndex < 0 ||
    rawSongIndex >= songCount
  ) {
    return null;
  }

  return rawSongIndex;
}
