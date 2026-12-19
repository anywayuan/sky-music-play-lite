import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { UiText } from "../../i18n/uiText";
import {
  bufferBackgroundPlaybackEvent,
  getBackgroundPlaybackEventRoute,
  takePendingBackgroundPlaybackEvents,
} from "../../lib/backgroundPlaybackEvents";
import { isTargetWindowInvalidError } from "./helpers";
import type {
  PreviewPlaybackController,
  PreviewPlaybackProgress,
} from "../../lib/playbackScheduler";
import type { BackgroundPlaybackEventPayload } from "../../lib/tauriApi";
import type { CandidateWindow } from "../../types/experimentalInput";
import type { LibrarySongId } from "../../types/library";
import type { PlaybackState } from "../../types/playback";
import type { Song } from "../../types/score";
import type {
  BackgroundPlaybackContext,
  SelectedWindowSnapshot,
} from "./types";

export type BackgroundPlaybackEventRefs = {
  activeBackgroundSessionIdRef: MutableRefObject<number | null>;
  backgroundPlaybackContextRef: MutableRefObject<BackgroundPlaybackContext | null>;
  experimentalPlaybackControllerRef: MutableRefObject<PreviewPlaybackController | null>;
  isBackgroundHandoffPendingRef: MutableRefObject<boolean>;
  pendingBackgroundEventsRef: MutableRefObject<
    Map<number, BackgroundPlaybackEventPayload[]>
  >;
};

export type BackgroundPlaybackEventSetters = {
  setExperimentalPlaybackProgress: Dispatch<SetStateAction<PreviewPlaybackProgress>>;
  setExperimentalPlaybackState: Dispatch<SetStateAction<PlaybackState>>;
  setLastError: Dispatch<SetStateAction<string | null>>;
};

export type BackgroundPlaybackEventControllerDeps = {
  appendLog: (message: string) => void;
  showNotice?: (message: string) => void;
  text: UiText;
  experimentalPlaybackState: PlaybackState;
  selectedWindow: CandidateWindow | null;
  selectedWindowSnapshot: SelectedWindowSnapshot;
  selectedSongIndex: number | null;
  handleInvalidTargetSelection: (hadTargetPlayback: boolean) => boolean;
  handleExperimentalPlaybackFinished: (
    songId: LibrarySongId | null,
    song: Song,
  ) => void;
  startExperimentalPlaybackWithPreflight: (
    songIndex: number,
    options?: { initialGroupIndex?: number; initialSeekMs?: number },
  ) => Promise<boolean>;
  refs: BackgroundPlaybackEventRefs;
  setters: BackgroundPlaybackEventSetters;
};

export function createBackgroundPlaybackEventController({
  appendLog,
  showNotice,
  text,
  experimentalPlaybackState,
  selectedWindow,
  selectedWindowSnapshot,
  selectedSongIndex,
  handleInvalidTargetSelection,
  handleExperimentalPlaybackFinished,
  startExperimentalPlaybackWithPreflight,
  refs,
  setters,
}: BackgroundPlaybackEventControllerDeps) {
  const {
    activeBackgroundSessionIdRef,
    backgroundPlaybackContextRef,
    experimentalPlaybackControllerRef,
    isBackgroundHandoffPendingRef,
    pendingBackgroundEventsRef,
  } = refs;
  const {
    setExperimentalPlaybackProgress,
    setExperimentalPlaybackState,
    setLastError,
  } = setters;

  function handlePauseExperimentalPlayback() {
    if (experimentalPlaybackState !== "playing") {
      return;
    }

    experimentalPlaybackControllerRef.current?.pause();
    setExperimentalPlaybackState("paused");
    appendLog(text.logs.experimentalPlaybackPaused);
  }

  function handleResumeExperimentalPlayback() {
    if (experimentalPlaybackState !== "paused") {
      return;
    }

    experimentalPlaybackControllerRef.current?.resume();
    setExperimentalPlaybackState("playing");
    appendLog(text.logs.experimentalPlaybackResumed);
  }

  function handleSeekExperimentalPlayback(timeMs: number) {
    if (
      experimentalPlaybackState !== "playing" &&
      experimentalPlaybackState !== "paused" &&
      experimentalPlaybackState !== "finished"
    ) {
      return;
    }

    if (experimentalPlaybackState === "finished") {
      if (selectedSongIndex !== null) {
        void startExperimentalPlaybackWithPreflight(selectedSongIndex, {
          initialSeekMs: timeMs,
        });
      }
      return;
    }

    experimentalPlaybackControllerRef.current?.seekTo(timeMs);
  }

  function handleBackgroundPlaybackEvent(
    payload: BackgroundPlaybackEventPayload,
  ) {
    const route = getBackgroundPlaybackEventRoute({
      currentSessionId: activeBackgroundSessionIdRef.current ?? -1,
      eventSessionId: payload.sessionId,
      isStartPending: isBackgroundHandoffPendingRef.current,
    });

    if (route === "buffer") {
      pendingBackgroundEventsRef.current = bufferBackgroundPlaybackEvent(
        pendingBackgroundEventsRef.current,
        payload,
      );
      return;
    }

    if (route === "ignore") {
      return;
    }

    applyBackgroundPlaybackEvent(payload);
  }

  function flushPendingBackgroundPlaybackEvents(sessionId: number) {
    const pendingEvents = takePendingBackgroundPlaybackEvents(
      pendingBackgroundEventsRef.current,
      sessionId,
    );
    pendingBackgroundEventsRef.current.clear();

    for (const event of pendingEvents) {
      if (event.sessionId !== activeBackgroundSessionIdRef.current) {
        continue;
      }

      applyBackgroundPlaybackEvent(event);
    }
  }

  function replayActiveSessionEventsAfterFailedHandoff() {
    const activeSessionId = activeBackgroundSessionIdRef.current;

    if (activeSessionId === null) {
      pendingBackgroundEventsRef.current.clear();
      return;
    }

    flushPendingBackgroundPlaybackEvents(activeSessionId);
  }

  function applyBackgroundPlaybackEvent(payload: BackgroundPlaybackEventPayload) {
    if (payload.type === "progress" && payload.progress) {
      setExperimentalPlaybackProgress(payload.progress);
      return;
    }

    if (payload.type === "state" && payload.state) {
      if (payload.state === "playing" || payload.state === "paused") {
        setExperimentalPlaybackState(payload.state);
      }
      return;
    }

    if (payload.type === "finished") {
      // Let the accepted start commit its queue update before handling completion.
      window.setTimeout(() => {
        const context = backgroundPlaybackContextRef.current;
        if (context?.sessionId !== payload.sessionId) return;
        if (isBackgroundHandoffPendingRef.current) {
          handleBackgroundPlaybackEvent(payload);
          return;
        }
        handleExperimentalPlaybackFinished(context.songId, context.song);
      }, 0);
      return;
    }

    if (payload.type === "error") {
      const errorMessage = payload.error ?? text.logs.experimentalPlaybackCommandFailed;
      const isInvalidTargetWindow = isTargetWindowInvalidError(errorMessage);
      const logTemplate =
        isInvalidTargetWindow
          ? text.logs.experimentalSavedTargetWindowUnavailable
          : selectedWindow === null && selectedWindowSnapshot !== undefined
            ? text.logs.experimentalRestoredTargetWindowSendFailed
            : text.logs.experimentalPlaybackCommandFailed;

      const hadTargetPlayback =
        activeBackgroundSessionIdRef.current !== null ||
        isBackgroundHandoffPendingRef.current;
      console.warn("[real-playback] background playback worker failed", {
        error: payload.error,
        sessionId: payload.sessionId,
      });
      backgroundPlaybackContextRef.current = null;
      activeBackgroundSessionIdRef.current = null;
      experimentalPlaybackControllerRef.current = null;
      setExperimentalPlaybackState("idle");
      setLastError(logTemplate);
      appendLog(logTemplate);
      if (isInvalidTargetWindow) {
        showNotice?.(text.logs.experimentalSavedTargetWindowUnavailableShort);
        handleInvalidTargetSelection(hadTargetPlayback);
      }
    }
  }
  return {
    flushPendingBackgroundPlaybackEvents,
    handleBackgroundPlaybackEvent,
    handlePauseExperimentalPlayback,
    handleResumeExperimentalPlayback,
    handleSeekExperimentalPlayback,
    replayActiveSessionEventsAfterFailedHandoff,
  };
}
