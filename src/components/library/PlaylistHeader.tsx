// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useState } from "react";
import type { LibraryPanelProps } from "./libraryPanelTypes";

export function PlaylistHeader({
  onDeletePlaylist,
  onPlayAll,
  onRenamePlaylist,
  selectedPlaylist,
  selectedPlaylistId,
  visibleSongCount,
  text,
}: Pick<
  LibraryPanelProps,
  | "onDeletePlaylist"
  | "onRenamePlaylist"
  | "selectedPlaylist"
  | "selectedPlaylistId"
  | "text"
> & {
  onPlayAll: () => void;
  visibleSongCount: number;
}) {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  useEffect(() => {
    setIsMoreMenuOpen(false);
  }, [selectedPlaylistId]);

  if (!selectedPlaylist) {
    return null;
  }

  return (
    <div className="playlist-detail-header">
      <div className="playlist-detail-main">
        <p>
          {text.playlistSongCountMeta.replace(
            "{count}",
            String(visibleSongCount),
          )}
        </p>
      </div>
      <div className="playlist-detail-actions">
        <button
          type="button"
          disabled={visibleSongCount === 0}
          onClick={onPlayAll}
        >
          {text.playAll}
        </button>
        <button
          type="button"
          onClick={() => onRenamePlaylist(selectedPlaylist.id)}
        >
          {text.renamePlaylist}
        </button>
        <span className="playlist-more-anchor">
          <DropdownMenu.Root
            open={isMoreMenuOpen}
            onOpenChange={setIsMoreMenuOpen}
          >
            <DropdownMenu.Trigger asChild>
              <button type="button" aria-label={text.playlistMore}>
                {text.playlistMore}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                className="playlist-more-menu"
                align="end"
                sideOffset={6}
                collisionPadding={8}
              >
                <DropdownMenu.Item asChild>
                  <button
                    className="is-danger"
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      onDeletePlaylist(selectedPlaylist.id);
                    }}
                  >
                    {text.deletePlaylist}
                  </button>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </span>
      </div>
    </div>
  );
}
