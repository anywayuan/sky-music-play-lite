import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { UiText } from "../../i18n/uiText";
import {
  defaultExperimentalInputEnabled,
  defaultExperimentalInputMode,
  normalizeExperimentalInputPreferences,
  normalizeTargetWindowCompatibilityProfile,
} from "../../lib/experimentalInputPreferences";
import { formatText } from "../../lib/formatText";
import {
  connectionLifecycleKind,
  getInvalidTargetLifecycleDecision,
  isManualTargetSelectionLocked,
  isSkySnapshot,
  isSkyWindow,
  reconcileSkyWindow,
  resolveAvailableTargetWindowForPlayback,
  resolveUnboundSkyMonitorStatus,
  shouldApplyRestoredTargetSnapshot,
  shouldLogLifecycleTransition,
  shouldLogReplacementPlaybackStop,
  shouldPreserveManuallyDetectedSky,
  shouldPreserveReconnectOwnership,
  syncTargetSelectionRefs,
  upsertMonitoredSky,
} from "../../lib/skyWindowLifecycle";
import {
  findSkyWindow,
  listCandidateWindows,
  type SkyWindowMonitorSnapshot,
} from "../../lib/tauriApi";
import type {
  CandidateWindow,
  ExperimentalInputMode,
  TargetWindowCompatibilityProfile,
  TargetWindowMessageMethod,
} from "../../types/experimentalInput";
import type { useForegroundPlayback } from "../useForegroundPlayback";
import type { useManualPlayback } from "../useManualPlayback";
import {
  clampTargetWindowKeyHoldMs,
  candidateWindowToSnapshot,
  getTargetLabelFromSnapshot,
} from "./helpers";
import type { SelectedWindowSnapshot, SkyMonitorStatus } from "./types";

export type WindowLifecycleRefs = {
  activeBackgroundSessionIdRef: MutableRefObject<number | null>;
  appliedMonitorRevisionRef: MutableRefObject<number>;
  awaitingSkyReconnectRef: MutableRefObject<boolean>;
  candidateWindowsRef: MutableRefObject<CandidateWindow[]>;
  experimentalInputEnabledRef: MutableRefObject<boolean>;
  experimentalInputModeRef: MutableRefObject<ExperimentalInputMode>;
  hasAutoRefreshedRestoredWindowRef: MutableRefObject<boolean>;
  isBackgroundHandoffPendingRef: MutableRefObject<boolean>;
  manualDetectedSkyRevisionRef: MutableRefObject<number | null>;
  monitorSnapshotRef: MutableRefObject<SkyWindowMonitorSnapshot>;
  playbackOwnershipTransitionRef: MutableRefObject<boolean>;
  preferencesAppliedRef: MutableRefObject<boolean>;
  selectedWindowHwndRef: MutableRefObject<string | null>;
  selectedWindowSnapshotRef: MutableRefObject<SelectedWindowSnapshot>;
  skyDisconnectLoggedRef: MutableRefObject<boolean>;
  skyPlaybackStopLoggedRef: MutableRefObject<boolean>;
  skyReconnectRevisionRef: MutableRefObject<number | null>;
  targetWindowCompatibilityProfileRef: MutableRefObject<TargetWindowCompatibilityProfile>;
  targetWindowKeyHoldMsRef: MutableRefObject<number>;
  targetWindowMessageMethodRef: MutableRefObject<TargetWindowMessageMethod>;
};

export type WindowLifecycleSetters = {
  setCandidateWindows: Dispatch<SetStateAction<CandidateWindow[]>>;
  setExperimentalInputEnabled: Dispatch<SetStateAction<boolean>>;
  setExperimentalInputMode: Dispatch<SetStateAction<ExperimentalInputMode>>;
  setIsDetectingSkyWindow: Dispatch<SetStateAction<boolean>>;
  setIsRefreshingWindows: Dispatch<SetStateAction<boolean>>;
  setLastError: Dispatch<SetStateAction<string | null>>;
  setSelectedWindowHwnd: Dispatch<SetStateAction<string | null>>;
  setSelectedWindowSnapshot: Dispatch<SetStateAction<SelectedWindowSnapshot>>;
  setSkyMonitorStatus: Dispatch<SetStateAction<SkyMonitorStatus>>;
  setTargetWindowCompatibilityProfile: Dispatch<SetStateAction<TargetWindowCompatibilityProfile>>;
  setTargetWindowKeyHoldMs: Dispatch<SetStateAction<number>>;
  setTargetWindowMessageMethod: Dispatch<SetStateAction<TargetWindowMessageMethod>>;
};

export type WindowLifecycleControllerDeps = {
  appendLog: (message: string) => void;
  showNotice?: (message: string) => void;
  text: UiText;
  experimentalInputMode: ExperimentalInputMode;
  manualPlayback: ReturnType<typeof useManualPlayback>;
  foregroundPlayback: ReturnType<typeof useForegroundPlayback>;
  stopExperimentalPlayback: (options: { logStopped: boolean }) => void;
  cancelPlaybackOwnershipTransition: () => void;
  cancelManualStepHold: () => void;
  refs: WindowLifecycleRefs;
  setters: WindowLifecycleSetters;
};

export function createWindowLifecycleController({
  appendLog,
  showNotice,
  text,
  experimentalInputMode,
  manualPlayback,
  foregroundPlayback,
  stopExperimentalPlayback,
  cancelPlaybackOwnershipTransition,
  cancelManualStepHold,
  refs,
  setters,
}: WindowLifecycleControllerDeps) {
  const {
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
  } = refs;
  const {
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
  } = setters;

  function updateTargetSelection(hwnd: string | null, snapshot: SelectedWindowSnapshot) {
    syncTargetSelectionRefs(
      { hwnd: selectedWindowHwndRef, snapshot: selectedWindowSnapshotRef },
      hwnd,
      snapshot,
    );
    setSelectedWindowHwnd(hwnd);
    setSelectedWindowSnapshot(snapshot);
  }

  function updateTargetSnapshot(snapshot: SelectedWindowSnapshot) {
    selectedWindowSnapshotRef.current = snapshot;
    setSelectedWindowSnapshot(snapshot);
  }

  function clearTargetSelection() { updateTargetSelection(null, undefined); }

  function handleInvalidTargetSelection(hadTargetPlayback: boolean) {
    const lifecycleDecision = getInvalidTargetLifecycleDecision({
      candidateWindows: candidateWindowsRef.current,
      disconnectAlreadyLogged: skyDisconnectLoggedRef.current,
      hadTargetPlayback,
      playbackStopAlreadyLogged: skyPlaybackStopLoggedRef.current,
      selectedWindowHwnd: selectedWindowHwndRef.current,
      selectedWindowSnapshot: selectedWindowSnapshotRef.current,
    });
    clearTargetSelection();
    cancelPlaybackOwnershipTransition();
    if (manualPlayback.getIsTargetWindowEngaged()) {
      manualPlayback.resetForLifecycleChange();
    }
    manualDetectedSkyRevisionRef.current = null;
    if (!lifecycleDecision.enterReconnecting) {
      awaitingSkyReconnectRef.current = false;
      setSkyMonitorStatus(
        experimentalInputEnabledRef.current &&
          experimentalInputModeRef.current === "target-window-message"
          ? "waiting"
          : "inactive",
      );
      return false;
    }

    awaitingSkyReconnectRef.current = true;
    skyReconnectRevisionRef.current = monitorSnapshotRef.current.revision;
    setSkyMonitorStatus("reconnecting");
    if (lifecycleDecision.logDisconnect) {
      appendLog(text.logs.experimentalSkyWindowDisconnected);
      skyDisconnectLoggedRef.current = true;
    }
    if (lifecycleDecision.logPlaybackStop) {
      appendLog(text.logs.experimentalPlaybackStoppedBecauseSkyClosed);
      skyPlaybackStopLoggedRef.current = true;
    }
    return true;
  }

  function isTargetSelectionLocked() {
    return isManualTargetSelectionLocked({
      activeSessionId: activeBackgroundSessionIdRef.current,
      isHandoffPending:
        isBackgroundHandoffPendingRef.current ||
        (experimentalInputModeRef.current === "target-window-message" &&
          playbackOwnershipTransitionRef.current),
      isManualTargetEngaged: manualPlayback.getIsTargetWindowEngaged(),
    });
  }

  function updateCandidateWindows(
    update: CandidateWindow[] | ((current: CandidateWindow[]) => CandidateWindow[]),
  ) {
    const next = typeof update === "function" ? update(candidateWindowsRef.current) : update;
    candidateWindowsRef.current = next;
    setCandidateWindows(next);
    return next;
  }

  function applySkyMonitorSnapshot(snapshot: SkyWindowMonitorSnapshot) {
    if (snapshot.revision < monitorSnapshotRef.current.revision) return;
    monitorSnapshotRef.current = snapshot;
    if (!preferencesAppliedRef.current) return;
    if (
      shouldPreserveReconnectOwnership({
        awaitingReconnect: awaitingSkyReconnectRef.current,
        reconnectRevision: skyReconnectRevisionRef.current,
        snapshotRevision: snapshot.revision,
      })
    ) {
      setSkyMonitorStatus("reconnecting");
      return;
    }
    if (
      shouldPreserveManuallyDetectedSky({
        manualDetectionRevision: manualDetectedSkyRevisionRef.current,
        monitor: snapshot,
      })
    ) {
      appliedMonitorRevisionRef.current = Math.max(
        appliedMonitorRevisionRef.current,
        snapshot.revision,
      );
      setSkyMonitorStatus("connected");
      return;
    }
    if (
      manualDetectedSkyRevisionRef.current !== null &&
      snapshot.revision > manualDetectedSkyRevisionRef.current
    ) {
      manualDetectedSkyRevisionRef.current = null;
    }
    const decision = reconcileSkyWindow({
      appliedRevision: appliedMonitorRevisionRef.current,
      candidateWindows: candidateWindowsRef.current,
      experimentalInputEnabled: experimentalInputEnabledRef.current,
      experimentalInputMode: experimentalInputModeRef.current,
      monitor: snapshot,
      selectedWindowHwnd: selectedWindowHwndRef.current,
      selectedWindowSnapshot: selectedWindowSnapshotRef.current,
    });
    if (decision.ignored) return;
    const previousRevision = appliedMonitorRevisionRef.current;
    appliedMonitorRevisionRef.current = snapshot.revision;
    updateCandidateWindows(decision.candidateWindows);
    const hadTargetPlayback =
      activeBackgroundSessionIdRef.current !== null ||
      isBackgroundHandoffPendingRef.current ||
      (experimentalInputModeRef.current === "target-window-message" &&
        playbackOwnershipTransitionRef.current) ||
      manualPlayback.getIsTargetWindowEngaged();
    if (decision.stopTargetPlayback) {
      cancelPlaybackOwnershipTransition();
      stopExperimentalPlayback({ logStopped: false });
    }
    if (
      decision.stopTargetPlayback &&
      manualPlayback.getIsTargetWindowEngaged()
    ) {
      manualPlayback.resetForLifecycleChange();
    }
    if (
      decision.bindWindow !== null &&
      shouldLogReplacementPlaybackStop({
        hadTargetPlayback,
        playbackStopAlreadyLogged: skyPlaybackStopLoggedRef.current,
        stopTargetPlayback: decision.stopTargetPlayback,
      })
    ) {
      appendLog(text.logs.experimentalPlaybackStoppedBecauseSkyClosed);
      skyPlaybackStopLoggedRef.current = true;
    }
    if (decision.clear) {
      clearTargetSelection();
      awaitingSkyReconnectRef.current = true;
      skyReconnectRevisionRef.current = snapshot.revision;
      setSkyMonitorStatus("reconnecting");
      if (
        shouldLogLifecycleTransition(snapshot.revision, previousRevision) &&
        !skyDisconnectLoggedRef.current
      ) {
        appendLog(text.logs.experimentalSkyWindowDisconnected);
        skyDisconnectLoggedRef.current = true;
      }
      if (hadTargetPlayback && !skyPlaybackStopLoggedRef.current) {
        appendLog(text.logs.experimentalPlaybackStoppedBecauseSkyClosed);
        skyPlaybackStopLoggedRef.current = true;
      }
    } else if (decision.bindWindow) {
      const isReconnect =
        awaitingSkyReconnectRef.current ||
        (decision.stopTargetPlayback &&
          isSkySnapshot(selectedWindowSnapshotRef.current));
      updateTargetSelection(decision.bindWindow.hwnd, candidateWindowToSnapshot(decision.bindWindow));
      awaitingSkyReconnectRef.current = false;
      skyReconnectRevisionRef.current = null;
      setSkyMonitorStatus("connected");
      if (shouldLogLifecycleTransition(snapshot.revision, previousRevision)) {
        appendLog(connectionLifecycleKind(isReconnect) === "reconnected" ? text.logs.experimentalSkyWindowReconnected : text.logs.experimentalSkyWindowConnected);
      }
      skyDisconnectLoggedRef.current = false;
      skyPlaybackStopLoggedRef.current = false;
    } else if (selectedWindowHwndRef.current !== null && !isSkySnapshot(selectedWindowSnapshotRef.current)) { awaitingSkyReconnectRef.current = false; setSkyMonitorStatus("manual-target"); }
    else setSkyMonitorStatus(resolveUnboundSkyMonitorStatus({
      awaitingReconnect: awaitingSkyReconnectRef.current,
      experimentalInputEnabled: experimentalInputEnabledRef.current,
      experimentalInputMode: experimentalInputModeRef.current,
    }));
  }

  async function handleRefreshWindows() {
    setIsRefreshingWindows(true);
    setLastError(null);

    try {
      const windows = await listCandidateWindows();
      const currentWindows = updateCandidateWindows(upsertMonitoredSky(windows, monitorSnapshotRef.current.window));
      const refreshedSelectedWindow = currentWindows.find(
        (window) => window.hwnd === selectedWindowHwndRef.current,
      );

      if (refreshedSelectedWindow) {
        updateTargetSnapshot(candidateWindowToSnapshot(refreshedSelectedWindow));
      } else if (selectedWindowHwndRef.current !== null) {
        appendLog(
          formatText(text.logs.experimentalRestoredTargetWindowMissing, {
            target: getTargetLabelFromSnapshot(
              selectedWindowSnapshotRef.current,
              selectedWindowHwndRef.current,
            ),
          }),
        );
      }
      appendLog(
        formatText(text.logs.experimentalWindowListRefreshed, {
          count: currentWindows.length,
        }),
      );
    } catch (error) {
      const errorMessage = String(error);
      setLastError(errorMessage);
      appendLog(
        formatText(text.logs.experimentalWindowListFailed, {
          error: errorMessage,
        }),
      );
    } finally {
      setIsRefreshingWindows(false);
    }
  }

  async function handleDetectSkyWindow() {
    if (isTargetSelectionLocked()) return;
    setIsDetectingSkyWindow(true);
    setLastError(null);

    try {
      const skyWindow = await findSkyWindow();

      if (isTargetSelectionLocked()) return;

      if (skyWindow === null) {
        appendLog(text.logs.experimentalSkyWindowNotFound);
        return;
      }

      updateCandidateWindows((currentWindows) => upsertMonitoredSky(currentWindows, skyWindow));
      updateTargetSelection(skyWindow.hwnd, candidateWindowToSnapshot(skyWindow));
      awaitingSkyReconnectRef.current = false;
      skyReconnectRevisionRef.current = null;
      skyDisconnectLoggedRef.current = false;
      skyPlaybackStopLoggedRef.current = false;
      manualDetectedSkyRevisionRef.current = monitorSnapshotRef.current.revision;
      setSkyMonitorStatus("connected");
      appendLog(
        formatText(text.logs.experimentalSkyWindowDetected, {
          title: skyWindow.title || skyWindow.class_name,
        }),
      );
    } catch (error) {
      const errorMessage = String(error);
      setLastError(errorMessage);
      appendLog(
        formatText(text.logs.experimentalSkyWindowFailed, {
          error: errorMessage,
        }),
      );
    } finally {
      setIsDetectingSkyWindow(false);
    }
  }

  async function ensureTargetWindowAvailableForPlayback() {
    if (
      !experimentalInputEnabledRef.current ||
      experimentalInputModeRef.current !== "target-window-message"
    ) {
      return null;
    }

    if (selectedWindowHwndRef.current === null || isSkySnapshot(selectedWindowSnapshotRef.current)) {
      applySkyMonitorSnapshot(monitorSnapshotRef.current);
      if (selectedWindowHwndRef.current !== null) {
        return selectedWindowHwndRef.current;
      }
    }

    setLastError(null);

    try {
      const windows = await listCandidateWindows();
      const availableWindows = upsertMonitoredSky(
        windows,
        monitorSnapshotRef.current.window,
      );
      updateCandidateWindows(availableWindows);

      const refreshedSelectedWindow = resolveAvailableTargetWindowForPlayback({
        candidateWindows: availableWindows,
        selectedWindowHwnd: selectedWindowHwndRef.current,
      });

      if (refreshedSelectedWindow) {
        if (selectedWindowHwndRef.current === null) {
          updateTargetSelection(
            refreshedSelectedWindow.hwnd,
            candidateWindowToSnapshot(refreshedSelectedWindow),
          );
        } else {
          updateTargetSnapshot(candidateWindowToSnapshot(refreshedSelectedWindow));
        }
        return refreshedSelectedWindow.hwnd;
      }

      appendLog(text.logs.experimentalSavedTargetWindowUnavailable);
      showNotice?.(text.logs.experimentalSavedTargetWindowUnavailableShort);
      clearTargetSelection();
      return null;
    } catch (error) {
      const errorMessage = String(error instanceof Error ? error.message : error);
      const message = formatText(text.logs.experimentalWindowListFailed, {
        error: errorMessage,
      });

      setLastError(errorMessage);
      appendLog(message);
      showNotice?.(message);
      return null;
    }
  }

  function handleExperimentalInputEnabledChange(enabled: boolean) {
    if (!enabled) {
      cancelManualStepHold();
      cancelPlaybackOwnershipTransition();
      manualPlayback.resetForLifecycleChange();
      stopExperimentalPlayback({ logStopped: false });
      foregroundPlayback.handleStopForegroundPlayback();
    }

    experimentalInputEnabledRef.current = enabled;
    setExperimentalInputEnabled(enabled);
    queueMicrotask(() => applySkyMonitorSnapshot(monitorSnapshotRef.current));
    appendLog(
      enabled
        ? text.logs.experimentalInputEnabled
        : text.logs.experimentalInputDisabled,
    );
  }

  function handleExperimentalInputModeChange(mode: ExperimentalInputMode) {
    if (mode === experimentalInputMode) {
      return;
    }

    cancelManualStepHold();
    cancelPlaybackOwnershipTransition();

    stopExperimentalPlayback({ logStopped: false });
    foregroundPlayback.handleStopForegroundPlayback();
    manualPlayback.resetForLifecycleChange();

    if (mode === "target-window-message") {
      const normalizedProfile = normalizeTargetWindowCompatibilityProfile(
        targetWindowCompatibilityProfileRef.current,
      );

      targetWindowMessageMethodRef.current = "post-message";
      targetWindowCompatibilityProfileRef.current = normalizedProfile;
      setTargetWindowMessageMethod("post-message");
      setTargetWindowCompatibilityProfile(normalizedProfile);
    }

    experimentalInputModeRef.current = mode;
    setExperimentalInputMode(mode);
    queueMicrotask(() => applySkyMonitorSnapshot(monitorSnapshotRef.current));
    appendLog(
      formatText(text.logs.experimentalInputModeSelected, {
        mode:
          mode === "foreground"
            ? text.settings.experimentalForegroundMode
            : text.settings.experimentalTargetWindowMode,
      }),
    );
  }

  function handleTargetWindowCompatibilityProfileChange(
    profile: TargetWindowCompatibilityProfile,
  ) {
    const normalizedProfile = normalizeTargetWindowCompatibilityProfile(profile);

    if (normalizedProfile === targetWindowCompatibilityProfileRef.current) {
      return;
    }

    targetWindowCompatibilityProfileRef.current = normalizedProfile;
    setTargetWindowCompatibilityProfile(normalizedProfile);
    appendLog(
      formatText(text.logs.experimentalTargetWindowProfileSelected, {
        profile:
          text.settings.experimentalTargetWindowCompatibilityProfiles[
            normalizedProfile
          ],
      }),
    );
  }

  function handleSelectedWindowChange(hwnd: string) {
    if (isTargetSelectionLocked()) return;
    const candidateWindow = candidateWindowsRef.current.find(
      (window) => window.hwnd === hwnd,
    );

    updateTargetSelection(hwnd,
      candidateWindow
        ? candidateWindowToSnapshot(candidateWindow)
        : hwnd === selectedWindowHwndRef.current
          ? selectedWindowSnapshotRef.current
          : undefined,
    );
    awaitingSkyReconnectRef.current = false;
    skyReconnectRevisionRef.current = null;
    manualDetectedSkyRevisionRef.current = null;
    skyDisconnectLoggedRef.current = false;
    skyPlaybackStopLoggedRef.current = false;
    setSkyMonitorStatus(isSkyWindow(candidateWindow) ? "connected" : "manual-target");
  }

  function applyExperimentalInputPreferences(
    preferences:
      | {
          experimentalInputEnabled: boolean;
          experimentalInputMode: ExperimentalInputMode;
          selectedWindowHwnd: string | null;
          selectedWindowSnapshot?: SelectedWindowSnapshot;
          targetWindowCompatibilityProfile: TargetWindowCompatibilityProfile;
          targetWindowKeyHoldMs: number;
          targetWindowMessageMethod: TargetWindowMessageMethod;
        }
      | undefined,
  ) {
    manualDetectedSkyRevisionRef.current = null;
    awaitingSkyReconnectRef.current = false;
    skyReconnectRevisionRef.current = null;
    skyDisconnectLoggedRef.current = false;
    skyPlaybackStopLoggedRef.current = false;
    if (!preferences) {
      preferencesAppliedRef.current = true;
      experimentalInputEnabledRef.current = defaultExperimentalInputEnabled;
      experimentalInputModeRef.current = defaultExperimentalInputMode;
      setExperimentalInputEnabled(defaultExperimentalInputEnabled);
      clearTargetSelection();
      queueMicrotask(() => applySkyMonitorSnapshot(monitorSnapshotRef.current));
      return;
    }

    const normalizedPreferences =
      normalizeExperimentalInputPreferences(preferences);

    const clampedKeyHoldMs = clampTargetWindowKeyHoldMs(
      normalizedPreferences.targetWindowKeyHoldMs,
    );

    targetWindowMessageMethodRef.current =
      normalizedPreferences.targetWindowMessageMethod;
    targetWindowCompatibilityProfileRef.current =
      normalizedPreferences.targetWindowCompatibilityProfile;
    targetWindowKeyHoldMsRef.current = clampedKeyHoldMs;
    preferencesAppliedRef.current = true;
    experimentalInputEnabledRef.current = normalizedPreferences.experimentalInputEnabled;
    experimentalInputModeRef.current = normalizedPreferences.experimentalInputMode;
    setExperimentalInputEnabled(normalizedPreferences.experimentalInputEnabled);
    updateTargetSelection(normalizedPreferences.selectedWindowHwnd, normalizedPreferences.selectedWindowSnapshot);
    setExperimentalInputMode(normalizedPreferences.experimentalInputMode);
    setTargetWindowMessageMethod(normalizedPreferences.targetWindowMessageMethod);
    setTargetWindowCompatibilityProfile(
      normalizedPreferences.targetWindowCompatibilityProfile,
    );
    setTargetWindowKeyHoldMs(clampedKeyHoldMs);
    queueMicrotask(() => applySkyMonitorSnapshot(monitorSnapshotRef.current));
    appendLog(text.logs.experimentalInputPreferencesRestored);

    if (normalizedPreferences.selectedWindowHwnd !== null) {
      appendLog(
        formatText(text.logs.experimentalRestoredTargetWindow, {
          target: getTargetLabelFromSnapshot(
            normalizedPreferences.selectedWindowSnapshot,
            normalizedPreferences.selectedWindowHwnd,
          ),
        }),
      );

      if (!hasAutoRefreshedRestoredWindowRef.current) {
        hasAutoRefreshedRestoredWindowRef.current = true;
        void refreshCandidateWindowsForRestoredTarget(
          normalizedPreferences.selectedWindowHwnd,
        );
      }
    }
  }

  async function refreshCandidateWindowsForRestoredTarget(
    restoredHwnd: string,
  ) {
    try {
      const windows = await listCandidateWindows();
      const currentWindows = updateCandidateWindows(
        upsertMonitoredSky(windows, monitorSnapshotRef.current.window),
      );

      const restoredWindow = currentWindows.find(
        (window) => window.hwnd === restoredHwnd,
      );

      if (
        restoredWindow &&
        shouldApplyRestoredTargetSnapshot(
          selectedWindowHwndRef.current,
          restoredHwnd,
        )
      ) {
        updateTargetSnapshot(candidateWindowToSnapshot(restoredWindow));
      }
    } catch (error) {
      appendLog(
        formatText(text.logs.experimentalWindowListFailed, {
          error: String(error instanceof Error ? error.message : error),
        }),
      );
    }
  }
  return {
    applyExperimentalInputPreferences,
    applySkyMonitorSnapshot,
    ensureTargetWindowAvailableForPlayback,
    handleDetectSkyWindow,
    handleExperimentalInputEnabledChange,
    handleExperimentalInputModeChange,
    handleInvalidTargetSelection,
    handleRefreshWindows,
    handleSelectedWindowChange,
    handleTargetWindowCompatibilityProfileChange,
  };
}
