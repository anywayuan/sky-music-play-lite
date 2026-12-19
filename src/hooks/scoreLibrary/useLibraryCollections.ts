// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { Dispatch, RefObject, SetStateAction } from "react";
import type { LibraryCategoryId } from "../../components/AppShell";
import type { UiText } from "../../i18n/uiText";
import { formatText } from "../../lib/formatText";
import {
  addLikedSongs,
  addSongToPlaylist,
  createPlaylist,
  getLibrarySongName,
  removeSongFromPlaylist,
  toggleLikedSong,
} from "../../lib/libraryCollections";
import type {
  AddSongToPlaylistResult,
  LibrarySong,
  LibrarySongId,
  LikedSongEntry,
  UserPlaylist,
} from "../../types/library";

type UseLibraryCollectionsOptions = {
  appendLog: (entry: string) => void;
  librarySongsRef: RefObject<LibrarySong[]>;
  playlists: UserPlaylist[];
  selectedPlaylistId: string | null;
  setLikedSongs: Dispatch<SetStateAction<LikedSongEntry[]>>;
  setPlaylists: Dispatch<SetStateAction<UserPlaylist[]>>;
  setSelectedLibraryCategory: Dispatch<SetStateAction<LibraryCategoryId>>;
  setSelectedPlaylistId: Dispatch<SetStateAction<string | null>>;
  showNotice?: (message: string) => void;
  text: UiText;
};

export function useLibraryCollections({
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
}: UseLibraryCollectionsOptions) {
  function handleToggleLikedSong(songIndex: number) {
    const librarySong = librarySongsRef.current[songIndex];

    if (!librarySong) {
      return;
    }

    setLikedSongs((currentLikedSongs) =>
      toggleLikedSong(currentLikedSongs, librarySong.id),
    );
  }

  function handleAddSongsToLiked(songIds: LibrarySongId[]) {
    const selected = new Set(songIds);
    const validIds = librarySongsRef.current.filter(song => selected.has(song.id)).map(song => song.id);
    setLikedSongs(current => addLikedSongs(current, validIds));
  }

  function handleRemoveSongsFromLiked(songIds: LibrarySongId[]) {
    const selected = new Set(songIds);
    setLikedSongs(current => current.filter(entry => !selected.has(entry.songId)));
  }

  function handleCreatePlaylist(
    playlistName: string = text.library.defaultPlaylistName,
  ) {
    const playlist = createPlaylist(
      playlistName.trim() || text.library.defaultPlaylistName,
    );

    setPlaylists((currentPlaylists) => [...currentPlaylists, playlist]);
    setSelectedPlaylistId(playlist.id);
    setSelectedLibraryCategory("playlists");
  }

  function handleRenamePlaylist(playlistId: string, nextName: string) {
    const playlist = playlists.find(
      (currentPlaylist) => currentPlaylist.id === playlistId,
    );

    if (!playlist) {
      return;
    }

    setPlaylists((currentPlaylists) =>
      currentPlaylists.map((currentPlaylist) =>
        currentPlaylist.id === playlistId
          ? {
              ...currentPlaylist,
              name: nextName.trim() || playlist.name,
              updatedAt: Date.now(),
            }
          : currentPlaylist,
      ),
    );
  }

  function handleDeletePlaylist(playlistId: string) {
    const playlist = playlists.find(
      (currentPlaylist) => currentPlaylist.id === playlistId,
    );

    if (!playlist) {
      return;
    }

    setPlaylists((currentPlaylists) => {
      const deletedPlaylistIndex = currentPlaylists.findIndex(
        (currentPlaylist) => currentPlaylist.id === playlistId,
      );
      const nextPlaylists = currentPlaylists.filter(
        (currentPlaylist) => currentPlaylist.id !== playlistId,
      );

      if (selectedPlaylistId === playlistId) {
        setSelectedPlaylistId(
          nextPlaylists[Math.min(deletedPlaylistIndex, nextPlaylists.length - 1)]
            ?.id ?? null,
        );
      }

      return nextPlaylists;
    });
  }

  function handleAddSongToPlaylist(
    playlistId: string,
    songIndex: number,
  ): AddSongToPlaylistResult {
    const librarySong = librarySongsRef.current[songIndex];
    const playlist = playlists.find(
      (currentPlaylist) => currentPlaylist.id === playlistId,
    );

    if (!librarySong || !playlist) {
      return { status: "missing" };
    }

    if (playlist.songIds.includes(librarySong.id)) {
      const message = formatText(text.logs.playlistSongAlreadyExists, {
        songName: getLibrarySongName(librarySong),
      });

      appendLog(message);
      showNotice?.(message);
      return { message, status: "duplicate" };
    }

    setPlaylists((currentPlaylists) =>
      currentPlaylists.map((currentPlaylist) =>
        currentPlaylist.id === playlistId
          ? addSongToPlaylist(currentPlaylist, librarySong.id)
          : currentPlaylist,
      ),
    );

    return { status: "added" };
  }

  function handleCreatePlaylistWithSong(
    songIndex: number,
    playlistName: string = text.library.defaultPlaylistName,
  ) {
    const librarySong = librarySongsRef.current[songIndex];

    if (!librarySong) {
      return;
    }

    handleCreatePlaylistWithSongs([librarySong.id], playlistName);
  }

  function handleCreatePlaylistWithSongs(songIds: LibrarySongId[], playlistName: string) {
    const availableIds = new Set(librarySongsRef.current.map(song => song.id));
    const validIds = songIds.filter(id => availableIds.has(id));
    if (validIds.length === 0) return;

    const playlist = validIds.reduce(
      addSongToPlaylist,
      createPlaylist(playlistName.trim() || text.library.defaultPlaylistName),
    );

    setPlaylists((currentPlaylists) => [...currentPlaylists, playlist]);
    setSelectedPlaylistId(playlist.id);
    setSelectedLibraryCategory("playlists");
  }

  function handleAddSongsToPlaylist(
    playlistId: string,
    songIds: LibrarySongId[],
  ) {
    const availableIds = new Set(librarySongsRef.current.map(song => song.id));
    const ids = [...new Set(songIds)].filter(id => availableIds.has(id));
    if (ids.length === 0) {
      return;
    }

    setPlaylists((currentPlaylists) =>
      currentPlaylists.map((currentPlaylist) => {
        if (currentPlaylist.id !== playlistId) {
          return currentPlaylist;
        }
        return ids.reduce(addSongToPlaylist, currentPlaylist);
      }),
    );
  }

  function handleRemoveSongsFromPlaylist(
    playlistId: string,
    songIds: LibrarySongId[],
  ) {
    const ids = Array.from(new Set(songIds));
    if (ids.length === 0) {
      return;
    }

    setPlaylists((currentPlaylists) =>
      currentPlaylists.map((currentPlaylist) => {
        if (currentPlaylist.id !== playlistId) {
          return currentPlaylist;
        }
        let next = currentPlaylist;
        for (const songId of ids) {
          next = removeSongFromPlaylist(next, songId);
        }
        return next;
      }),
    );
  }

  return {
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
  };
}
