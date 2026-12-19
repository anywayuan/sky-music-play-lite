// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { getLocalLibraryMoveTarget } from "../../lib/libraryGroups";
import { getUpgradeToV2ActionState } from "../../lib/libraryUpgradePresentation";
import type { LibrarySongListItem } from "../../types/library";
import type { LibraryPanelProps } from "./libraryPanelTypes";

export function LibraryActionMenu({
  isV1ToV2UpgradePreferenceReady,
  item,
  onAddToQueue,
  onClose,
  onDeleteLocalSong,
  onExportLocalSong,
  onMoveLocalSong,
  onOpenCollectDialog,
  onPlaySong,
  onPlaySongNext,
  onPrepareSong,
  onRemoveFromLiked,
  onRemoveSongFromPlaylist,
  onRequestUpgrade,
  selectedCategory,
  selectedPlaylist,
  text,
  isLocalSongExporting,
  moveActions,
  usesPointerAnchor,
}: Pick<
  LibraryPanelProps,
  | "onAddToQueue"
  | "onDeleteLocalSong"
  | "onExportLocalSong"
  | "onMoveLocalSong"
  | "onPlaySong"
  | "onPlaySongNext"
  | "onPrepareSong"
  | "onRemoveFromLiked"
  | "onRemoveSongFromPlaylist"
  | "isV1ToV2UpgradePreferenceReady"
  | "selectedCategory"
  | "selectedPlaylist"
  | "text"
  | "isLocalSongExporting"
> & {
  item: LibrarySongListItem;
  onClose: () => void;
  onOpenCollectDialog: (item: LibrarySongListItem) => void;
  onRequestUpgrade: (item: LibrarySongListItem) => void;
  usesPointerAnchor: boolean;
  moveActions?: {
    canMoveUp: boolean;
    canMoveDown: boolean;
    onMoveUp: () => void;
    onMoveDown: () => void;
  };
}) {
  const upgradeActionState = getUpgradeToV2ActionState(
    item,
    isV1ToV2UpgradePreferenceReady,
  );
  const moveGroup = getLocalLibraryMoveTarget(item.librarySong);

  function runAction(event: Event, action: () => void) {
    event.preventDefault();
    action();
    onClose();
  }

  return (
    <DropdownMenu.Content
      className="library-action-menu"
      align={usesPointerAnchor ? "start" : "end"}
      side="bottom"
      sideOffset={usesPointerAnchor ? 4 : 6}
      collisionPadding={8}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {moveActions ? <>
        <DropdownMenu.Item asChild disabled={!moveActions.canMoveUp}
          onSelect={(event) => runAction(event, moveActions.onMoveUp)}>
          <button type="button" disabled={!moveActions.canMoveUp}>{text.sorting.moveUp}</button>
        </DropdownMenu.Item>
        <DropdownMenu.Item asChild disabled={!moveActions.canMoveDown}
          onSelect={(event) => runAction(event, moveActions.onMoveDown)}>
          <button type="button" disabled={!moveActions.canMoveDown}>{text.sorting.moveDown}</button>
        </DropdownMenu.Item>
        <DropdownMenu.Separator className="library-menu-separator" />
      </> : null}
      <DropdownMenu.Item
        asChild
        onSelect={(event) => runAction(event, () => onPlaySong(item))}
      >
        <button
          type="button"
          onFocus={() => onPrepareSong(item.songIndex)}
          onPointerEnter={() => onPrepareSong(item.songIndex)}
        >
          {text.playAction}
        </button>
      </DropdownMenu.Item>
      <DropdownMenu.Item
        asChild
        onSelect={(event) =>
          runAction(event, () => onPlaySongNext(item.songIndex))
        }
      >
        <button
          type="button"
          onFocus={() => onPrepareSong(item.songIndex)}
          onPointerEnter={() => onPrepareSong(item.songIndex)}
        >
          {text.playNextAction}
        </button>
      </DropdownMenu.Item>
      <DropdownMenu.Item
        asChild
        onSelect={(event) => runAction(event, () => onAddToQueue(item.songIndex))}
      >
        <button type="button">{text.addToQueueAction}</button>
      </DropdownMenu.Item>
      <DropdownMenu.Item
        asChild
        onSelect={(event) => runAction(event, () => onOpenCollectDialog(item))}
      >
        <button type="button">{text.addToPlaylist}</button>
      </DropdownMenu.Item>
      {selectedCategory === "liked" ? (
        <DropdownMenu.Item
          asChild
          onSelect={(event) =>
            runAction(event, () => onRemoveFromLiked(item.librarySong.id))
          }
        >
          <button type="button">{text.removeFromLiked}</button>
        </DropdownMenu.Item>
      ) : null}
      {selectedCategory === "playlists" && selectedPlaylist ? (
        <DropdownMenu.Item
          asChild
          onSelect={(event) =>
            runAction(event, () =>
              onRemoveSongFromPlaylist(selectedPlaylist.id, item.librarySong.id),
            )
          }
        >
          <button type="button">{text.removeFromPlaylist}</button>
        </DropdownMenu.Item>
      ) : null}
      {upgradeActionState.visible ? (
        <DropdownMenu.Item
          asChild
          disabled={upgradeActionState.disabled}
          onSelect={(event) =>
            runAction(event, () => onRequestUpgrade(item))
          }
        >
          <button
            disabled={upgradeActionState.disabled}
            type="button"
          >
            {text.upgradeToV2.menuAction}
          </button>
        </DropdownMenu.Item>
      ) : null}
      {item.librarySong.source === "local-import" ? (
        <DropdownMenu.Item
          asChild
          disabled={isLocalSongExporting(item.librarySong.id)}
          onSelect={(event) =>
            runAction(event, () => onExportLocalSong(item.librarySong.id))
          }
        >
          <button
            disabled={isLocalSongExporting(item.librarySong.id)}
            type="button"
          >
            {isLocalSongExporting(item.librarySong.id)
              ? text.exportingLocalScore
              : text.exportLocalScore}
          </button>
        </DropdownMenu.Item>
      ) : null}
      {moveGroup !== null ? (
        <DropdownMenu.Item
          asChild
          onSelect={(event) => runAction(event, () => onMoveLocalSong(
            item.librarySong.id, moveGroup,
          ))}
        >
          <button type="button">
            {moveGroup === "imported" ? text.moveToLocalImports : text.moveToConverted}
          </button>
        </DropdownMenu.Item>
      ) : null}
      {item.librarySong.source === "local-import" ? (
        <DropdownMenu.Item
          asChild
          onSelect={(event) =>
            runAction(event, () => onDeleteLocalSong(item.songIndex))
          }
        >
          <button className="is-danger" type="button">
            {text.deleteLocalSong}
          </button>
        </DropdownMenu.Item>
      ) : null}
    </DropdownMenu.Content>
  );
}
