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
            className="library-collect-dialog w-[min(420px,100%)] grid gap-[12px] p-[20px] border border-solid border-[color:var(--app-separator)] rounded-[var(--app-radius-xl)] bg-[color:var(--app-surface)] shadow-[var(--app-shadow-dialog)]"
            aria-describedby={undefined}
          >
            <div className="library-add-dialog-header flex items-center justify-between gap-[12px]">
              <Dialog.Title asChild>
                <h3 className="text-[17px]">{text.addToPlaylistDialogTitle}</h3>
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  className="library-add-dialog-close min-h-[34px] px-[10px] py-0 border border-solid border-[color:var(--app-control-border)] rounded-[var(--app-radius-sm)] text-[color:var(--app-label)] bg-[color:var(--app-surface)] cursor-pointer hover:bg-[color:var(--app-fill)] focus-visible:bg-[color:var(--app-fill)] focus-visible:outline-none"
                  type="button"
                  aria-label={text.closeDialog}
                >
                  {text.closeDialog}
                </button>
              </Dialog.Close>
            </div>
            <button
              className="library-collect-create flex min-h-[34px] items-center gap-[8px] px-[12px] py-0 border border-solid border-[color:var(--app-control-border)] rounded-[var(--app-radius-sm)] text-left text-[color:var(--app-label)] bg-[color:var(--app-surface)] cursor-pointer transition-[background-color,border-color,color] duration-[120ms] ease-[ease] hover:bg-[color:var(--app-fill)] focus-visible:bg-[color:var(--app-fill)] focus-visible:outline-none"
              type="button"
              onClick={onCreatePlaylist}
            >
              <LibraryPlusIcon />
              {text.createPlaylistAndAdd}
            </button>
            {playlists.length === 0 ? (
              <p className="library-empty-note text-[color:var(--app-label-secondary)] text-[13px]">
                {text.noPlaylists}
              </p>
            ) : (
              <div className="library-collect-list max-h-[min(320px,50vh)] grid gap-[6px] overflow-y-auto pr-[2px]">
                {playlists.map((playlist) => (
                  <button
                    className="library-collect-row flex min-h-[34px] items-center justify-between gap-[12px] px-[12px] py-0 border border-solid border-[color:var(--app-control-border)] rounded-[var(--app-radius-sm)] text-left text-[color:var(--app-label)] bg-[color:var(--app-surface)] cursor-pointer hover:bg-[color:var(--app-fill)] focus-visible:bg-[color:var(--app-fill)] focus-visible:outline-none"
                    key={playlist.id}
                    type="button"
                    onClick={() => onAdd(playlist.id)}
                  >
                    <span>{playlist.name}</span>
                    <small className="text-[color:var(--app-label-secondary)]">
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
