import { useEffect, useMemo, useRef, useState } from "react";
import {
  defaultExperimentalInputEnabled,
  defaultExperimentalInputMode,
  defaultTargetWindowCompatibilityProfile,
} from "../lib/experimentalInputPreferences";
import { getLibrarySongName } from "../lib/libraryCollections";
import {
  createManualStepHoldController,
  type ManualStepHoldSource,
} from "../lib/manualStepHoldController";
import { resolveManualTargetWindowHwnd } from "../lib/skyWindowLifecycle";
import type {
  PreviewPlaybackController,
  PreviewPlaybackProgress,
} from "../lib/playbackScheduler";
import {
  getSkyWindowMonitorState,
  listenBackgroundPlaybackEvents,
  listenSkyWindowLifecycleEvents,
  stopBackgroundPlayback,
  type BackgroundPlaybackEventPayload,
  type ManualPlaybackStepResponse,
  type SkyWindowMonitorSnapshot,
} from "../lib/tauriApi";
import type {
  CandidateWindow,
  ExperimentalInputMode,
  TargetWindowCompatibilityProfile,
  TargetWindowMessageMethod,
} from "../types/experimentalInput";
import type { PlaybackState } from "../types/playback";
import type { PlaybackMode } from "../types/playbackOptions";
import {
  FOREGROUND_KEY_HOLD_MS,
  useForegroundPlayback,
} from "./useForegroundPlayback";
import { useManualPlayback } from "./useManualPlayback";
import { usePlaybackPlanPreparation } from "./usePlaybackPlanPreparation";
import { createBackgroundPlaybackEventController } from "./experimentalInput/backgroundPlaybackEventController";
import { createBackgroundPlaybackSessionController } from "./experimentalInput/backgroundPlaybackSession";
import { defaultTargetWindowKeyHoldMs } from "./experimentalInput/helpers";
import { createWindowLifecycleController } from "./experimentalInput/windowLifecycleController";
import type {
  BackgroundPlaybackContext,
  SelectedWindowSnapshot,
  SkyMonitorStatus,
  UseExperimentalInputOptions,
} from "./experimentalInput/types";

export function useExperimentalInput({
  advanceQueuePlayback,
  appendLog,
  currentSong,
  currentPlaybackSongIndex,
  getPlaybackOrderNextSongIndex,
  getSongIdentityForPlayback,
  librarySongsRef,
  isShuffleEnabled,
  keyMapping,
  noteIntervalDelayMs,
  playbackMode,
  playbackSpeed,
  peekNextQueueItemAfterCurrent,
  resolveSongForPlayback,
  resolveSongForWarmPreparation,
  selectedSongIndex,
  setRequestedPlaybackSongIndex,
  setSelectedSongIndex,
  showNotice,
  startQueuePlayback,
  stopPreviewPlayback,
  text,
}: UseExperimentalInputOptions) {
  const experimentalPlaybackControllerRef =
    useRef<PreviewPlaybackController | null>(null);
  const backgroundPlaybackContextRef =
    useRef<BackgroundPlaybackContext | null>(null);
  const pendingBackgroundEventsRef = useRef<
    Map<number, BackgroundPlaybackEventPayload[]>
  >(new Map());
  const activeBackgroundSessionIdRef = useRef<number | null>(null);
  const backgroundHandoffTokenRef = useRef(0);
  const isBackgroundHandoffPendingRef = useRef(false);
  const playbackOwnershipTransitionRef = useRef(false);
  const playbackOwnershipTransitionTokenRef = useRef(0);
  const backgroundPlaybackEventHandlerRef = useRef<
    (payload: BackgroundPlaybackEventPayload) => void
  >(() => {});
  const hasAutoRefreshedRestoredWindowRef = useRef(false);
  const isShuffleEnabledRef = useRef(isShuffleEnabled);
  const noteIntervalDelayMsRef = useRef(noteIntervalDelayMs);
  const playbackModeRef = useRef<PlaybackMode>(playbackMode);
  const playbackSpeedRef = useRef(playbackSpeed);
  const manualStepActionRef = useRef<
    () => Promise<ManualPlaybackStepResponse | null>
  >(async () => null);
  const manualStepHoldControllerRef = useRef<
    ReturnType<typeof createManualStepHoldController> | null
  >(null);
  if (manualStepHoldControllerRef.current === null) {
    manualStepHoldControllerRef.current = createManualStepHoldController({
      getPlaybackSpeed: () => playbackSpeedRef.current,
      onStep: () => manualStepActionRef.current(),
      scheduler: {
        clearTimeout: (timerId) => window.clearTimeout(timerId),
        setTimeout: (callback, delayMs) => window.setTimeout(callback, delayMs),
      },
    });
  }
  useEffect(
    () => () => manualStepHoldControllerRef.current?.cancel(),
    [],
  );
  const targetWindowMessageMethodRef =
    useRef<TargetWindowMessageMethod>("post-message");
  const targetWindowCompatibilityProfileRef =
    useRef<TargetWindowCompatibilityProfile>(
      defaultTargetWindowCompatibilityProfile,
    );
  const targetWindowKeyHoldMsRef = useRef(defaultTargetWindowKeyHoldMs);
  const selectedWindowHwndRef = useRef<string | null>(null);
  const selectedWindowSnapshotRef = useRef<SelectedWindowSnapshot>(undefined);
  const experimentalInputEnabledRef = useRef(defaultExperimentalInputEnabled);
  const experimentalInputModeRef = useRef<ExperimentalInputMode>(defaultExperimentalInputMode);
  const monitorSnapshotRef = useRef<SkyWindowMonitorSnapshot>({ revision: 0, window: null });
  const appliedMonitorRevisionRef = useRef(0);
  const preferencesAppliedRef = useRef(false);
  const monitorHandlerRef = useRef<(snapshot: SkyWindowMonitorSnapshot) => void>(() => {});
  const candidateWindowsRef = useRef<CandidateWindow[]>([]);
  const awaitingSkyReconnectRef = useRef(false);
  const skyDisconnectLoggedRef = useRef(false);
  const skyPlaybackStopLoggedRef = useRef(false);
  const manualDetectedSkyRevisionRef = useRef<number | null>(null);
  const skyReconnectRevisionRef = useRef<number | null>(null);
  const [candidateWindows, setCandidateWindows] = useState<CandidateWindow[]>(
    [],
  );
  const [selectedWindowHwnd, setSelectedWindowHwnd] = useState<string | null>(
    null,
  );
  const [selectedWindowSnapshot, setSelectedWindowSnapshot] =
    useState<SelectedWindowSnapshot>(undefined);
  const [experimentalInputEnabled, setExperimentalInputEnabled] =
    useState(defaultExperimentalInputEnabled);
  const [experimentalInputMode, setExperimentalInputMode] =
    useState<ExperimentalInputMode>(defaultExperimentalInputMode);
  const [targetWindowMessageMethod, setTargetWindowMessageMethod] =
    useState<TargetWindowMessageMethod>("post-message");
  const [
    targetWindowCompatibilityProfile,
    setTargetWindowCompatibilityProfile,
  ] = useState<TargetWindowCompatibilityProfile>(
    defaultTargetWindowCompatibilityProfile,
  );
  const [targetWindowKeyHoldMs, setTargetWindowKeyHoldMs] = useState(
    defaultTargetWindowKeyHoldMs,
  );
  const [isRefreshingWindows, setIsRefreshingWindows] = useState(false);
  const [isDetectingSkyWindow, setIsDetectingSkyWindow] = useState(false);
  const [
    isStartingExperimentalPlayback,
    setIsStartingExperimentalPlayback,
  ] = useState(false);
  const [
    isBackgroundHandoffPending,
    setIsBackgroundHandoffPending,
  ] = useState(false);
  const [
    isPlaybackOwnershipTransitionPending,
    setIsPlaybackOwnershipTransitionPending,
  ] = useState(false);
  const [experimentalPlaybackState, setExperimentalPlaybackState] =
    useState<PlaybackState>("idle");
  const [experimentalPlaybackProgress, setExperimentalPlaybackProgress] =
    useState<PreviewPlaybackProgress>({
      currentMs: 0,
      percent: 0,
      totalMs: 0,
    });
  const [lastError, setLastError] = useState<string | null>(null);
  const [skyMonitorStatus, setSkyMonitorStatus] = useState<SkyMonitorStatus>("inactive");
  const { getOrPreparePlaybackPlan, invalidatePlaybackPlan } =
    usePlaybackPlanPreparation({
      getSongIdentityForPlayback,
      keyMapping,
      resolveSongForPlayback,
    });
  const manualPlayback = useManualPlayback({
    appendLog,
    currentSongId: currentSong?.id ?? null,
    experimentalInputEnabled,
    foregroundKeyHoldMs: FOREGROUND_KEY_HOLD_MS,
    getOrPreparePlaybackPlan,
    invalidatePlaybackPlan,
    isSongAvailable: (songId) =>
      librarySongsRef.current.some((song) => song.id === songId),
    onLifecycleInvalidated: () =>
      manualStepHoldControllerRef.current?.cancel(),
    outputMode:
      experimentalInputMode === "foreground" ? "foreground" : "target-window",
    showNotice,
    targetWindowCompatibilityProfile,
    targetWindowHwnd: selectedWindowHwnd,
    targetWindowKeyHoldMs,
    text,
  });

  const selectedWindow = useMemo(
    () =>
      candidateWindows.find((window) => window.hwnd === selectedWindowHwnd) ??
      null,
    [candidateWindows, selectedWindowHwnd],
  );
  const canAttemptExperimentalPlayback =
    experimentalInputEnabled &&
    experimentalInputMode === "target-window-message" &&
    currentSong !== null &&
    !isStartingExperimentalPlayback &&
    experimentalPlaybackState !== "playing" &&
    experimentalPlaybackState !== "paused";
  const canStartExperimentalPlayback =
    canAttemptExperimentalPlayback &&
    selectedWindowHwnd !== null;
  const canStopExperimentalPlayback =
    isStartingExperimentalPlayback ||
    experimentalPlaybackState === "playing" ||
    experimentalPlaybackState === "paused";
  const foregroundPlayback = useForegroundPlayback({
    advanceQueuePlayback,
    appendLog,
    currentSong,
    experimentalInputEnabled,
    getPlaybackOrderNextSongIndex,
    librarySongsRef,
    isShuffleEnabled,
    noteIntervalDelayMs,
    onBeforeStart: () => {
      manualPlayback.resetForAutomaticStart();
      stopPreviewPlayback();
      stopExperimentalPlayback({ logStopped: false });
    },
    playbackMode,
    playbackSpeed,
    resolveSongForPlayback,
    resolveSongForWarmPreparation,
    getOrPreparePlaybackPlan,
    invalidatePlaybackPlan,
    selectedSongIndex,
    setSelectedSongIndex,
    startQueuePlayback,
    text,
    peekNextQueueItemAfterCurrent,
  });
  const hasUnsafePlaybackTransition =
    isStartingExperimentalPlayback ||
    isBackgroundHandoffPending ||
    foregroundPlayback.isForegroundStartPending ||
    isPlaybackOwnershipTransitionPending;
  const canStepManualPlayback =
    experimentalInputEnabled &&
    currentSong !== null &&
    selectedSongIndex !== null &&
    manualPlayback.state !== "starting" &&
    manualPlayback.state !== "tail" &&
    !hasUnsafePlaybackTransition;


  const skyWindowController = createWindowLifecycleController({
    appendLog,
    showNotice,
    text,
    experimentalInputMode,
    manualPlayback,
    foregroundPlayback,
    stopExperimentalPlayback,
    cancelPlaybackOwnershipTransition,
    cancelManualStepHold,
    refs: {
      activeBackgroundSessionIdRef,
      appliedMonitorRevisionRef,
      awaitingSkyReconnectRef,
      candidateWindowsRef,
      experimentalInputEnabledRef,
      experimentalInputModeRef,
      hasAutoRefreshedRestoredWindowRef,
      isBackgroundHandoffPendingRef,
      manualDetectedSkyRevisionRef,
      monitorSnapshotRef,
      playbackOwnershipTransitionRef,
      preferencesAppliedRef,
      selectedWindowHwndRef,
      selectedWindowSnapshotRef,
      skyDisconnectLoggedRef,
      skyPlaybackStopLoggedRef,
      skyReconnectRevisionRef,
      targetWindowCompatibilityProfileRef,
      targetWindowKeyHoldMsRef,
      targetWindowMessageMethodRef,
    },
    setters: {
      setCandidateWindows,
      setExperimentalInputEnabled,
      setExperimentalInputMode,
      setIsDetectingSkyWindow,
      setIsRefreshingWindows,
      setLastError,
      setSelectedWindowHwnd,
      setSelectedWindowSnapshot,
      setSkyMonitorStatus,
      setTargetWindowCompatibilityProfile,
      setTargetWindowKeyHoldMs,
      setTargetWindowMessageMethod,
    },
  });

  const backgroundPlaybackEventController =
    createBackgroundPlaybackEventController({
      appendLog,
      showNotice,
      text,
      experimentalPlaybackState,
      selectedWindow,
      selectedWindowSnapshot,
      selectedSongIndex,
      handleInvalidTargetSelection:
        skyWindowController.handleInvalidTargetSelection,
      handleExperimentalPlaybackFinished: (songId, song) =>
        backgroundPlaybackController.handleExperimentalPlaybackFinished(
          songId,
          song,
        ),
      startExperimentalPlaybackWithPreflight: (songIndex, options) =>
        backgroundPlaybackController.startExperimentalPlaybackWithPreflight(
          songIndex,
          options,
        ),
      refs: {
        activeBackgroundSessionIdRef,
        backgroundPlaybackContextRef,
        experimentalPlaybackControllerRef,
        isBackgroundHandoffPendingRef,
        pendingBackgroundEventsRef,
      },
      setters: {
        setExperimentalPlaybackProgress,
        setExperimentalPlaybackState,
        setLastError,
      },
    });

  const backgroundPlaybackController =
    createBackgroundPlaybackSessionController({
      appendLog,
      showNotice,
      text,
      advanceQueuePlayback,
      startQueuePlayback,
      currentPlaybackSongIndex,
      resolveSongForPlayback,
      resolveSongForWarmPreparation,
      getOrPreparePlaybackPlan,
      invalidatePlaybackPlan,
      peekNextQueueItemAfterCurrent,
      getPlaybackOrderNextSongIndex,
      stopPreviewPlayback,
      manualPlayback,
      foregroundPlayback,
      cancelManualStepHold,
      cancelPlaybackOwnershipTransition,
      logMissingTargetWindow,
      ensureTargetWindowAvailableForPlayback:
        skyWindowController.ensureTargetWindowAvailableForPlayback,
      handleInvalidTargetSelection:
        skyWindowController.handleInvalidTargetSelection,
      flushPendingBackgroundPlaybackEvents:
        backgroundPlaybackEventController.flushPendingBackgroundPlaybackEvents,
      replayActiveSessionEventsAfterFailedHandoff:
        backgroundPlaybackEventController.replayActiveSessionEventsAfterFailedHandoff,
      selectedWindow,
      selectedWindowSnapshot,
      canStopExperimentalPlayback,
      refs: {
        activeBackgroundSessionIdRef,
        backgroundHandoffTokenRef,
        backgroundPlaybackContextRef,
        candidateWindowsRef,
        experimentalPlaybackControllerRef,
        experimentalInputEnabledRef,
        isBackgroundHandoffPendingRef,
        isShuffleEnabledRef,
        librarySongsRef,
        noteIntervalDelayMsRef,
        pendingBackgroundEventsRef,
        playbackModeRef,
        playbackSpeedRef,
        selectedWindowHwndRef,
        selectedWindowSnapshotRef,
        targetWindowCompatibilityProfileRef,
        targetWindowKeyHoldMsRef,
        targetWindowMessageMethodRef,
      },
      setters: {
        setExperimentalPlaybackProgress,
        setExperimentalPlaybackState,
        setIsBackgroundHandoffPending,
        setIsStartingExperimentalPlayback,
        setLastError,
        setRequestedPlaybackSongIndex,
        setSelectedSongIndex,
      },
    });

  function stopExperimentalPlayback({
    logStopped,
  }: {
    logStopped: boolean;
  }) {
    backgroundPlaybackController.stopExperimentalPlayback({ logStopped });
  }

  function logMissingTargetWindow() {
    const message = text.logs.experimentalTargetWindowMissing;
    appendLog(message);
    showNotice?.(message);
  }

  async function runPlaybackOwnershipTransition<T>(
    task: (token: number) => Promise<T>,
    busyResult: T,
  ): Promise<T> {
    if (playbackOwnershipTransitionRef.current) return busyResult;
    const token = playbackOwnershipTransitionTokenRef.current + 1;
    playbackOwnershipTransitionTokenRef.current = token;
    playbackOwnershipTransitionRef.current = true;
    setIsPlaybackOwnershipTransitionPending(true);
    try {
      return await task(token);
    } finally {
      if (playbackOwnershipTransitionTokenRef.current === token) {
        playbackOwnershipTransitionRef.current = false;
        setIsPlaybackOwnershipTransitionPending(false);
      }
    }
  }

  function isCurrentPlaybackOwnershipTransition(token: number) {
    return playbackOwnershipTransitionTokenRef.current === token;
  }

  function cancelPlaybackOwnershipTransition() {
    playbackOwnershipTransitionTokenRef.current += 1;
    playbackOwnershipTransitionRef.current = false;
    setIsPlaybackOwnershipTransitionPending(false);
  }

  function isManualPlaybackCurrentlyEngaged() {
    const state = manualPlayback.getState();
    return state === "starting" || state === "active" || state === "tail";
  }

  async function handleStepManualPlayback() {
    if (playbackOwnershipTransitionRef.current || !canStepManualPlayback) {
      return null;
    }

    if (
      manualPlayback.getState() === "active" &&
      currentSong !== null &&
      selectedSongIndex !== null
    ) {
      setRequestedPlaybackSongIndex(selectedSongIndex);
      return manualPlayback.handleStep({
        songId: currentSong.id,
        songIndex: selectedSongIndex,
        songName: getLibrarySongName(currentSong),
        targetWindowHwnd: selectedWindowHwndRef.current ?? undefined,
      });
    }

    return runPlaybackOwnershipTransition(async (transitionToken) => {
      if (currentSong === null || selectedSongIndex === null) return null;

      const targetWindowHwnd =
        experimentalInputModeRef.current === "target-window-message"
          ? resolveManualTargetWindowHwnd(
              await skyWindowController.ensureTargetWindowAvailableForPlayback(),
            )
          : undefined;
      if (!isCurrentPlaybackOwnershipTransition(transitionToken)) return null;
      if (
        experimentalInputModeRef.current === "target-window-message" &&
        targetWindowHwnd === null
      ) {
        logMissingTargetWindow();
        return null;
      }

      let startGroupIndex: number | undefined;
      let handedOffSessionId: number | null = null;
      if (
        experimentalInputModeRef.current === "target-window-message" &&
        activeBackgroundSessionIdRef.current !== null &&
        (experimentalPlaybackState === "playing" ||
          experimentalPlaybackState === "paused")
      ) {
        const cursor = await backgroundPlaybackController.handoffTargetAutomaticToManual();
        if (!isCurrentPlaybackOwnershipTransition(transitionToken)) {
          if (cursor !== null) {
            await stopBackgroundPlayback(cursor.sessionId).catch(() => {});
          }
          return null;
        }
        if (cursor === null) {
          return null;
        }
        if (cursor.nextGroupIndex >= cursor.groupCount) {
          await stopBackgroundPlayback(cursor.sessionId).catch(() => {});
          return null;
        }
        startGroupIndex = cursor.nextGroupIndex;
        handedOffSessionId = cursor.sessionId;
      } else if (
        experimentalInputModeRef.current === "foreground" &&
        foregroundPlayback.isForegroundPlaybackActive
      ) {
        const wasRunning =
          foregroundPlayback.foregroundPlaybackState === "playing" ||
          foregroundPlayback.foregroundPlaybackState === "paused";
        const cursor = await foregroundPlayback.handoffAutomaticToManual();
        if (!isCurrentPlaybackOwnershipTransition(transitionToken)) {
          if (cursor !== null) {
            await stopBackgroundPlayback(cursor.sessionId).catch(() => {});
          }
          return null;
        }
        if (wasRunning) {
          if (cursor === null) {
            return null;
          }
          if (cursor.nextGroupIndex >= cursor.groupCount) {
            await stopBackgroundPlayback(cursor.sessionId).catch(() => {});
            return null;
          }
          startGroupIndex = cursor.nextGroupIndex;
          handedOffSessionId = cursor.sessionId;
        }
      }

      stopPreviewPlayback();
      setRequestedPlaybackSongIndex(selectedSongIndex);
      const stepResponse = await manualPlayback.handleStep({
        songId: currentSong.id,
        songIndex: selectedSongIndex,
        songName: getLibrarySongName(currentSong),
        startGroupIndex,
        targetWindowHwnd: targetWindowHwnd ?? undefined,
      });
      if (!isCurrentPlaybackOwnershipTransition(transitionToken)) {
        manualPlayback.resetForLifecycleChange();
        return null;
      }
      if (stepResponse === null && handedOffSessionId !== null) {
        await stopBackgroundPlayback(handedOffSessionId).catch(() => {});
      }
      return stepResponse;
    }, null);
  }

  manualStepActionRef.current = handleStepManualPlayback;

  function beginManualStepHold(source: ManualStepHoldSource) {
    return manualStepHoldControllerRef.current?.begin(source) ?? false;
  }

  function endManualStepHold(source: ManualStepHoldSource) {
    return manualStepHoldControllerRef.current?.end(source) ?? false;
  }

  function cancelManualStepHold() {
    manualStepHoldControllerRef.current?.cancel();
  }

  async function handleStartForegroundPlayback() {
    cancelManualStepHold();
    return runPlaybackOwnershipTransition(async (transitionToken) => {
      if (isManualPlaybackCurrentlyEngaged() && selectedSongIndex !== null) {
        const nextGroupIndex = await manualPlayback.stopForAutomaticHandoff();
        if (!isCurrentPlaybackOwnershipTransition(transitionToken)) return false;
        if (nextGroupIndex !== null) {
          return foregroundPlayback.handleStartForegroundPlaybackFromGroup(
            selectedSongIndex,
            nextGroupIndex,
          );
        }
      }
      manualPlayback.resetForAutomaticStart();
      return foregroundPlayback.handleStartForegroundPlayback();
    }, false);
  }

  async function handlePlayForegroundSong(songIndex: number) {
    cancelManualStepHold();
    manualPlayback.resetForAutomaticStart();
    return foregroundPlayback.handlePlayForegroundSong(songIndex);
  }

  backgroundPlaybackEventHandlerRef.current =
    backgroundPlaybackEventController.handleBackgroundPlaybackEvent;
  monitorHandlerRef.current = skyWindowController.applySkyMonitorSnapshot;

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    void listenBackgroundPlaybackEvents((event) => {
      backgroundPlaybackEventHandlerRef.current(event.payload);
    }).then((nextUnlisten) => {
      unlisten = nextUnlisten;
    });

    return () => {
      unlisten?.();
      stopExperimentalPlayback({ logStopped: false });
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;
    async function initializeSkyMonitorSubscription() {
      try {
        const nextUnlisten = await listenSkyWindowLifecycleEvents((event) => monitorHandlerRef.current(event.payload));
        if (disposed) { nextUnlisten(); return; }
        unlisten = nextUnlisten;
        try {
          const snapshot = await getSkyWindowMonitorState();
          if (!disposed) monitorHandlerRef.current(snapshot);
        } catch { /* The registered listener remains active. */ }
      } catch { /* Monitoring is best-effort; avoid an unhandled rejection. */ }
    }
    void initializeSkyMonitorSubscription();
    return () => { disposed = true; unlisten?.(); };
  }, []);

  useEffect(() => {
    isShuffleEnabledRef.current = isShuffleEnabled;
  }, [isShuffleEnabled]);

  useEffect(() => {
    playbackModeRef.current = playbackMode;
  }, [playbackMode]);

  useEffect(() => {
    noteIntervalDelayMsRef.current = noteIntervalDelayMs;
    experimentalPlaybackControllerRef.current?.updateOptions({
      noteIntervalDelayMs,
      playbackSpeed: playbackSpeedRef.current,
    });
  }, [noteIntervalDelayMs]);

  useEffect(() => {
    playbackSpeedRef.current = playbackSpeed;
    experimentalPlaybackControllerRef.current?.updateOptions({
      noteIntervalDelayMs: noteIntervalDelayMsRef.current,
      playbackSpeed,
    });
  }, [playbackSpeed]);

  async function handleStartExperimentalPlayback() {
    cancelManualStepHold();
    if (
      !experimentalInputEnabledRef.current ||
      experimentalInputModeRef.current !== "target-window-message" ||
      currentSong === null ||
      isStartingExperimentalPlayback ||
      selectedSongIndex === null
    ) {
      return false;
    }

    return runPlaybackOwnershipTransition(async (transitionToken) => {
      if (isManualPlaybackCurrentlyEngaged()) {
        const nextGroupIndex = await manualPlayback.stopForAutomaticHandoff();
        if (!isCurrentPlaybackOwnershipTransition(transitionToken)) return false;
        return backgroundPlaybackController.startExperimentalPlaybackWithPreflight(selectedSongIndex, {
          initialGroupIndex: nextGroupIndex ?? undefined,
        });
      }
      manualPlayback.resetForAutomaticStart();
      return backgroundPlaybackController.startExperimentalPlaybackWithPreflight(selectedSongIndex);
    }, false);
  }

  async function handlePlayExperimentalSong(songIndex: number) {
    cancelManualStepHold();
    if (
      !experimentalInputEnabledRef.current ||
      experimentalInputModeRef.current !== "target-window-message"
    ) {
      return false;
    }

    manualPlayback.resetForAutomaticStart();
    return backgroundPlaybackController.startExperimentalPlaybackWithPreflight(songIndex);
  }

  return {
    applyExperimentalInputPreferences:
      skyWindowController.applyExperimentalInputPreferences,
    canAttemptExperimentalPlayback,
    canStepManualPlayback,
    canStartExperimentalPlayback,
    canStopExperimentalPlayback,
    candidateWindows,
    experimentalInputEnabled,
    experimentalInputMode,
    experimentalPlaybackProgress,
    experimentalPlaybackState,
    foregroundBottomPlaybackState: foregroundPlayback.bottomPlaybackState,
    foregroundCountdown: foregroundPlayback.foregroundCountdown,
    foregroundPlaybackProgress: foregroundPlayback.foregroundPlaybackProgress,
    foregroundPlaybackState: foregroundPlayback.foregroundPlaybackState,
    getActiveForegroundPlaybackSongId:
      foregroundPlayback.getActiveForegroundPlaybackSongId,
    getActiveManualPlaybackSongId: () =>
      manualPlayback.isEngaged ? manualPlayback.manualSongId : null,
    getActiveTargetWindowPlaybackSongId:
      backgroundPlaybackController.getActiveTargetWindowPlaybackSongId,
    handleDetectSkyWindow: skyWindowController.handleDetectSkyWindow,
    ensureTargetWindowAvailableForPlayback:
      skyWindowController.ensureTargetWindowAvailableForPlayback,
    handleExperimentalInputModeChange:
      skyWindowController.handleExperimentalInputModeChange,
    handlePauseExperimentalPlayback:
      backgroundPlaybackEventController.handlePauseExperimentalPlayback,
    handlePrepareExperimentalSong:
      backgroundPlaybackController.prepareExperimentalSong,
    handlePauseForegroundPlayback:
      foregroundPlayback.handlePauseForegroundPlayback,
    handlePlayExperimentalSong,
    handlePlayForegroundSong,
    handleRefreshWindows: skyWindowController.handleRefreshWindows,
    handleResumeExperimentalPlayback:
      backgroundPlaybackEventController.handleResumeExperimentalPlayback,
    handleResumeForegroundPlayback:
      foregroundPlayback.handleResumeForegroundPlayback,
    handleSeekExperimentalPlayback:
      backgroundPlaybackEventController.handleSeekExperimentalPlayback,
    handleSeekForegroundPlayback:
      foregroundPlayback.handleSeekForegroundPlayback,
    handleStartExperimentalPlayback,
    handleStartForegroundPlayback,
    beginManualStepHold,
    cancelManualStepHold,
    endManualStepHold,
    handleStepManualPlayback,
    handleStopManualPlayback: () => {
      cancelManualStepHold();
      manualPlayback.stop();
    },
    handleStopForegroundPlayback:
      foregroundPlayback.handleStopForegroundPlayback,
    handleStopExperimentalPlayback:
      backgroundPlaybackController.handleStopExperimentalPlayback,
    handleStopAllRealPlayback:
      backgroundPlaybackController.handleStopAllRealPlayback,
    isDetectingSkyWindow,
    isExperimentalPlaybackRunning:
      isStartingExperimentalPlayback ||
      isBackgroundHandoffPending ||
      isPlaybackOwnershipTransitionPending ||
      foregroundPlayback.isForegroundStartPending ||
      manualPlayback.isEngaged ||
      experimentalPlaybackState === "playing" ||
      experimentalPlaybackState === "paused",
    isBackgroundHandoffPending,
    isPlaybackOwnershipTransitionPending,
    isTargetWindowSelectionLocked:
      activeBackgroundSessionIdRef.current !== null ||
      isBackgroundHandoffPending ||
      (experimentalInputMode === "target-window-message" &&
        isPlaybackOwnershipTransitionPending) ||
      manualPlayback.getIsTargetWindowEngaged(),
    isForegroundStartPending: foregroundPlayback.isForegroundStartPending,
    isRefreshingWindows,
    lastError,
    manualPlaybackOutputMode: manualPlayback.manualOutputMode,
    manualPlaybackProgress: manualPlayback.progress,
    manualPlaybackShowsProgress: manualPlayback.showsProgress,
    manualPlaybackSongId: manualPlayback.manualSongId,
    manualPlaybackState: manualPlayback.state,
    selectedWindow,
    selectedWindowHwnd,
    selectedWindowSnapshot,
    skyMonitorStatus,
    setExperimentalInputEnabled:
      skyWindowController.handleExperimentalInputEnabledChange,
    setSelectedWindowHwnd: skyWindowController.handleSelectedWindowChange,
    setTargetWindowCompatibilityProfile:
      skyWindowController.handleTargetWindowCompatibilityProfileChange,
    targetWindowCompatibilityProfile,
    targetWindowKeyHoldMs,
    targetWindowMessageMethod,
    canStartForegroundPlayback:
      experimentalInputMode === "foreground" &&
      foregroundPlayback.canStartForegroundPlayback,
    canStopForegroundPlayback: foregroundPlayback.canStopForegroundPlayback,
  };
}
