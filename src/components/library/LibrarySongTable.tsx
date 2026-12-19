// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  AudioLines,
  GripVertical,
  Hourglass,
  Play,
  StepForward,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLibraryRowReorder } from "../../hooks/useLibraryRowReorder";
import { getLibrarySongName } from "../../lib/libraryCollections";
import { getLibraryPlaybackIndicator } from "../../lib/libraryPlaybackPresentation";
import { calculateCenteredScrollTop } from "../../lib/libraryScroll";
import {
  getAdjustedPreviewDurationFromMetadata,
  getAdjustedPreviewDurationMs,
} from "../../lib/playbackScheduler";
import type { LibrarySongId, LibrarySongListItem } from "../../types/library";
import { MultiSelectCheckbox } from "../MultiSelectToolbar";
import { LibraryActionMenu } from "./LibraryActionMenu";
import {
  HeartIcon,
  LibraryAddToQueueIcon,
  LibraryCollectIcon,
  LibraryMoreIcon,
  LibraryPlayNextIcon,
  LibraryRowPlayIcon,
} from "./LibraryIcons";
import type { LibraryPanelProps } from "./libraryPanelTypes";

function formatDuration(durationMs: number) {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${minutes}:${seconds}`;
}

export function LibrarySongTable({
  playbackSongId,
  playbackState,
  manualState,
  isV1ToV2UpgradePreferenceReady,
  items,
  sorting,
  rowNumberStart,
  locateScoreRequest,
  onAddToQueue,
  onCloseActionMenu,
  onDeleteLocalSong,
  onExportLocalSong,
  onMoveLocalSong,
  onOpenActionMenu,
  onOpenCollectDialog,
  onPlaySong,
  onPlaySongNext,
  onPrepareSong,
  onRemoveFromLiked,
  onRemoveSongFromPlaylist,
  onRequestUpgrade,
  onSelectSong,
  onToggleLiked,
  emptyDescription,
  emptyTitle,
  isBuiltInSongLoading,
  isLocalSongExporting,
  selectedCategory,
  selectedPlaylist,
  selectedSongIndex,
  text,
  openActionMenuSongId,
  multiSelect,
}: Pick<
  LibraryPanelProps,
  | "playbackSongId"
  | "playbackState"
  | "manualState"
  | "items"
  | "sorting"
  | "isV1ToV2UpgradePreferenceReady"
  | "locateScoreRequest"
  | "onAddToQueue"
  | "onDeleteLocalSong"
  | "onExportLocalSong"
  | "onMoveLocalSong"
  | "onPlaySong"
  | "onPlaySongNext"
  | "onPrepareSong"
  | "onRemoveFromLiked"
  | "onRemoveSongFromPlaylist"
  | "multiSelect"
  | "onSelectSong"
  | "onToggleLiked"
  | "selectedCategory"
  | "selectedPlaylist"
  | "selectedSongIndex"
  | "isBuiltInSongLoading"
  | "isLocalSongExporting"
  | "text"
> & {
  emptyDescription: string;
  emptyTitle: string;
  onCloseActionMenu: () => void;
  onOpenActionMenu: (songId: LibrarySongId) => void;
  onOpenCollectDialog: (item: LibrarySongListItem) => void;
  onRequestUpgrade: (item: LibrarySongListItem) => void;
  openActionMenuSongId: LibrarySongId | null;
  rowNumberStart: number;
}) {
  const reordering = useLibraryRowReorder(
    items, sorting, `${selectedCategory}:${selectedPlaylist?.id ?? ""}`, text.sorting.moved, rowNumberStart,
  );
  const dragSelection = useRef<{
    anchorIndex: number;
    lastIndex: number;
    initialSelection: LibrarySongId[];
    dragged: boolean;
  } | null>(null);
  useEffect(() => {
    const resetDrag = () => { dragSelection.current = null; };
    resetDrag();
    window.addEventListener("pointerdown", resetDrag, true);
    window.addEventListener("pointercancel", resetDrag);
    window.addEventListener("blur", resetDrag);
    return () => {
      window.removeEventListener("pointerdown", resetDrag, true);
      window.removeEventListener("pointercancel", resetDrag);
      window.removeEventListener("blur", resetDrag);
    };
  }, [multiSelect.enabled, selectedCategory, selectedPlaylist?.id]);
  const rowRefs = useRef(new Map<LibrarySongId, HTMLDivElement>());
  const [contextMenuPosition, setContextMenuPosition] = useState<{
    songId: LibrarySongId; x: number; y: number;
  } | null>(null);
  const handledLocateRequestIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      !locateScoreRequest ||
      handledLocateRequestIdRef.current === locateScoreRequest.requestId
    ) {
      return;
    }

    let flashTimeout: number | undefined;
    const frame = window.requestAnimationFrame(() => {
      const targetRow = rowRefs.current.get(locateScoreRequest.songId);

      if (!targetRow) {
        return;
      }

      handledLocateRequestIdRef.current = locateScoreRequest.requestId;
      const scrollContainer = targetRow.closest(".app-layout");

      if (scrollContainer instanceof HTMLElement) {
        const containerRect = scrollContainer.getBoundingClientRect();
        const targetRect = targetRow.getBoundingClientRect();
        const scrollTop = calculateCenteredScrollTop({
          containerClientHeight: scrollContainer.clientHeight,
          containerScrollHeight: scrollContainer.scrollHeight,
          currentScrollTop: scrollContainer.scrollTop,
          targetHeight: targetRect.height,
          targetTopRelativeToContainer: targetRect.top - containerRect.top,
        });

        scrollContainer.scrollTo({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
          top: scrollTop,
        });
      }

      targetRow.classList.remove("is-locate-flash");
      void targetRow.offsetWidth;
      targetRow.classList.add("is-locate-flash");
      flashTimeout = window.setTimeout(() => {
        targetRow.classList.remove("is-locate-flash");
      }, 900);
    });

    return () => {
      window.cancelAnimationFrame(frame);
      if (flashTimeout !== undefined) {
        window.clearTimeout(flashTimeout);
      }
    };
  }, [items, locateScoreRequest]);

  if (items.length === 0) {
    return (
      <div className="library-empty">
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  const showSource =
    selectedCategory === "liked" || selectedCategory === "playlists";

  return (
    <section
      ref={reordering.tableRef}
      className={`library-table${showSource ? "" : " is-single-source"}`}
      aria-label={text.aria}
    >
      <div className="library-table-header">
        <span>{text.columns.index}</span>
        <span>{text.columns.title}</span>
        {showSource ? <span>{text.columns.source}</span> : null}
        <span>{text.columns.liked}</span>
        <span>{text.columns.duration}</span>
      </div>
      <div className="library-table-body">
        {items.map((item, displayIndex) => {
          const { librarySong, songIndex } = item;
          const pointerAnchor = openActionMenuSongId === librarySong.id && contextMenuPosition?.songId === librarySong.id
            ? contextMenuPosition : null;
          const songName = getLibrarySongName(librarySong);
          const isSelected = selectedSongIndex === songIndex;
          const isLoading = isBuiltInSongLoading(librarySong.id);
          const playbackIndicator = getLibraryPlaybackIndicator({
            songId: librarySong.id,
            playbackSongId,
            playbackState,
            manualState,
          });
          const PlaybackIcon =
            playbackIndicator === "playing"
              ? AudioLines
              : playbackIndicator === "manual"
                ? StepForward
                : playbackIndicator === "releasing"
                  ? Hourglass
                  : Play;
          const durationMs =
            librarySong.source === "local-import"
              ? getAdjustedPreviewDurationFromMetadata(librarySong.metadata)
              : !librarySong.isBuiltInLoaded &&
                  typeof librarySong.builtInDurationMs === "number"
                ? librarySong.builtInDurationMs
                : getAdjustedPreviewDurationMs(librarySong.song.songNotes);
          const duration = formatDuration(
            durationMs,
          );
          const rowNumber = String(displayIndex + rowNumberStart).padStart(2, "0");

          const playbackIndicatorIcon = playbackIndicator ? (
            <span
              className="library-playback-indicator"
              role="img"
              aria-label={text.playbackIndicators[playbackIndicator]}
              title={text.playbackIndicators[playbackIndicator]}
            >
              <PlaybackIcon aria-hidden="true" focusable="false" />
            </span>
          ) : null;
          const activateRow = () => {
            if (multiSelect.enabled) multiSelect.toggle(librarySong.id);
            else onSelectSong(songIndex);
          };
          return (
            <div
              className={`library-song-row${isSelected ? " is-selected" : ""}${
                multiSelect.enabled ? " is-multi-select" : ""
              }${
                multiSelect.enabled && multiSelect.isSelected(librarySong.id)
                  ? " is-multi-selected"
                  : ""
              }${
                openActionMenuSongId === librarySong.id ? " has-open-menu" : ""
              }${playbackIndicator ? ` is-${playbackIndicator}` : ""}${
                isLoading ? " is-loading" : ""
              }${reordering.draggedId === librarySong.id ? " is-reordering" : ""}${
                reordering.target?.id === librarySong.id ? ` is-drop-${reordering.target.position}` : ""
              }`}
              {...reordering.rowProps(librarySong.id)}
              key={librarySong.id}
              ref={(node) => {
                if (node) {
                  rowRefs.current.set(librarySong.id, node);
                } else {
                  rowRefs.current.delete(librarySong.id);
                }
              }}
              role="button"
              tabIndex={0}
              aria-haspopup="menu"
              aria-expanded={openActionMenuSongId === librarySong.id}
              aria-pressed={multiSelect.enabled ? multiSelect.isSelected(librarySong.id) : undefined}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setContextMenuPosition({ songId: librarySong.id, x: event.clientX, y: event.clientY });
                onOpenActionMenu(librarySong.id);
              }}
              onPointerDown={(event) => {
                if (!multiSelect.enabled || event.pointerType !== "mouse" || event.button !== 0 ||
                    !(event.target instanceof Element) ||
                    event.target.closest("button, input:not(.library-multi-select-checkbox), a, [role='menuitem']")) return;
                dragSelection.current = {
                  anchorIndex: displayIndex,
                  lastIndex: displayIndex,
                  initialSelection: [...multiSelect.selected],
                  dragged: false,
                };
              }}
              onPointerEnter={(event) => {
                const drag = dragSelection.current;
                if (!multiSelect.enabled || !drag || event.pointerType !== "mouse" || event.buttons !== 1 ||
                    drag.lastIndex === displayIndex) return;

                const first = Math.min(drag.anchorIndex, displayIndex);
                const last = Math.max(drag.anchorIndex, displayIndex);
                const rangeIds = items.slice(first, last + 1).map(entry => entry.librarySong.id);
                multiSelect.selectAll([...drag.initialSelection, ...rangeIds]);
                drag.lastIndex = displayIndex;
                drag.dragged = true;
              }}
              onClickCapture={(event) => {
                if (event.detail === 0) return;

                const wasDrag = dragSelection.current?.dragged;
                dragSelection.current = null;
                if (wasDrag) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
              onClick={activateRow}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
                  event.preventDefault();
                  event.stopPropagation();
                  const bounds = event.currentTarget.getBoundingClientRect();
                  setContextMenuPosition({ songId: librarySong.id, x: bounds.left + 16, y: bounds.bottom });
                  onOpenActionMenu(librarySong.id);
                  return;
                }
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  activateRow();
                }
              }}
            >
              <span className="library-song-index">
                {multiSelect.enabled ? (
                  <MultiSelectCheckbox
                    checked={multiSelect.isSelected(librarySong.id)}
                    label={songName}
                    onToggle={activateRow}
                  />
                ) : null}
                <span className="library-song-number">
                  {multiSelect.enabled ? null : playbackIndicatorIcon ?? rowNumber}
                </span>
                <button
                  className="library-row-play"
                  type="button"
                  aria-label={`${text.playThisScoreAction}: ${songName}`}
                  title={text.playThisScoreAction}
                  onFocus={() => onPrepareSong(songIndex)}
                  onPointerEnter={() => onPrepareSong(songIndex)}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                  }}
                  onMouseDown={(event) => {
                    event.stopPropagation();
                  }}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    event.currentTarget.blur();
                    onPlaySong(item);
                  }}
                >
                  <LibraryRowPlayIcon />
                </button>
              </span>
              <span className="library-song-title">
                {multiSelect.enabled ? playbackIndicatorIcon : null}
                {sorting.isEditing ? (
                  <button type="button" className="library-reorder-handle"
                    disabled={!sorting.canReorder}
                    aria-label={text.sorting.handle}
                    title={sorting.canReorder ? text.sorting.handle : text.sorting.searchDisabled}
                    onClick={event => event.stopPropagation()}
                    onKeyDown={event => event.stopPropagation()}
                    {...reordering.handleProps(librarySong.id)}>
                    <GripVertical aria-hidden="true" focusable="false" />
                  </button>
                ) : null}
                <span className="library-song-title-text" title={songName}>
                  {songName}
                </span>
                <span className="library-row-title-actions">
                  <button
                    className="library-title-icon-button library-row-quick-action"
                    type="button"
                    aria-label={text.playNextAction}
                    title={text.playNextAction}
                    onFocus={() => onPrepareSong(songIndex)}
                    onPointerEnter={() => onPrepareSong(songIndex)}
                    onKeyDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      event.currentTarget.blur();
                      onPlaySongNext(songIndex);
                    }}
                  >
                    <LibraryPlayNextIcon />
                  </button>
                  <button
                    className="library-title-icon-button library-row-quick-action"
                    type="button"
                    aria-label={text.addToQueueAction}
                    title={text.addToQueueAction}
                    onKeyDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      event.currentTarget.blur();
                      onAddToQueue(songIndex);
                    }}
                  >
                    <LibraryAddToQueueIcon />
                  </button>
                  <button
                    className="library-title-icon-button library-row-quick-action"
                    type="button"
                    aria-label={text.addToPlaylist}
                    title={text.addToPlaylist}
                    onKeyDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation();
                      event.currentTarget.blur();
                      onOpenCollectDialog(item);
                    }}
                  >
                    <LibraryCollectIcon />
                  </button>
                  <span className="library-action-menu-anchor">
                    <DropdownMenu.Root
                      modal={false}
                      open={openActionMenuSongId === librarySong.id}
                      onOpenChange={(open) => {
                        setContextMenuPosition(null);
                        if (open) {
                          onOpenActionMenu(librarySong.id);
                        } else {
                          onCloseActionMenu();
                        }
                      }}
                    >
                      {pointerAnchor ? (
                        <button
                          className="library-title-icon-button"
                          type="button"
                          aria-label={text.moreActions}
                          title={text.moreActions}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            setContextMenuPosition(null);
                          }}
                        ><LibraryMoreIcon /></button>
                      ) : null}
                      <DropdownMenu.Trigger asChild>
                        <button
                          className={pointerAnchor ? "library-context-menu-trigger" : "library-title-icon-button"}
                          style={pointerAnchor ? { left: pointerAnchor.x, top: pointerAnchor.y } : undefined}
                          tabIndex={pointerAnchor ? -1 : undefined}
                          type="button"
                          aria-label={text.moreActions}
                          title={text.moreActions}
                          onPointerDown={(event) => {
                            event.stopPropagation();
                          }}
                          onMouseDown={(event) => {
                            event.stopPropagation();
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                          }}
                        >
                          {pointerAnchor ? null : <LibraryMoreIcon />}
                        </button>
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <LibraryActionMenu
                          isV1ToV2UpgradePreferenceReady={
                            isV1ToV2UpgradePreferenceReady
                          }
                          item={item}
                          usesPointerAnchor={pointerAnchor !== null}
                          onAddToQueue={onAddToQueue}
                          onClose={onCloseActionMenu}
                          onDeleteLocalSong={onDeleteLocalSong}
                          onExportLocalSong={onExportLocalSong}
                          onMoveLocalSong={onMoveLocalSong}
                          onOpenCollectDialog={onOpenCollectDialog}
                          onPlaySong={onPlaySong}
                          onPlaySongNext={onPlaySongNext}
                          onPrepareSong={onPrepareSong}
                          onRemoveFromLiked={onRemoveFromLiked}
                          onRemoveSongFromPlaylist={onRemoveSongFromPlaylist}
                          onRequestUpgrade={onRequestUpgrade}
                          selectedCategory={selectedCategory}
                          selectedPlaylist={selectedPlaylist}
                          text={text}
                          isLocalSongExporting={isLocalSongExporting}
                          moveActions={sorting.isEditing ? {
                            canMoveUp: sorting.canReorder && displayIndex > 0,
                            canMoveDown: sorting.canReorder && displayIndex < items.length - 1,
                            onMoveUp: () => reordering.move(librarySong.id, -1),
                            onMoveDown: () => reordering.move(librarySong.id, 1),
                          } : undefined}
                        />
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  </span>
                </span>
                {isLoading ? (
                  <span className="library-loading-badge">
                    {text.loadingScore}
                  </span>
                ) : null}
              </span>
              {showSource ? (
                <span className="library-song-source">
                  {librarySong.source === "built-in"
                    ? text.builtInSource
                    : text.localImport}
                </span>
              ) : null}
              <span className="library-song-liked">
                <button
                  className={`library-heart-button${
                    item.isLiked ? " is-liked" : ""
                  }`}
                  type="button"
                  aria-label={`${
                    item.isLiked ? text.unlikeAction : text.likeAction
                  }: ${songName}`}
                  title={item.isLiked ? text.unlikeAction : text.likeAction}
                  onClick={(event) => {
                    event.stopPropagation();
                    event.currentTarget.blur();
                    onToggleLiked(songIndex);
                  }}
                >
                  <HeartIcon isLiked={item.isLiked} />
                </button>
              </span>
              <span className="library-song-duration">{duration}</span>
            </div>
          );
        })}
      </div>
      <span className="sr-only" role="status" aria-live="polite">{reordering.announcement}</span>
    </section>
  );
}
