// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { UiText } from "../../i18n/uiText";
import type { PreviewPlaybackProgress } from "../../lib/playbackScheduler";
import { clampProgressTime, formatProgressTooltipTime } from "./playerFormatting";

type PlayerProgressProps = {
  canSeek: boolean;
  onSeek: (timeMs: number) => void;
  progress: PreviewPlaybackProgress;
  text: UiText["bottomPlayer"];
};

export function PlayerProgress({
  canSeek,
  onSeek,
  progress,
  text,
}: PlayerProgressProps) {
  const progressTrackRef = useRef<HTMLDivElement | null>(null);
  const dragPreviewClearFrameRef = useRef<number | null>(null);
  const [dragTimeMs, setDragTimeMs] = useState<number | null>(null);
  const [isProgressDragging, setIsProgressDragging] = useState(false);
  const [isProgressHovering, setIsProgressHovering] = useState(false);
  const totalProgressMs = Math.max(progress.totalMs, 0);
  const currentProgressMs = clampProgressTime(
    progress.currentMs,
    totalProgressMs,
  );
  const canUseProgressSeek = canSeek && totalProgressMs > 0;
  const displayMs =
    dragTimeMs === null
      ? currentProgressMs
      : clampProgressTime(dragTimeMs, totalProgressMs);
  const displayPercent =
    totalProgressMs > 0 ? Math.min(Math.max((displayMs / totalProgressMs) * 100, 0), 100) : 0;
  const tooltipText = `${formatProgressTooltipTime(
    displayMs,
  )} / ${formatProgressTooltipTime(totalProgressMs)}`;

  function getProgressTimeFromClientX(clientX: number) {
    const rect = progressTrackRef.current?.getBoundingClientRect();

    if (!rect || rect.width <= 0 || totalProgressMs <= 0) {
      return 0;
    }

    const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);

    return ratio * totalProgressMs;
  }

  function handleProgressPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!canUseProgressSeek || event.button !== 0) {
      return;
    }

    const targetMs = getProgressTimeFromClientX(event.clientX);

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsProgressDragging(true);
    setIsProgressHovering(true);
    setDragTimeMs(targetMs);
  }

  function handleProgressPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isProgressDragging || !canUseProgressSeek) {
      return;
    }

    event.preventDefault();
    setDragTimeMs(getProgressTimeFromClientX(event.clientX));
  }

  function commitProgressSeek(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isProgressDragging || !canUseProgressSeek) {
      return;
    }

    const targetMs = clampProgressTime(
      getProgressTimeFromClientX(event.clientX),
      totalProgressMs,
    );

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    event.preventDefault();
    setIsProgressDragging(false);
    setDragTimeMs(targetMs);
    onSeek(targetMs);

    if (dragPreviewClearFrameRef.current !== null) {
      window.cancelAnimationFrame(dragPreviewClearFrameRef.current);
    }

    dragPreviewClearFrameRef.current = window.requestAnimationFrame(() => {
      dragPreviewClearFrameRef.current = null;
      setDragTimeMs(null);
    });
  }

  function cancelProgressSeek(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setIsProgressDragging(false);
    setDragTimeMs(null);
  }

  function handleProgressKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!canUseProgressSeek) {
      return;
    }

    const seekStepMs = 5000;
    let nextTimeMs: number | null = null;

    if (event.key === "ArrowLeft") {
      nextTimeMs = currentProgressMs - seekStepMs;
    } else if (event.key === "ArrowRight") {
      nextTimeMs = currentProgressMs + seekStepMs;
    } else if (event.key === "Home") {
      nextTimeMs = 0;
    } else if (event.key === "End") {
      nextTimeMs = totalProgressMs;
    }

    if (nextTimeMs === null) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onSeek(clampProgressTime(nextTimeMs, totalProgressMs));
  }

  useEffect(() => {
    if (canUseProgressSeek) {
      return;
    }

    setDragTimeMs(null);
    setIsProgressDragging(false);
    setIsProgressHovering(false);
  }, [canUseProgressSeek]);

  useEffect(() => {
    return () => {
      if (dragPreviewClearFrameRef.current !== null) {
        window.cancelAnimationFrame(dragPreviewClearFrameRef.current);
      }
    };
  }, []);

  return (
    <div
      className={`bottom-player-progress${
        canUseProgressSeek && isProgressHovering ? " is-hovering" : ""
      }${canUseProgressSeek && isProgressDragging ? " is-dragging" : ""}${
        !canUseProgressSeek ? " is-disabled" : ""
      }`}
      aria-label={text.progress}
      aria-valuemax={Math.round(totalProgressMs)}
      aria-valuemin={0}
      aria-valuenow={Math.round(displayMs)}
      aria-valuetext={tooltipText}
      role="slider"
      tabIndex={canUseProgressSeek ? 0 : -1}
      onKeyDown={handleProgressKeyDown}
      onPointerCancel={cancelProgressSeek}
      onPointerDown={handleProgressPointerDown}
      onPointerEnter={() => {
        if (canUseProgressSeek) {
          setIsProgressHovering(true);
        }
      }}
      onPointerLeave={() => {
        if (!isProgressDragging) {
          setIsProgressHovering(false);
        }
      }}
      onPointerMove={handleProgressPointerMove}
      onPointerUp={commitProgressSeek}
    >
      <div className="bottom-player-progress-track" ref={progressTrackRef}>
        <span
          className="bottom-player-progress-value"
          style={{ width: `${displayPercent}%` }}
        />
        <span
          className="bottom-player-progress-thumb"
          style={{ left: `${displayPercent}%` }}
        />
      </div>
      <span
        className="bottom-player-progress-tooltip"
        style={{ left: `${displayPercent}%` }}
      >
        {tooltipText}
      </span>
    </div>
  );
}
