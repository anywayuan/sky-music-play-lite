// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import * as Dialog from "@radix-ui/react-dialog";
import { LibraryPlusIcon } from "./LibraryIcons";
import type { LibraryPanelProps } from "./libraryPanelTypes";

export function AddToPlaylistPopup({
  onAdd,
  onClose,
  onCreatePlaylist,
  playlists,
  text,
}: Pick<
  LibraryPanelProps,
  "playlists" | "text"
> & {
  onAdd: (playlistId: string) => void;
  onClose: () => void;
  onCreatePlaylist: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="library-dialog-backdrop">
          <Dialog.Content
            className="library-collect-dialog"
            aria-describedby={undefined}
          >
            <div className="library-collect-dialog-header">
              <Dialog.Title asChild>
                <h3>{text.addToPlaylistDialogTitle}</h3>
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" aria-label={text.closeDialog}>
                  {text.closeDialog}
                </button>
              </Dialog.Close>
            </div>
            <button
              className="library-collect-create"
              type="button"
              onClick={onCreatePlaylist}
            >
              <LibraryPlusIcon />
              {text.createPlaylistAndAdd}
            </button>
            {playlists.length === 0 ? (
              <p className="library-empty-note">{text.noPlaylists}</p>
            ) : (
              <div className="library-collect-list">
                {playlists.map((playlist) => (
                  <button
                    className="library-collect-row"
                    key={playlist.id}
                    type="button"
                    onClick={() => onAdd(playlist.id)}
                  >
                    <span>{playlist.name}</span>
                    <small>
                      {playlist.songIds.length} {text.playlistSongCount}
                    </small>
                  </button>
                ))}
              </div>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
