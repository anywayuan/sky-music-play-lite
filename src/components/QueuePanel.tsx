import { useEffect, useRef } from "react";
import type { UiText } from "../i18n/uiText";
import {
  getLibrarySongBpm,
  getLibrarySongName,
  getLibrarySongNoteCount,
} from "../lib/libraryCollections";
import { cn } from "../lib/cn";
import { getQueueWheelRoutingDecision } from "../lib/queueWheel";
import type { LibrarySong } from "../types/library";
import type { PlaybackQueueItem } from "../types/playbackQueue";

type QueuePanelProps = {
  onClearQueue: () => void;
  onPlayQueueItem: (queueItem: PlaybackQueueItem) => void;
  onRemoveQueueItem: (queueItemId: string) => void;
  queueItems: PlaybackQueueItem[];
  songs: LibrarySong[];
  text: UiText["bottomPlayer"];
};

export function QueuePanel({
  onClearQueue,
  onPlayQueueItem,
  onRemoveQueueItem,
  queueItems,
  songs,
  text,
}: QueuePanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (panel === null) {
      return;
    }
    const panelElement: HTMLElement = panel;

    function handleWheel(event: WheelEvent) {
      const decision = getQueueWheelRoutingDecision(
        event,
        Math.max(
          1,
          listRef.current?.clientHeight ?? panelElement.clientHeight,
        ),
      );
      if (!decision.blockBackground) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      if (listRef.current !== null) {
        listRef.current.scrollTop += decision.scrollTopDelta;
      }
    }

    panelElement.addEventListener("wheel", handleWheel, { passive: false });
    return () => panelElement.removeEventListener("wheel", handleWheel);
  }, []);

  return (
    <section
      ref={panelRef}
      className="queue-panel absolute right-[18px] bottom-[calc(100%_+_8px)] z-[4] w-[min(360px,calc(100vw_-_36px))] max-h-[min(420px,60vh)] grid grid-rows-[auto_minmax(0,1fr)] gap-[10px] overflow-hidden overscroll-y-contain p-[14px] border border-solid border-[color:var(--app-separator)] rounded-[var(--app-radius-lg)] bg-[color:var(--app-surface)] shadow-[var(--app-shadow-floating)]"
      aria-label={text.queuePanelTitle}
    >
      <div className="flex items-start justify-between gap-[12px]">
        <div>
          <p className="queue-panel-eyebrow m-0 mb-[3px] text-[color:var(--app-label-tertiary)] text-[12px] font-bold uppercase">
            {text.queue}
          </p>
          <h3 className="m-0 text-[color:var(--app-label)] text-[15px] leading-[1.2]">
            {text.queuePanelTitle}
          </h3>
        </div>
        <button
          className="queue-panel-clear shrink-0 border border-solid border-[color:var(--app-control-border)] rounded-[var(--app-radius-sm)] px-[9px] py-[6px] text-[13px] text-[color:var(--app-label)] bg-[color:var(--app-surface)] cursor-pointer disabled:cursor-not-allowed disabled:text-[color:var(--app-label-tertiary)] enabled:hover:bg-[rgba(var(--app-primary-rgb),0.08)]"
          type="button"
          disabled={queueItems.length === 0}
          onClick={onClearQueue}
        >
          {text.queueClear}
        </button>
      </div>

      {queueItems.length === 0 ? (
        <p className="queue-panel-empty m-0 text-[color:var(--app-label-secondary)] text-[13px]">
          {text.queueEmpty}
        </p>
      ) : (
        <ol
          ref={listRef}
          className="queue-panel-list min-h-0 grid content-start gap-[6px] overflow-x-hidden overflow-y-auto overscroll-y-contain m-0 p-0 list-none"
        >
          {queueItems.map((queueItem, index) => {
            const song = songs[queueItem.songIndex];
            const currentBadgeId = `queue-current-${queueItem.id}`;

            return (
              <li
                className="queue-panel-item grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[8px] p-[8px] border border-solid border-[color:var(--app-separator)] rounded-[var(--app-radius-sm)] bg-[color:var(--app-surface-muted)]"
                key={queueItem.id}
              >
                <span className="queue-panel-index text-[color:var(--app-label-tertiary)] text-[13px] tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <button
                  className="queue-panel-song group min-w-0 grid gap-[2px] p-0 border-0 text-inherit bg-transparent text-left cursor-pointer disabled:cursor-not-allowed"
                  type="button"
                  aria-describedby={index === 0 ? currentBadgeId : undefined}
                  disabled={!song}
                  onClick={() => onPlayQueueItem(queueItem)}
                >
                  <strong
                    className={cn(
                      "queue-panel-song-title min-w-0 flex items-center gap-[6px] overflow-hidden text-[color:var(--app-label)] text-[14px]",
                      song &&
                        "group-hover:text-[color:var(--app-primary-hover)]",
                    )}
                  >
                    <span className="queue-panel-song-name flex-auto min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
                      {song ? getLibrarySongName(song) : text.queueMissingSong}
                    </span>
                  </strong>
                  <span className="queue-panel-song-meta min-w-0 overflow-hidden text-[color:var(--app-label-secondary)] text-[13px] text-ellipsis whitespace-nowrap">
                    {song
                      ? `${text.bpm}: ${getLibrarySongBpm(song)} / ${text.notes}: ${getLibrarySongNoteCount(song)}`
                      : text.queueMissingSongDescription}
                  </span>
                </button>
                <div className="queue-panel-item-actions flex shrink-0 items-center gap-[8px]">
                  {index === 0 ? (
                    <span
                      className="queue-current-badge flex-none px-[6px] py-[1px] border border-solid border-[rgba(var(--app-primary-rgb),0.35)] rounded-full text-[color:var(--app-primary-hover)] bg-[rgba(var(--app-primary-rgb),0.08)] text-[12px] font-bold overflow-visible text-clip whitespace-nowrap"
                      id={currentBadgeId}
                    >
                      {text.queueCurrent}
                    </span>
                  ) : null}
                  <button
                    className="queue-panel-remove border border-solid border-[color:var(--app-control-border)] rounded-[var(--app-radius-sm)] px-[8px] py-[5px] text-[13px] text-[color:var(--app-label)] bg-[color:var(--app-surface)] cursor-pointer hover:bg-[rgba(var(--app-primary-rgb),0.08)]"
                    type="button"
                    aria-label={`${text.queueRemove}: ${
                      song ? getLibrarySongName(song) : text.queueMissingSong
                    }`}
                    onClick={() => onRemoveQueueItem(queueItem.id)}
                  >
                    {text.queueRemove}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
