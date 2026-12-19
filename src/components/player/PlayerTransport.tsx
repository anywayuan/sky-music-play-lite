// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { UiText } from "../../i18n/uiText";
import type { ManualPlaybackUiState } from "../../lib/manualPlaybackState";
import type { ManualStepHoldSource } from "../../lib/manualStepHoldController";
import { createManualStepPointerGesture } from "../../lib/manualStepPointerGesture";
import type { PlaybackState } from "../../types/playback";
import type { PlaybackMode } from "../../types/playbackOptions";
import {
  ManualStepIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShuffleIcon,
  StopIcon,
} from "../PlayerIcons";

type PlayerTransportProps = {
  canManualStep: boolean;
  canPlay: boolean;
  canStop: boolean;
  isCurrentSongLoading: boolean;
  isRealInputOutput: boolean;
  isShuffleEnabled: boolean;
  manualState: ManualPlaybackUiState;
  onManualStep: () => void;
  onManualStepHoldBegin: (source: ManualStepHoldSource) => void;
  onManualStepHoldEnd: (source: ManualStepHoldSource) => void;
  onNext: () => void;
  onPause: () => void;
  onPlay: () => void;
  onRepeatModeCycle: () => void;
  onResume: () => void;
  onShuffleToggle: () => void;
  onStop: () => void;
  playbackMode: PlaybackMode;
  playbackState: PlaybackState;
  text: UiText["bottomPlayer"];
};

export function PlayerTransport({
  canManualStep,
  canPlay,
  canStop,
  isCurrentSongLoading,
  isRealInputOutput,
  isShuffleEnabled,
  manualState,
  onManualStep,
  onManualStepHoldBegin,
  onManualStepHoldEnd,
  onNext,
  onPause,
  onPlay,
  onRepeatModeCycle,
  onResume,
  onShuffleToggle,
  onStop,
  playbackMode,
  playbackState,
  text,
}: PlayerTransportProps) {
  const [isManualStepPointerHeld, setIsManualStepPointerHeld] = useState(false);
  const onManualStepRef = useRef(onManualStep);
  const onManualStepHoldBeginRef = useRef(onManualStepHoldBegin);
  const onManualStepHoldEndRef = useRef(onManualStepHoldEnd);
  onManualStepRef.current = onManualStep;
  onManualStepHoldBeginRef.current = onManualStepHoldBegin;
  onManualStepHoldEndRef.current = onManualStepHoldEnd;
  const manualStepPointerGestureRef = useRef<
    ReturnType<typeof createManualStepPointerGesture> | null
  >(null);
  if (manualStepPointerGestureRef.current === null) {
    manualStepPointerGestureRef.current = createManualStepPointerGesture({
      onBegin: (pointerId) =>
        onManualStepHoldBeginRef.current(`pointer:${pointerId}`),
      onEnd: (pointerId) =>
        onManualStepHoldEndRef.current(`pointer:${pointerId}`),
      onHeldChange: setIsManualStepPointerHeld,
      onKeyboardStep: () => onManualStepRef.current(),
    });
  }
  const canPause = playbackState === "playing";
  const isManualStepDisabled =
    (isCurrentSongLoading || !canManualStep) && !isManualStepPointerHeld;
  const canResume = playbackState === "paused";
  const primaryAction =
    playbackState === "playing"
      ? {
          disabled: !canPause,
          icon: <PauseIcon />,
          label: text.pause,
          onClick: onPause,
        }
      : {
          disabled:
            playbackState === "paused"
              ? !canResume
              : !canPlay,
          icon: <PlayIcon />,
          label: playbackState === "paused" ? text.resume : text.play,
          onClick: playbackState === "paused" ? onResume : onPlay,
        };
  const isRepeatActive = playbackMode !== "sequence";
  const RepeatModeIcon =
    playbackMode === "repeat-one" ? RepeatOneIcon : RepeatIcon;

  useEffect(() => {
    if (
      manualState === "tail" ||
      manualState === "finished" ||
      manualState === "error"
    ) {
      manualStepPointerGestureRef.current?.terminate();
    }
  }, [manualState]);

  useEffect(() => {
    if (!isRealInputOutput) {
      manualStepPointerGestureRef.current?.terminate();
    }
  }, [isRealInputOutput]);

  useEffect(
    () => () => manualStepPointerGestureRef.current?.dispose(),
    [],
  );

  function handleManualStepPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    if (isManualStepDisabled || event.button !== 0) return;
    if (!manualStepPointerGestureRef.current?.begin(event.pointerId)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleManualStepPointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!manualStepPointerGestureRef.current?.end(event.pointerId)) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleManualStepPointerCancel(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    manualStepPointerGestureRef.current?.cancel(event.pointerId);
  }

  function handleManualStepLostPointerCapture() {
    manualStepPointerGestureRef.current?.terminate();
  }

  function handleManualStepClick(event: ReactMouseEvent<HTMLButtonElement>) {
    if (!manualStepPointerGestureRef.current?.consumeClick(event.detail !== 0)) {
      event.preventDefault();
    }
  }

  return (
    <div
      className="bottom-player-center"
      aria-label={text.controlsAria}
      data-player-control-zone
    >
      <div className="bottom-player-transport">
        <button
          className={`player-icon-button player-icon-button-secondary player-icon-button-toggle${
            isShuffleEnabled ? " is-active" : ""
          }`}
          type="button"
          aria-label={
            isShuffleEnabled ? text.shuffleEnabled : text.shuffleDisabled
          }
          aria-pressed={isShuffleEnabled}
          onClick={onShuffleToggle}
        >
          <ShuffleIcon />
          <span className="visually-hidden">{text.shuffle}</span>
        </button>
        <button
          className="player-icon-button player-icon-button-secondary player-icon-button-stop"
          type="button"
          aria-label={text.stop}
          disabled={!canStop}
          onClick={onStop}
        >
          <StopIcon />
        </button>
        <button
          className="player-icon-button player-icon-button-primary"
          type="button"
          aria-label={primaryAction.label}
          disabled={primaryAction.disabled}
          onClick={primaryAction.onClick}
        >
          {primaryAction.icon}
        </button>
        {isRealInputOutput ? (
          <button
            className="player-icon-button player-icon-button-secondary player-icon-button-manual-step"
            type="button"
            aria-label={text.manualStep}
            disabled={isManualStepDisabled}
            title={text.manualStepTooltip}
            onClick={handleManualStepClick}
            onLostPointerCapture={handleManualStepLostPointerCapture}
            onPointerCancel={handleManualStepPointerCancel}
            onPointerDown={handleManualStepPointerDown}
            onPointerUp={handleManualStepPointerEnd}
          >
            <ManualStepIcon />
            <span className="visually-hidden">{text.manualStep}</span>
          </button>
        ) : null}
        <button
          className="player-icon-button player-icon-button-secondary"
          type="button"
          aria-label={text.next}
          onClick={onNext}
        >
          <NextIcon />
        </button>
        <button
          className={`player-icon-button player-icon-button-secondary player-icon-button-toggle${
            isRepeatActive ? " is-active" : ""
          }`}
          type="button"
          aria-label={text.repeatAria[playbackMode]}
          aria-pressed={isRepeatActive}
          onClick={onRepeatModeCycle}
        >
          <RepeatModeIcon />
          <span className="visually-hidden">{text.repeat}</span>
        </button>
      </div>
    </div>
  );
}
