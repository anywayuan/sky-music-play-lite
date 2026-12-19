import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { UiText } from "../../i18n/uiText";
import {
  isCurrentBackgroundHandoff,
  resolveBackgroundHandoffRollbackSongIndex,
} from "../../lib/backgroundHandoffRollback";
import { resolveActivePlaybackSongIndex } from "../../lib/activePlaybackSong";
import type { PreparedPlaybackPlanCacheKey } from "../../lib/backgroundPlaybackPlanCache";
import {
  normalizeTargetWindowCompatibilityProfile,
  normalizeTargetWindowMessageMethod,
} from "../../lib/experimentalInputPreferences";
import { formatText } from "../../lib/formatText";
import { getLibrarySongName } from "../../lib/libraryCollections";
import { isPreparedPlaybackPlanUnavailableError } from "../../lib/preparedPlaybackPlanErrors";
import { PreparationCancelledError } from "../../lib/playbackPreparationScheduler";
import { decidePlaybackFinish } from "../../lib/playbackFlow";
import { prepareWarmPlaybackPlan } from "../../lib/warmPlaybackPreparation";
import {
  getInvalidStartFailureDecision,
  isSkySnapshot,
} from "../../lib/skyWindowLifecycle";
import {
  pauseAutomaticPlaybackForManualHandoff,
  pauseBackgroundPlayback,
  resumeBackgroundPlayback,
  seekBackgroundPlayback,
  startPreparedBackgroundPlayback,
  stopBackgroundPlayback,
  updateBackgroundPlaybackOptions,
  type BackgroundPlaybackEventPayload,
} from "../../lib/tauriApi";
import type {
  PreviewPlaybackController,
  PreviewPlaybackProgress,
} from "../../lib/playbackScheduler";
import type {
  CandidateWindow,
  TargetWindowCompatibilityProfile,
  TargetWindowMessageMethod,
} from "../../types/experimentalInput";
import type { LibrarySong, LibrarySongId } from "../../types/library";
import type { PlaybackState } from "../../types/playback";
import type { PlaybackQueueItem } from "../../types/playbackQueue";
import type {
  NoteIntervalDelayMs,
  PlaybackMode,
  PlaybackSpeed,
} from "../../types/playbackOptions";
import type { Song } from "../../types/score";
import type { useForegroundPlayback } from "../useForegroundPlayback";
import type { useManualPlayback } from "../useManualPlayback";
import type { usePlaybackPlanPreparation } from "../usePlaybackPlanPreparation";
import {
  createBackgroundHandoffTiming,
  isTargetWindowInvalidError,
} from "./helpers";
import type {
  BackgroundHandoffTiming,
  BackgroundPlaybackContext,
  SelectedWindowSnapshot,
  UseExperimentalInputOptions,
} from "./types";

export type BackgroundPlaybackSessionRefs = {
  activeBackgroundSessionIdRef: MutableRefObject<number | null>;
  backgroundHandoffTokenRef: MutableRefObject<number>;
  backgroundPlaybackContextRef: MutableRefObject<BackgroundPlaybackContext | null>;
  candidateWindowsRef: MutableRefObject<CandidateWindow[]>;
  experimentalPlaybackControllerRef: MutableRefObject<PreviewPlaybackController | null>;
  experimentalInputEnabledRef: MutableRefObject<boolean>;
  isBackgroundHandoffPendingRef: MutableRefObject<boolean>;
  isShuffleEnabledRef: MutableRefObject<boolean>;
  librarySongsRef: MutableRefObject<LibrarySong[]>;
  noteIntervalDelayMsRef: MutableRefObject<NoteIntervalDelayMs>;
  pendingBackgroundEventsRef: MutableRefObject<
    Map<number, BackgroundPlaybackEventPayload[]>
  >;
  playbackModeRef: MutableRefObject<PlaybackMode>;
  playbackSpeedRef: MutableRefObject<PlaybackSpeed>;
  selectedWindowHwndRef: MutableRefObject<string | null>;
  selectedWindowSnapshotRef: MutableRefObject<SelectedWindowSnapshot>;
  targetWindowCompatibilityProfileRef: MutableRefObject<TargetWindowCompatibilityProfile>;
  targetWindowKeyHoldMsRef: MutableRefObject<number>;
  targetWindowMessageMethodRef: MutableRefObject<TargetWindowMessageMethod>;
};

export type BackgroundPlaybackSessionSetters = {
  setExperimentalPlaybackProgress: Dispatch<SetStateAction<PreviewPlaybackProgress>>;
  setExperimentalPlaybackState: Dispatch<SetStateAction<PlaybackState>>;
  setIsBackgroundHandoffPending: Dispatch<SetStateAction<boolean>>;
  setIsStartingExperimentalPlayback: Dispatch<SetStateAction<boolean>>;
  setLastError: Dispatch<SetStateAction<string | null>>;
  setRequestedPlaybackSongIndex: (songIndex: number | null) => void;
  setSelectedSongIndex: (songIndex: number | null) => void;
};

export type BackgroundPlaybackSessionDeps = {
  appendLog: (message: string) => void;
  showNotice?: (message: string) => void;
  text: UiText;
  advanceQueuePlayback: (queueItemId: string, previousSongId: LibrarySongId | null) => void;
  startQueuePlayback: (songIndex: number, previousSongIndex: number | null) => void;
  currentPlaybackSongIndex: number | null;
  resolveSongForPlayback: (songIndex: number) => Promise<Song | null>;
  resolveSongForWarmPreparation: (songIndex: number) => Promise<Song | null>;
  getOrPreparePlaybackPlan: ReturnType<typeof usePlaybackPlanPreparation>["getOrPreparePlaybackPlan"];
  invalidatePlaybackPlan: ReturnType<typeof usePlaybackPlanPreparation>["invalidatePlaybackPlan"];
  peekNextQueueItemAfterCurrent: (currentSongIndex: number, songCount: number) => PlaybackQueueItem | null;
  getPlaybackOrderNextSongIndex: UseExperimentalInputOptions["getPlaybackOrderNextSongIndex"];
  stopPreviewPlayback: () => void;
  manualPlayback: ReturnType<typeof useManualPlayback>;
  foregroundPlayback: ReturnType<typeof useForegroundPlayback>;
  cancelManualStepHold: () => void;
  cancelPlaybackOwnershipTransition: () => void;
  logMissingTargetWindow: () => void;
  ensureTargetWindowAvailableForPlayback: () => Promise<string | null>;
  handleInvalidTargetSelection: (hadTargetPlayback: boolean) => boolean;
  flushPendingBackgroundPlaybackEvents: (sessionId: number) => void;
  replayActiveSessionEventsAfterFailedHandoff: () => void;
  selectedWindow: CandidateWindow | null;
  selectedWindowSnapshot: SelectedWindowSnapshot;
  canStopExperimentalPlayback: boolean;
  refs: BackgroundPlaybackSessionRefs;
  setters: BackgroundPlaybackSessionSetters;
};

export function createBackgroundPlaybackSessionController({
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
  ensureTargetWindowAvailableForPlayback,
  handleInvalidTargetSelection,
  flushPendingBackgroundPlaybackEvents,
  replayActiveSessionEventsAfterFailedHandoff,
  selectedWindow,
  selectedWindowSnapshot,
  canStopExperimentalPlayback,
  refs,
  setters,
}: BackgroundPlaybackSessionDeps) {
  const {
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
  } = refs;
  const {
    setExperimentalPlaybackProgress,
    setExperimentalPlaybackState,
    setIsBackgroundHandoffPending,
    setIsStartingExperimentalPlayback,
    setLastError,
    setRequestedPlaybackSongIndex,
    setSelectedSongIndex,
  } = setters;

  function stopExperimentalPlayback({
    logStopped,
  }: {
    logStopped: boolean;
  }) {
    const sessionId = activeBackgroundSessionIdRef.current;
    backgroundHandoffTokenRef.current += 1;
    isBackgroundHandoffPendingRef.current = false;
    pendingBackgroundEventsRef.current.clear();
    activeBackgroundSessionIdRef.current = null;
    setIsStartingExperimentalPlayback(false);
    setIsBackgroundHandoffPending(false);
    experimentalPlaybackControllerRef.current = null;
    backgroundPlaybackContextRef.current = null;
    setExperimentalPlaybackState("idle");
    setExperimentalPlaybackProgress({
      currentMs: 0,
      percent: 0,
      totalMs: 0,
    });

    if (sessionId !== null) {
      void stopBackgroundPlayback(sessionId);
    }

    if (logStopped) {
      appendLog(text.logs.experimentalPlaybackStopped);
    }
  }

  async function handoffTargetAutomaticToManual() {
    const sessionId = activeBackgroundSessionIdRef.current;
    if (sessionId === null) return null;
    const cursor = await pauseAutomaticPlaybackForManualHandoff(sessionId);
    if (activeBackgroundSessionIdRef.current !== sessionId) return null;

    activeBackgroundSessionIdRef.current = null;
    experimentalPlaybackControllerRef.current = null;
    backgroundPlaybackContextRef.current = null;
    pendingBackgroundEventsRef.current.clear();
    setExperimentalPlaybackState("idle");
    return cursor;
  }

  function handleStopExperimentalPlayback() {
    if (!canStopExperimentalPlayback) {
      return;
    }

    stopExperimentalPlayback({ logStopped: true });
  }

  function handleStopAllRealPlayback() {
    cancelManualStepHold();
    cancelPlaybackOwnershipTransition();
    if (
      manualPlayback.getState() === "starting" ||
      manualPlayback.getState() === "active" ||
      manualPlayback.getState() === "tail"
    ) {
      manualPlayback.stop();
    } else {
      manualPlayback.resetForLifecycleChange();
    }
    stopExperimentalPlayback({ logStopped: false });
    foregroundPlayback.handleStopForegroundPlayback();
    stopPreviewPlayback();
  }

  async function startExperimentalPlaybackWithPreflight(
    songIndex: number,
    {
      initialGroupIndex,
      initialSeekMs,
    }: { initialGroupIndex?: number; initialSeekMs?: number } = {},
  ) {
    const preflightToken = backgroundHandoffTokenRef.current;
    const requestedPlaybackSongId = librarySongsRef.current[songIndex]?.id ?? null;
    if (
      (selectedWindowHwndRef.current === null || isSkySnapshot(selectedWindowSnapshotRef.current)) &&
      !(await ensureTargetWindowAvailableForPlayback())
    ) {
      logMissingTargetWindow();
      return false;
    }
    if (backgroundHandoffTokenRef.current !== preflightToken) return false;
    if (!isTargetWindowReadyForPlayback()) {
      logMissingTargetWindow();
      return false;
    }
    const requestedSongIndex = resolveActivePlaybackSongIndex({
      librarySongs: librarySongsRef.current,
      songId: requestedPlaybackSongId,
    });
    if (requestedSongIndex === null) return false;

    const handoffToken = beginBackgroundHandoff();
    const timing = createBackgroundHandoffTiming("background handoff");
    const rollbackPlaybackSongId =
      currentPlaybackSongIndex === null
        ? null
        : librarySongsRef.current[currentPlaybackSongIndex]?.id ?? null;

    timing.mark("request received");
    setRequestedPlaybackSongIndex(requestedSongIndex);
    timing.mark("requested-song UI update");

    const song = await resolveSongForPlayback(requestedSongIndex);
    timing.mark("score resolution");

    if (
      cancelStaleBackgroundHandoff(
        handoffToken,
        rollbackPlaybackSongId,
        timing,
        "cancelled after score resolution",
      )
    ) {
      return false;
    }

    const resolvedSongIndex = resolveActivePlaybackSongIndex({
      librarySongs: librarySongsRef.current,
      songId: requestedPlaybackSongId,
    });
    if (song === null || resolvedSongIndex === null) {
      finishBackgroundHandoff(handoffToken);
      rollbackRequestedPlaybackSong(handoffToken, rollbackPlaybackSongId);
      replayActiveSessionEventsAfterFailedHandoff();
      timing.finish("score unavailable");
      return false;
    }

    stopPreviewPlayback();
    foregroundPlayback.handleStopForegroundPlayback();

    return startExperimentalPlaybackForSong(resolvedSongIndex, song, {
      handoffToken,
      initialGroupIndex,
      initialSeekMs,
      requestedPlaybackSongId,
      rollbackPlaybackSongId,
      timing,
    });
  }

  async function prepareExperimentalSong(songIndex: number) {
    if (!experimentalInputEnabledRef.current) {
      return false;
    }

    try {
      const prepared = await prepareWarmPlaybackPlan({
        prepareResolvedSong: (resolvedSong) =>
          getOrPreparePlaybackPlan({
            priority: "warm",
            resolvedSong,
            songIndex,
          }),
        resolveSongForWarmPreparation,
        songIndex,
      });

      if (prepared === null) {
        return false;
      }
      return prepared.preparedPlanId > 0;
    } catch (error) {
      if (import.meta.env.DEV && !(error instanceof PreparationCancelledError)) {
        console.debug("[background-handoff timing] warm prepare failed", error);
      }
      return false;
    }
  }

  function isTargetWindowReadyForPlayback() {
    return selectedWindowHwndRef.current !== null;
  }

  function beginBackgroundHandoff() {
    const token = backgroundHandoffTokenRef.current + 1;

    backgroundHandoffTokenRef.current = token;
    isBackgroundHandoffPendingRef.current = true;
    pendingBackgroundEventsRef.current.clear();
    setIsBackgroundHandoffPending(true);
    setIsStartingExperimentalPlayback(true);
    setLastError(null);

    return token;
  }

  function finishBackgroundHandoff(token: number) {
    if (backgroundHandoffTokenRef.current !== token) {
      return;
    }

    isBackgroundHandoffPendingRef.current = false;
    setIsBackgroundHandoffPending(false);
    setIsStartingExperimentalPlayback(false);
  }

  function isLatestBackgroundHandoff(token: number) {
    return isCurrentBackgroundHandoff({
      activeHandoffToken: backgroundHandoffTokenRef.current,
      handoffToken: token,
      isPending: isBackgroundHandoffPendingRef.current,
    });
  }

  function cancelStaleBackgroundHandoff(
    handoffToken: number,
    rollbackPlaybackSongId: LibrarySongId | null,
    timing: BackgroundHandoffTiming,
    label: string,
  ) {
    if (isLatestBackgroundHandoff(handoffToken)) return false;
    rollbackRequestedPlaybackSong(handoffToken, rollbackPlaybackSongId);
    timing.finish(label);
    return true;
  }

  function rollbackRequestedPlaybackSong(
    handoffToken: number,
    rollbackPlaybackSongId: LibrarySongId | null,
  ) {
    const rollbackPlaybackSongIndex =
      resolveBackgroundHandoffRollbackSongIndex({
        activeHandoffToken: backgroundHandoffTokenRef.current,
        handoffToken,
        librarySongs: librarySongsRef.current,
        rollbackPlaybackSongId,
      });

    if (rollbackPlaybackSongIndex === undefined) {
      return;
    }

    setRequestedPlaybackSongIndex(rollbackPlaybackSongIndex);
  }

  async function startExperimentalPlaybackForSong(
    songIndex: number,
    resolvedSong: Song,
    options: {
      handoffToken: number;
      initialGroupIndex?: number;
      initialSeekMs?: number;
      requestedPlaybackSongId: LibrarySongId | null;
      rollbackPlaybackSongId: LibrarySongId | null;
      timing: BackgroundHandoffTiming;
      preparedPlanRetryCount?: number;
    },
  ): Promise<boolean> {
    if (selectedWindowHwndRef.current === null) {
      finishBackgroundHandoff(options.handoffToken);
      rollbackRequestedPlaybackSong(
        options.handoffToken,
        options.rollbackPlaybackSongId,
      );
      options.timing.finish("missing target");
      return false;
    }

    const song = resolvedSong;

    if (song.songNotes.length === 0) {
      stopExperimentalPlayback({ logStopped: false });
      setSelectedSongIndex(songIndex);
      setExperimentalPlaybackState("finished");
      appendLog(text.logs.experimentalPlaybackFinished);
      options.timing.finish("empty song");
      return true;
    }

    try {
      options.timing.mark("playback-plan cache lookup");
      const preparedPlan = await getOrPreparePlaybackPlan({
        priority: "direct",
        resolvedSong: song,
        songIndex,
      });
      options.timing.mark("playback-plan prepared");
      if (
        cancelStaleBackgroundHandoff(
          options.handoffToken,
          options.rollbackPlaybackSongId,
          options.timing,
          "cancelled after playback-plan preparation",
        )
      ) {
        return false;
      }
      return startPreparedExperimentalPlaybackForSong(songIndex, song, {
        handoffToken: options.handoffToken,
        initialGroupIndex: options.initialGroupIndex,
        initialSeekMs: options.initialSeekMs,
        preparedPlanId: preparedPlan.preparedPlanId,
        cacheKey: preparedPlan.cacheKey,
        preparedPlanRetryCount: options.preparedPlanRetryCount ?? 0,
        requestedPlaybackSongId: options.requestedPlaybackSongId,
        rollbackPlaybackSongId: options.rollbackPlaybackSongId,
        timing: options.timing,
      });
    } catch (error) {
      const errorMessage = String(error);

      setLastError(errorMessage);
      appendLog(errorMessage);
      showNotice?.(errorMessage);
      finishBackgroundHandoff(options.handoffToken);
      replayActiveSessionEventsAfterFailedHandoff();
      rollbackRequestedPlaybackSong(
        options.handoffToken,
        options.rollbackPlaybackSongId,
      );
      options.timing.finish("prepare failed");
      return false;
    }
  }

  async function startPreparedExperimentalPlaybackForSong(
    songIndex: number,
    song: Song,
    options: {
      handoffToken: number;
      initialGroupIndex?: number;
      initialSeekMs?: number;
      preparedPlanId: number;
      cacheKey: PreparedPlaybackPlanCacheKey;
      preparedPlanRetryCount: number;
      requestedPlaybackSongId: LibrarySongId | null;
      rollbackPlaybackSongId: LibrarySongId | null;
      timing: BackgroundHandoffTiming;
    },
  ): Promise<boolean> {
    if (
      cancelStaleBackgroundHandoff(
        options.handoffToken,
        options.rollbackPlaybackSongId,
        options.timing,
        "cancelled before prepared playback start",
      )
    ) {
      return false;
    }
    const targetWindowHwnd = selectedWindowHwndRef.current;
    if (targetWindowHwnd === null) {
      finishBackgroundHandoff(options.handoffToken);
      rollbackRequestedPlaybackSong(
        options.handoffToken,
        options.rollbackPlaybackSongId,
      );
      options.timing.finish("missing target before start");
      return false;
    }

    const currentTargetWindow = candidateWindowsRef.current.find((window) => window.hwnd === targetWindowHwnd);
    const currentTargetSnapshot = selectedWindowSnapshotRef.current;
    const targetWindowTitle =
      currentTargetWindow?.title ||
      currentTargetSnapshot?.title ||
      currentTargetWindow?.class_name ||
      currentTargetSnapshot?.className ||
      targetWindowHwnd;
    const method = normalizeTargetWindowMessageMethod(
      targetWindowMessageMethodRef.current,
    );
    const compatibilityProfile = normalizeTargetWindowCompatibilityProfile(
      targetWindowCompatibilityProfileRef.current,
    );
    targetWindowMessageMethodRef.current = method;
    targetWindowCompatibilityProfileRef.current = compatibilityProfile;
    setLastError(null);

    try {
      if (
        cancelStaleBackgroundHandoff(
          options.handoffToken,
          options.rollbackPlaybackSongId,
          options.timing,
          "cancelled before Rust playback invoke",
        )
      ) {
        return false;
      }
      options.timing.mark("Rust start invoke");
      const response = await startPreparedBackgroundPlayback({
        compatibilityProfile,
        hwnd: targetWindowHwnd,
        initialGroupIndex: options.initialGroupIndex,
        initialProgressMs: options.initialSeekMs,
        keyHoldMs: targetWindowKeyHoldMsRef.current,
        noteIntervalDelayMs: noteIntervalDelayMsRef.current,
        playbackSpeed: playbackSpeedRef.current,
        preparedPlanId: options.preparedPlanId,
      });
      options.timing.mark("new session accepted");

      if (!isLatestBackgroundHandoff(options.handoffToken)) {
        void stopBackgroundPlayback(response.sessionId);
        rollbackRequestedPlaybackSong(
          options.handoffToken,
          options.rollbackPlaybackSongId,
        );
        options.timing.finish("stale response stopped");
        return false;
      }

      const acceptedSongIndex = resolveActivePlaybackSongIndex({
        librarySongs: librarySongsRef.current,
        songId: options.requestedPlaybackSongId,
      });
      if (acceptedSongIndex === null) {
        void stopBackgroundPlayback(response.sessionId);
        finishBackgroundHandoff(options.handoffToken);
        rollbackRequestedPlaybackSong(options.handoffToken, options.rollbackPlaybackSongId);
        replayActiveSessionEventsAfterFailedHandoff();
        options.timing.finish("score unavailable");
        return false;
      }

      activeBackgroundSessionIdRef.current = response.sessionId;
      backgroundPlaybackContextRef.current = {
        sessionId: response.sessionId,
        song,
        songId: options.requestedPlaybackSongId,
      };
      setSelectedSongIndex(acceptedSongIndex);
      experimentalPlaybackControllerRef.current = createBackgroundPlaybackController(
        response.sessionId,
      );
      finishBackgroundHandoff(options.handoffToken);
      setExperimentalPlaybackState("playing");
      setExperimentalPlaybackProgress({
        currentMs: Math.min(options.initialSeekMs ?? 0, response.totalMs),
        percent:
          response.totalMs > 0
            ? (Math.min(options.initialSeekMs ?? 0, response.totalMs) /
                response.totalMs) *
              100
            : 0,
        totalMs: response.totalMs,
      });
      appendLog(
        formatText(text.logs.experimentalPlaybackStarted, {
          songName: song.name,
          target: targetWindowTitle,
        }),
      );
      options.timing.mark("player state installed");
      flushPendingBackgroundPlaybackEvents(response.sessionId);
      warmNextLikelyExperimentalSong(acceptedSongIndex);
      options.timing.finish("started");
      return true;
    } catch (error) {
      if (!isLatestBackgroundHandoff(options.handoffToken)) {
        rollbackRequestedPlaybackSong(
          options.handoffToken,
          options.rollbackPlaybackSongId,
        );
        options.timing.finish("stale failure ignored");
        return false;
      }

      if (
        options.preparedPlanRetryCount === 0 &&
        isPreparedPlaybackPlanUnavailableError(error)
      ) {
        invalidatePlaybackPlan(options.cacheKey);
        options.timing.mark("prepared plan evicted; retrying once");
        return startExperimentalPlaybackForSong(songIndex, song, {
          handoffToken: options.handoffToken,
          initialGroupIndex: options.initialGroupIndex,
          initialSeekMs: options.initialSeekMs,
          preparedPlanRetryCount: 1,
          requestedPlaybackSongId: options.requestedPlaybackSongId,
          rollbackPlaybackSongId: options.rollbackPlaybackSongId,
          timing: options.timing,
        });
      }

      const activeSessionIdBeforeFailure = activeBackgroundSessionIdRef.current;
      const hadActiveSession = activeSessionIdBeforeFailure !== null;
      const hadPendingHandoff = isBackgroundHandoffPendingRef.current;
      finishBackgroundHandoff(options.handoffToken);
      const errorMessage = String(error);
      const isInvalidTargetWindow = isTargetWindowInvalidError(errorMessage);
      const logTemplate =
        isInvalidTargetWindow
          ? text.logs.experimentalSavedTargetWindowUnavailable
          : selectedWindow === null && selectedWindowSnapshot !== undefined
            ? text.logs.experimentalRestoredTargetWindowSendFailed
            : text.logs.experimentalPlaybackCommandFailed;

      console.warn("[real-playback] background playback start failed", {
        error,
        profile: compatibilityProfile,
        targetWindowHwnd,
      });
      setLastError(logTemplate);
      appendLog(logTemplate);
      let replayOldActiveSession = true;
      let rollbackHandled = false;
      if (isInvalidTargetWindow) {
        showNotice?.(text.logs.experimentalSavedTargetWindowUnavailableShort);
        const invalidTargetWasSky = handleInvalidTargetSelection(
          hadActiveSession || hadPendingHandoff,
        );
        const failureDecision = getInvalidStartFailureDecision({
          activeSessionExists: hadActiveSession,
          invalidTargetIsSky: invalidTargetWasSky,
        });
        replayOldActiveSession = failureDecision.replayActiveSession;
        if (failureDecision.stopActiveSession) {
          rollbackRequestedPlaybackSong(
            options.handoffToken,
            options.rollbackPlaybackSongId,
          );
          rollbackHandled = true;
          stopExperimentalPlayback({ logStopped: false });
        }
      }
      if (replayOldActiveSession) replayActiveSessionEventsAfterFailedHandoff();
      else pendingBackgroundEventsRef.current.clear();
      if (!rollbackHandled) {
        rollbackRequestedPlaybackSong(
          options.handoffToken,
          options.rollbackPlaybackSongId,
        );
      }
      options.timing.finish("start failed");
      return false;
    }
  }

  function handleExperimentalPlaybackFinished(
    songId: LibrarySongId | null,
    song: Song,
  ) {
    experimentalPlaybackControllerRef.current = null;
    backgroundPlaybackContextRef.current = null;
    activeBackgroundSessionIdRef.current = null;
    setExperimentalPlaybackState("finished");

    const currentLibrarySongs = librarySongsRef.current;
    const songIndex = resolveActivePlaybackSongIndex({
      librarySongs: currentLibrarySongs,
      songId,
    });

    if (songIndex === null) {
      setExperimentalPlaybackState("finished");
      appendLog(text.logs.experimentalPlaybackFinished);
      return;
    }

    const queuedItem =
      playbackModeRef.current === "repeat-one"
        ? null
        : peekNextQueueItemAfterCurrent(songIndex, currentLibrarySongs.length);
    const playbackOrderNextSongIndex =
      queuedItem === null && playbackModeRef.current === "repeat-all"
        ? getPlaybackOrderNextSongIndex({
            currentSongIndex: songIndex,
            isShuffleEnabled: isShuffleEnabledRef.current,
            playbackMode: playbackModeRef.current,
          })
        : null;
    const finishDecision = decidePlaybackFinish({
      allowLibraryFallback: false,
      currentSongIndex: songIndex,
      isShuffleEnabled: isShuffleEnabledRef.current,
      playbackMode: playbackModeRef.current,
      queuedSongIndex: queuedItem?.songIndex ?? playbackOrderNextSongIndex ?? null,
      songCount: currentLibrarySongs.length,
    });

    if (finishDecision.type === "repeat-current") {
      appendLog(
        formatText(text.logs.repeatOneTriggered, { songName: song.name }),
      );
      void startExperimentalPlaybackWithPreflight(songIndex);
      return;
    }

    if (finishDecision.type === "play-next") {
      const nextSong = currentLibrarySongs[finishDecision.nextSongIndex] ?? null;
      const logTemplate =
        queuedItem === null
          ? text.logs.repeatAllTriggered
          : text.logs.queueNextTriggered;

      appendLog(
        formatText(logTemplate, {
          songName: nextSong ? getLibrarySongName(nextSong) : song.name,
        }),
      );
      void startExperimentalPlaybackWithPreflight(
        finishDecision.nextSongIndex,
      ).then((started) => {
        if (!started) {
          return;
        }

        if (queuedItem === null) {
          const songs = librarySongsRef.current;
          const nextSongIndex = resolveActivePlaybackSongIndex({ librarySongs: songs, songId: nextSong?.id ?? null });
          const previousSongIndex = resolveActivePlaybackSongIndex({ librarySongs: songs, songId });
          if (nextSongIndex !== null) startQueuePlayback(nextSongIndex, previousSongIndex);
          return;
        }

        advanceQueuePlayback(queuedItem.id, songId);
      });
      return;
    }

    appendLog(text.logs.experimentalPlaybackFinished);
  }

  function getActiveTargetWindowPlaybackSongId() {
    return activeBackgroundSessionIdRef.current === null
      ? null
      : backgroundPlaybackContextRef.current?.songId ?? null;
  }

  function warmNextLikelyExperimentalSong(currentSongIndex: number) {
    const currentLibrarySongs = librarySongsRef.current;
    const queuedItem =
      playbackModeRef.current === "repeat-one"
        ? null
        : peekNextQueueItemAfterCurrent(currentSongIndex, currentLibrarySongs.length);
    const nextSongIndex =
      queuedItem?.songIndex ??
      getPlaybackOrderNextSongIndex({
        currentSongIndex,
        isShuffleEnabled: isShuffleEnabledRef.current,
        playbackMode: playbackModeRef.current,
      });

    if (nextSongIndex !== null) {
      void prepareExperimentalSong(nextSongIndex);
    }
  }

  function createBackgroundPlaybackController(
    sessionId: number,
  ): PreviewPlaybackController {
    return {
      pause() {
        void pauseBackgroundPlayback(sessionId);
      },
      resume() {
        void resumeBackgroundPlayback(sessionId);
      },
      seekTo(timeMs) {
        void seekBackgroundPlayback(sessionId, timeMs);
      },
      stop() {
        void stopBackgroundPlayback(sessionId);
      },
      updateOptions(nextOptions) {
        void updateBackgroundPlaybackOptions({
          noteIntervalDelayMs: nextOptions.noteIntervalDelayMs,
          playbackSpeed: nextOptions.playbackSpeed,
          sessionId,
        });
      },
    };
  }
  return {
    getActiveTargetWindowPlaybackSongId,
    handleExperimentalPlaybackFinished,
    handleStopAllRealPlayback,
    handleStopExperimentalPlayback,
    handoffTargetAutomaticToManual,
    prepareExperimentalSong,
    startExperimentalPlaybackWithPreflight,
    stopExperimentalPlayback,
  };
}
