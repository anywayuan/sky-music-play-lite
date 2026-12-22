// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ManualUpdateCheckStatus } from "../../hooks/useUpdateCheck";
import type { LanguageCode, UiText } from "../../i18n/uiText";
import {
  applyPlaybackShortcutRecordingOutcome,
  clearPlaybackShortcutNotice,
  getPlaybackShortcutRecordingScope,
  getShortcutRecordingDecision,
  resolvePlaybackShortcutRecordingOutcome,
} from "../../lib/playbackShortcuts";
import type { UpdateCheckFailure } from "../../lib/updateCheck";
import type { AppRuntimeInfo } from "../../lib/tauriApi";
import type { UiScale } from "../../lib/uiScale";
import type { ThemeMode } from "../../lib/themeMode";
import type { KeyMapping, SkyKeyName } from "../../types/keyMapping";
import type {
  PlaybackShortcutAction,
  PlaybackShortcutNotices,
  PlaybackShortcuts,
} from "../../types/playbackShortcuts";
import { AppInfoSettings } from "./AppInfoSettings";
import { ExperimentalInputSettings } from "./ExperimentalInputSettings";
import { KeyMappingSettings } from "./KeyMappingSettings";
import { ShortcutSettings } from "./ShortcutSettings";
import { SystemSettings } from "./SystemSettings";
import type { ExperimentalInputPanelState } from "./settingsTypes";

type SettingsPlaceholderProps = {
  accentColor: string;
  appRuntimeInfo: AppRuntimeInfo | null;
  confirmBeforeExit: boolean;
  isConfirmBeforeExitSaving: boolean;
  experimentalInput: ExperimentalInputPanelState;
  keyMapping: KeyMapping;
  language: LanguageCode;
  listeningSkyKey: SkyKeyName | null;
  listeningShortcutAction: PlaybackShortcutAction | null;
  manualUpdateCheckFailure: UpdateCheckFailure[] | null;
  manualUpdateCheckStatus: ManualUpdateCheckStatus;
  onCheckForUpdates: () => void;
  onOpenReleasesPage: () => void;
  onShortcutNoticeClear: (action?: PlaybackShortcutAction) => void;
  onAccentColorChange: (accentColor: string) => void;
  onAccentColorReset: () => void;
  onUiScaleChange: (uiScale: UiScale) => void;
  uiScale: UiScale;
  onThemeModeChange: (themeMode: ThemeMode) => void;
  themeMode: ThemeMode;
  onKeyMappingListenStart: (skyKey: SkyKeyName) => void;
  onConfirmBeforeExitChange: (confirmBeforeExit: boolean) => void;
  onLanguageChange: (language: LanguageCode) => void;
  onOpenLogDirectory: () => void;
  onPlaybackShortcutsChange: (playbackShortcuts: PlaybackShortcuts) => void;
  onShortcutRecordingEnd: () => Promise<void>;
  onShortcutRecordingUnchanged: (
    action: PlaybackShortcutAction,
  ) => boolean;
  onShortcutRecordingStart: (
    action: PlaybackShortcutAction,
  ) => Promise<boolean>;
  pendingShortcutRecordingAction: PlaybackShortcutAction | null;
  playbackShortcuts: PlaybackShortcuts;
  shortcutNotice: PlaybackShortcutNotices;
  text: UiText["settings"];
  updateAvailableVersion: string | null;
};

export function SettingsPlaceholder({
  accentColor,
  appRuntimeInfo,
  confirmBeforeExit,
  isConfirmBeforeExitSaving,
  experimentalInput,
  keyMapping,
  language,
  listeningSkyKey,
  listeningShortcutAction,
  manualUpdateCheckFailure,
  manualUpdateCheckStatus,
  onCheckForUpdates,
  onOpenReleasesPage,
  onShortcutNoticeClear,
  onAccentColorChange,
  onAccentColorReset,
  onUiScaleChange,
  uiScale,
  onThemeModeChange,
  themeMode,
  onKeyMappingListenStart,
  onConfirmBeforeExitChange,
  onLanguageChange,
  onOpenLogDirectory,
  onPlaybackShortcutsChange,
  onShortcutRecordingEnd,
  onShortcutRecordingUnchanged,
  onShortcutRecordingStart,
  pendingShortcutRecordingAction,
  playbackShortcuts,
  shortcutNotice,
  text,
  updateAvailableVersion,
}: SettingsPlaceholderProps) {
  const [accentColorDraft, setAccentColorDraft] = useState(
    accentColor.toUpperCase(),
  );
  const [shortcutConflictNotices, setShortcutConflictNotices] =
    useState<PlaybackShortcutNotices>({});
  const shortcutBindingRefs = useRef<
    Partial<Record<PlaybackShortcutAction, HTMLButtonElement | null>>
  >({});
  const shortcutRecordingSessionAction =
    listeningShortcutAction ?? pendingShortcutRecordingAction;

  useEffect(() => {
    setAccentColorDraft(accentColor.toUpperCase());
  }, [accentColor]);

  useEffect(() => {
    if (listeningSkyKey !== null) {
      void onShortcutRecordingEnd();
      if (shortcutRecordingSessionAction !== null) {
        setShortcutConflictNotices((current) =>
          clearPlaybackShortcutNotice(
            current,
            shortcutRecordingSessionAction,
          ),
        );
      }
    }
  }, [
    listeningSkyKey,
    onShortcutRecordingEnd,
    shortcutRecordingSessionAction,
  ]);

  useEffect(
    () => () => {
      void onShortcutRecordingEnd();
    },
    [onShortcutRecordingEnd],
  );

  useLayoutEffect(() => {
    if (shortcutRecordingSessionAction === null) {
      return;
    }
    const sessionAction = shortcutRecordingSessionAction;

    function cancelRecording() {
      setShortcutConflictNotices((current) =>
        clearPlaybackShortcutNotice(current, sessionAction),
      );
      void onShortcutRecordingEnd();
    }

    function handlePointerDown(event: PointerEvent) {
      const activeButton = shortcutBindingRefs.current[sessionAction];
      if (
        event.target instanceof Node &&
        activeButton?.contains(event.target)
      ) {
        return;
      }
      cancelRecording();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        cancelRecording();
      }
    }

    function handleFocusIn(event: FocusEvent) {
      const activeButton = shortcutBindingRefs.current[sessionAction];
      if (
        event.target instanceof Node &&
        !activeButton?.contains(event.target)
      ) {
        cancelRecording();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", cancelRecording);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", cancelRecording);
    };
  }, [shortcutRecordingSessionAction, onShortcutRecordingEnd]);

  useEffect(() => {
    if (listeningShortcutAction === null) {
      return;
    }

    const currentAction = listeningShortcutAction;

    function handleShortcutKeyDown(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();

      const recordingOutcome = resolvePlaybackShortcutRecordingOutcome(
        playbackShortcuts,
        currentAction,
        getShortcutRecordingDecision(
          event,
          getPlaybackShortcutRecordingScope(playbackShortcuts, currentAction),
        ),
      );

      if (recordingOutcome.type === "ignore") {
        return;
      }

      if (recordingOutcome.type === "cancel") {
        setShortcutConflictNotices((current) =>
          clearPlaybackShortcutNotice(current, currentAction),
        );
      } else if (recordingOutcome.type === "duplicate") {
        setShortcutConflictNotices((current) => ({
          ...current,
          [currentAction]: text.keyboardShortcutDuplicate,
        }));
      } else if (recordingOutcome.type === "unchanged") {
        onShortcutRecordingUnchanged(currentAction);
        return;
      } else {
        onPlaybackShortcutsChange(
          applyPlaybackShortcutRecordingOutcome(
            playbackShortcuts,
            currentAction,
            recordingOutcome,
          ),
        );
        setShortcutConflictNotices((current) => {
          const remaining = clearPlaybackShortcutNotice(
            current,
            currentAction,
          );
          return recordingOutcome.fellBackToInApp
            ? {
                ...remaining,
                [currentAction]: text.keyboardShortcutUnsafeGlobal,
              }
            : remaining;
        });
      }

      void onShortcutRecordingEnd();
    }

    window.addEventListener("keydown", handleShortcutKeyDown, true);

    return () => {
      window.removeEventListener("keydown", handleShortcutKeyDown, true);
    };
  }, [
    listeningShortcutAction,
    onPlaybackShortcutsChange,
    onShortcutRecordingEnd,
    onShortcutRecordingUnchanged,
    playbackShortcuts,
    text.keyboardShortcutDuplicate,
    text.keyboardShortcutUnsafeGlobal,
  ]);

  return (
    <section className="settings-grid" aria-label={text.aria}>
      <ExperimentalInputSettings
        experimentalInput={experimentalInput}
        text={text}
      />
      <KeyMappingSettings
        keyMapping={keyMapping}
        listeningSkyKey={listeningSkyKey}
        onKeyMappingListenStart={onKeyMappingListenStart}
        onShortcutRecordingEnd={onShortcutRecordingEnd}
        text={text}
      />
      <SystemSettings
        accentColor={accentColor}
        accentColorDraft={accentColorDraft}
        confirmBeforeExit={confirmBeforeExit}
        isConfirmBeforeExitSaving={isConfirmBeforeExitSaving}
        language={language}
        onAccentColorChange={onAccentColorChange}
        onAccentColorDraftChange={setAccentColorDraft}
        onAccentColorReset={onAccentColorReset}
        onConfirmBeforeExitChange={onConfirmBeforeExitChange}
        onLanguageChange={onLanguageChange}
        onUiScaleChange={onUiScaleChange}
        text={text}
        onThemeModeChange={onThemeModeChange}
        themeMode={themeMode}
        uiScale={uiScale}
      />
      <AppInfoSettings
        appRuntimeInfo={appRuntimeInfo}
        manualUpdateCheckFailure={manualUpdateCheckFailure}
        manualUpdateCheckStatus={manualUpdateCheckStatus}
        onCheckForUpdates={onCheckForUpdates}
        onOpenReleasesPage={onOpenReleasesPage}
        onOpenLogDirectory={onOpenLogDirectory}
        text={text}
        updateAvailableVersion={updateAvailableVersion}
      />
      <ShortcutSettings
        listeningShortcutAction={listeningShortcutAction}
        listeningSkyKey={listeningSkyKey}
        onPlaybackShortcutsChange={onPlaybackShortcutsChange}
        onShortcutConflictNoticesChange={setShortcutConflictNotices}
        onShortcutNoticeClear={onShortcutNoticeClear}
        onShortcutRecordingEnd={onShortcutRecordingEnd}
        onShortcutRecordingStart={onShortcutRecordingStart}
        pendingShortcutRecordingAction={pendingShortcutRecordingAction}
        playbackShortcuts={playbackShortcuts}
        shortcutBindingRefs={shortcutBindingRefs}
        shortcutConflictNotices={shortcutConflictNotices}
        shortcutNotice={shortcutNotice}
        text={text}
      />
    </section>
  );
}
