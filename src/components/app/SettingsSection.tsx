// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { useAccentColor } from "../../hooks/useAccentColor";
import type { useAppFileLogger } from "../../hooks/useAppFileLogger";
import type { useExperimentalInput } from "../../hooks/useExperimentalInput";
import type { useKeyMapping } from "../../hooks/useKeyMapping";
import type { usePlaybackShortcuts } from "../../hooks/usePlaybackShortcuts";
import type { useThemeMode } from "../../hooks/useThemeMode";
import type { useUiScale } from "../../hooks/useUiScale";
import type { useUpdateCheck } from "../../hooks/useUpdateCheck";
import type { LanguageCode } from "../../i18n/uiText";
import { SettingsPlaceholder } from "../SettingsPanel";

type SettingsSectionProps = {
  accentColor: ReturnType<typeof useAccentColor>;
  appFileLogger: ReturnType<typeof useAppFileLogger>;
  confirmBeforeExit: boolean;
  experimentalInput: ReturnType<typeof useExperimentalInput>;
  isConfirmBeforeExitSaving: boolean;
  keyMappingController: ReturnType<typeof useKeyMapping>;
  language: LanguageCode;
  onConfirmBeforeExitChange: (nextConfirmBeforeExit: boolean) => void;
  onLanguageChange: (language: LanguageCode) => void;
  playbackShortcutsController: ReturnType<typeof usePlaybackShortcuts>;
  text: UiText["settings"];
  themeMode: ReturnType<typeof useThemeMode>;
  uiScale: ReturnType<typeof useUiScale>;
  updateCheck: ReturnType<typeof useUpdateCheck>;
};

export function SettingsSection({
  accentColor,
  appFileLogger,
  confirmBeforeExit,
  experimentalInput,
  isConfirmBeforeExitSaving,
  keyMappingController,
  language,
  onConfirmBeforeExitChange,
  onLanguageChange,
  playbackShortcutsController,
  text,
  themeMode,
  uiScale,
  updateCheck,
}: SettingsSectionProps) {
  return (
    <SettingsPlaceholder
      accentColor={accentColor.accentColor}
      confirmBeforeExit={confirmBeforeExit}
      isConfirmBeforeExitSaving={isConfirmBeforeExitSaving}
      experimentalInput={{
        candidateWindows: experimentalInput.candidateWindows,
        experimentalInputEnabled: experimentalInput.experimentalInputEnabled,
        experimentalPlaybackProgress:
          experimentalInput.experimentalPlaybackProgress,
        isDetectingSkyWindow: experimentalInput.isDetectingSkyWindow,
        isExperimentalPlaybackRunning:
          experimentalInput.isExperimentalPlaybackRunning,
        isTargetWindowSelectionLocked:
          experimentalInput.isTargetWindowSelectionLocked,
        isRefreshingWindows: experimentalInput.isRefreshingWindows,
        lastError: experimentalInput.lastError,
        skyMonitorStatus: experimentalInput.skyMonitorStatus,
        onDetectSkyWindow: experimentalInput.handleDetectSkyWindow,
        onExperimentalInputEnabledChange:
          experimentalInput.setExperimentalInputEnabled,
        onExperimentalInputModeChange:
          experimentalInput.handleExperimentalInputModeChange,
        onRefreshWindows: experimentalInput.handleRefreshWindows,
        onSelectedWindowChange: experimentalInput.setSelectedWindowHwnd,
        onTargetWindowCompatibilityProfileChange:
          experimentalInput.setTargetWindowCompatibilityProfile,
        selectedWindowHwnd: experimentalInput.selectedWindowHwnd,
        selectedWindowSnapshot: experimentalInput.selectedWindowSnapshot,
        targetWindowCompatibilityProfile:
          experimentalInput.targetWindowCompatibilityProfile,
        experimentalInputMode: experimentalInput.experimentalInputMode,
        foregroundCountdown: experimentalInput.foregroundCountdown,
        foregroundPlaybackState: experimentalInput.foregroundPlaybackState,
      }}
      keyMapping={keyMappingController.keyMapping}
      language={language}
      listeningSkyKey={keyMappingController.listeningSkyKey}
      listeningShortcutAction={playbackShortcutsController.recordingAction}
      manualUpdateCheckFailure={updateCheck.manualUpdateCheckFailure}
      manualUpdateCheckStatus={updateCheck.manualUpdateCheckStatus}
      onCheckForUpdates={() => void updateCheck.checkForUpdates()}
      onOpenReleasesPage={() => void updateCheck.openReleasesPage()}
      onKeyMappingListenStart={keyMappingController.handleStartKeyMappingListen}
      onConfirmBeforeExitChange={onConfirmBeforeExitChange}
      onAccentColorChange={accentColor.setAccentColor}
      onAccentColorReset={accentColor.resetAccentColor}
      onUiScaleChange={uiScale.setUiScale}
      uiScale={uiScale.uiScale}
      onThemeModeChange={themeMode.setThemeMode}
      themeMode={themeMode.themeMode}
      onLanguageChange={onLanguageChange}
      appRuntimeInfo={appFileLogger.runtimeInfo}
      onOpenLogDirectory={appFileLogger.openLogDirectory}
      onPlaybackShortcutsChange={(nextShortcuts) => {
        playbackShortcutsController.setPlaybackShortcuts(nextShortcuts);
      }}
      onShortcutNoticeClear={playbackShortcutsController.clearShortcutNotice}
      onShortcutRecordingEnd={playbackShortcutsController.endShortcutRecording}
      onShortcutRecordingUnchanged={
        playbackShortcutsController.completeShortcutRecordingAsUnchanged
      }
      onShortcutRecordingStart={
        playbackShortcutsController.beginShortcutRecording
      }
      pendingShortcutRecordingAction={
        playbackShortcutsController.pendingRecordingAction
      }
      playbackShortcuts={playbackShortcutsController.playbackShortcuts}
      shortcutNotice={playbackShortcutsController.shortcutNotice}
      text={text}
      updateAvailableVersion={updateCheck.updateInfo?.latestVersion ?? null}
    />
  );
}
