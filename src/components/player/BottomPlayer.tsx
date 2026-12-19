// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import type { UiText } from "../../i18n/uiText";
import type { CustomInstrument } from "../../lib/customInstruments";
import {
  getLibrarySongBpm,
  getLibrarySongFormatVersion,
  getLibrarySongName,
  getLibrarySongNoteCount,
} from "../../lib/libraryCollections";
import type { ManualPlaybackUiState } from "../../lib/manualPlaybackState";
import type { ManualStepHoldSource } from "../../lib/manualStepHoldController";
import type { PreviewPlaybackProgress } from "../../lib/playbackScheduler";
import type { PreviewInstrument } from "../../lib/previewInstrumentSamples";
import type { PlaybackState } from "../../types/playback";
import type { PlaybackQueueItem } from "../../types/playbackQueue";
import type { LibrarySong } from "../../types/library";
import type {
  NoteIntervalDelayMs,
  PlaybackMode,
  PlaybackSpeed,
} from "../../types/playbackOptions";
import { QueueIcon } from "../PlayerIcons";
import { QueuePanel } from "../QueuePanel";
import { PlayerOptions } from "./PlayerOptions";
import { PlayerProgress } from "./PlayerProgress";
import { PlayerTransport } from "./PlayerTransport";
import {
  renderPlayerInstrumentMenu,
  type PlayerCustomInstrumentMenu,
} from "./PlayerInstrumentMenu";
import { renderPlayerVolume } from "./PlayerVolume";
import { formatPlaybackTime } from "./playerFormatting";
import { usePlayerVolumeDrag } from "./usePlayerVolumeDrag";

type BottomPlayerProps = {
  canManualStep: boolean;
  canPlay: boolean;
  canSeek: boolean;
  canStop: boolean;
  canOpenVisualization: boolean;
  currentSong: LibrarySong | null;
  isCurrentSongLoading: boolean;
  isPreviewAudioEnabled: boolean;
  isShuffleEnabled: boolean;
  isRealInputOutput: boolean;
  isVisualizationOpen: boolean;
  manualState: ManualPlaybackUiState;
  noteIntervalDelayMs: NoteIntervalDelayMs;
  onNoteIntervalDelayChange: (noteIntervalDelayMs: NoteIntervalDelayMs) => void;
  onNext: () => void;
  onVisualizationClose: () => void;
  onVisualizationOpen: () => void;
  onPlayQueueItem: (queueItem: PlaybackQueueItem) => void;
  onPause: () => void;
  onPreviewAudioToggle: () => void;
  onPreviewVolumeChange: (volume: number) => void;
  previewVolume: number;
  onPreviewInstrumentChange: (instrument: PreviewInstrument | CustomInstrument) => void;
  customInstrumentMenu?: PlayerCustomInstrumentMenu;
  onManualStepHoldBegin: (source: ManualStepHoldSource) => void;
  onManualStepHoldEnd: (source: ManualStepHoldSource) => void;
  onManualStep: () => void;
  onPlay: () => void;
  onPlaybackSpeedChange: (playbackSpeed: PlaybackSpeed) => void;
  onQueueClear: () => void;
  onQueueClose: () => void;
  onQueueItemRemove: (queueItemId: string) => void;
  onQueueToggle: () => void;
  onRepeatModeCycle: () => void;
  onResume: () => void;
  onSeek: (timeMs: number) => void;
  onShuffleToggle: () => void;
  onStop: () => void;
  outputModeLabel: string;
  playbackMode: PlaybackMode;
  playbackState: PlaybackState;
  playbackSpeed: PlaybackSpeed;
  progress: PreviewPlaybackProgress;
  previewInstrument: string;
  queueItems: PlaybackQueueItem[];
  queueOpen: boolean;
  songs: LibrarySong[];
  text: UiText["bottomPlayer"];
};

export function BottomPlayer({
  canManualStep,
  canPlay,
  canSeek,
  canStop,
  canOpenVisualization,
  currentSong,
  isCurrentSongLoading,
  isPreviewAudioEnabled,
  isShuffleEnabled,
  isRealInputOutput,
  isVisualizationOpen,
  manualState,
  noteIntervalDelayMs,
  onNoteIntervalDelayChange,
  onNext,
  onVisualizationClose,
  onVisualizationOpen,
  onPlayQueueItem,
  onPause,
  onPreviewAudioToggle,
  onPreviewVolumeChange,
  previewVolume,
  onPreviewInstrumentChange,
  customInstrumentMenu,
  onManualStepHoldBegin,
  onManualStepHoldEnd,
  onManualStep,
  onPlay,
  onPlaybackSpeedChange,
  onQueueClear,
  onQueueClose,
  onQueueItemRemove,
  onQueueToggle,
  onRepeatModeCycle,
  onResume,
  onSeek,
  onShuffleToggle,
  onStop,
  outputModeLabel,
  playbackMode,
  playbackState,
  playbackSpeed,
  progress,
  previewInstrument,
  queueItems,
  queueOpen,
  songs,
  text,
}: BottomPlayerProps) {
  const queueButtonRef = useRef<HTMLButtonElement | null>(null);
  const queuePanelRef = useRef<HTMLDivElement | null>(null);
  const { handleVolumePointerDown, isVolumeDragging } = usePlayerVolumeDrag({
    isRealInputOutput,
    onPreviewVolumeChange,
  });
  const isV2Song =
    currentSong !== null && getLibrarySongFormatVersion(currentSong) === 2;
  const songTitle = currentSong ? getLibrarySongName(currentSong) : text.noScore;
  const stateText = isCurrentSongLoading
    ? text.loadingScore
    : manualState === "idle"
      ? text.states[playbackState]
      : text.manualStates[manualState];
  const isVisualizationTrigger = canOpenVisualization || isVisualizationOpen;

  function toggleVisualization() {
    if (isVisualizationOpen) {
      onVisualizationClose();
    } else if (canOpenVisualization) {
      onVisualizationOpen();
    }
  }

  function handleVisualizationTriggerKeyDown(
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) {
    if (
      !isVisualizationTrigger ||
      (event.key !== "Enter" && event.key !== " ")
    ) {
      return;
    }

    event.preventDefault();
    if (!event.repeat) toggleVisualization();
  }

  function handlePlayerBodyClick(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target;

    if (
      !(target instanceof Element) ||
      !event.currentTarget.contains(target) ||
      target.closest(
        '[data-player-control-zone], button, input, [role="slider"]',
      ) !== null
    ) {
      return;
    }

    toggleVisualization();
  }

  useEffect(() => {
    if (!queueOpen) {
      return;
    }

    function handleDocumentMouseDown(event: MouseEvent) {
      const target = event.target;

      if (!(target instanceof Node)) {
        return;
      }

      if (
        queuePanelRef.current?.contains(target) ||
        queueButtonRef.current?.contains(target)
      ) {
        return;
      }

      onQueueClose();
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onQueueClose();
      }
    }

    document.addEventListener("mousedown", handleDocumentMouseDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [onQueueClose, queueOpen]);

  return (
    <footer className="bottom-player" aria-label={text.aria}>
      {queueOpen ? (
        <div ref={queuePanelRef}>
          <QueuePanel
            onClearQueue={onQueueClear}
            onPlayQueueItem={onPlayQueueItem}
            onRemoveQueueItem={onQueueItemRemove}
            queueItems={queueItems}
            songs={songs}
            text={text}
          />
        </div>
      ) : null}

      <PlayerProgress
        canSeek={canSeek}
        onSeek={onSeek}
        progress={progress}
        text={text}
      />

      <div className="bottom-player-body" onClick={handlePlayerBodyClick}>
        <div
          className={`bottom-player-score${
            isVisualizationTrigger ? " is-visualization-trigger" : ""
          }`}
          aria-disabled={!isVisualizationTrigger}
          aria-expanded={isVisualizationOpen}
          aria-label={isVisualizationOpen ? text.collapseVisualization : text.expandVisualization}
          role="button"
          tabIndex={isVisualizationTrigger ? 0 : -1}
          onKeyDown={handleVisualizationTriggerKeyDown}
        >
          <div className="bottom-player-info">
            <span className="visually-hidden">{text.currentScore}</span>
            <div className="bottom-player-title-row">
              <strong className="bottom-player-title" title={songTitle}>
                {songTitle}
              </strong>
              {isV2Song ? (
                <span className="bottom-player-v2-badge" title={text.v2Score}>
                  V2
                </span>
              ) : null}
            </div>
            <div className="bottom-player-meta-line">
              <span className="bottom-player-meta-item bottom-player-time">
                {formatPlaybackTime(progress.currentMs)} /{" "}
                {formatPlaybackTime(progress.totalMs)}
              </span>
              {currentSong ? (
                <>
                  <span className="bottom-player-meta-item">
                    {text.bpm} {getLibrarySongBpm(currentSong)}
                  </span>
                  <span className="bottom-player-meta-item">
                    {text.notes} {getLibrarySongNoteCount(currentSong)}
                  </span>
                </>
              ) : null}
              <span
                className={`bottom-player-meta-item bottom-player-state${
                  isCurrentSongLoading ? " is-loading" : ""
                }${manualState === "error" ? " is-error" : ""}`}
                title={`${text.state}: ${stateText}`}
              >
                <span className="visually-hidden">{text.state}: </span>
                {stateText}
              </span>
            </div>
          </div>
        </div>

        <PlayerTransport
          canManualStep={canManualStep}
          canPlay={canPlay}
          canStop={canStop}
          isCurrentSongLoading={isCurrentSongLoading}
          isRealInputOutput={isRealInputOutput}
          isShuffleEnabled={isShuffleEnabled}
          manualState={manualState}
          onManualStep={onManualStep}
          onManualStepHoldBegin={onManualStepHoldBegin}
          onManualStepHoldEnd={onManualStepHoldEnd}
          onNext={onNext}
          onPause={onPause}
          onPlay={onPlay}
          onRepeatModeCycle={onRepeatModeCycle}
          onResume={onResume}
          onShuffleToggle={onShuffleToggle}
          onStop={onStop}
          playbackMode={playbackMode}
          playbackState={playbackState}
          text={text}
        />

        <div className="bottom-player-actions" data-player-control-zone>
          <div
            className={`bottom-player-output${
              isRealInputOutput ? " is-real-input" : ""
            }`}
          >
            <span className="bottom-player-output-mode">
              <span className="bottom-player-output-label">{text.output}</span>
              {outputModeLabel}
            </span>
            {isRealInputOutput ? (
              <span
                className="bottom-player-real-input-warning"
                title={text.realInputWarning}
              >
                <span
                  className="bottom-player-warning-dot"
                  aria-hidden="true"
                />
                {text.realInputWarning}
              </span>
            ) : null}
          </div>

          <div className="bottom-player-actions-row">
            <PlayerOptions
              noteIntervalDelayMs={noteIntervalDelayMs}
              onNoteIntervalDelayChange={onNoteIntervalDelayChange}
              onPlaybackSpeedChange={onPlaybackSpeedChange}
              playbackSpeed={playbackSpeed}
              text={text}
            />

            {!isRealInputOutput && (
              <>
                {renderPlayerVolume({
                  isPreviewAudioEnabled,
                  isVolumeDragging,
                  onPreviewAudioToggle,
                  onPreviewVolumeChange,
                  onVolumePointerDown: handleVolumePointerDown,
                  previewVolume,
                  text,
                })}
                {renderPlayerInstrumentMenu({
                  customInstrumentMenu,
                  onPreviewInstrumentChange,
                  previewInstrument,
                  text,
                })}
              </>
            )}

            <button
              className={`player-icon-button player-icon-button-secondary bottom-player-queue-button${
                queueOpen ? " is-active" : ""
              }`}
              type="button"
              aria-label={text.queue}
              aria-pressed={queueOpen}
              ref={queueButtonRef}
              onClick={onQueueToggle}
            >
              <QueueIcon />
              {queueItems.length > 0 ? (
                <span className="bottom-player-queue-count">
                  {queueItems.length}
                </span>
              ) : null}
              <span className="visually-hidden">{text.queue}</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
