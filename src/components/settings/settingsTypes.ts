// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { PreviewPlaybackProgress } from "../../lib/playbackScheduler";
import type {
  CandidateWindow,
  ExperimentalInputMode,
  ForegroundPlaybackState,
  TargetWindowCompatibilityProfile,
} from "../../types/experimentalInput";
import type { PlaybackShortcutAction } from "../../types/playbackShortcuts";

export type ExperimentalInputPanelState = {
  candidateWindows: CandidateWindow[];
  experimentalInputEnabled: boolean;
  experimentalInputMode: ExperimentalInputMode;
  experimentalPlaybackProgress: PreviewPlaybackProgress;
  foregroundCountdown: number | null;
  foregroundPlaybackState: ForegroundPlaybackState;
  isDetectingSkyWindow: boolean;
  isExperimentalPlaybackRunning: boolean;
  isTargetWindowSelectionLocked: boolean;
  isRefreshingWindows: boolean;
  lastError: string | null;
  skyMonitorStatus: "inactive" | "waiting" | "connected" | "reconnecting" | "manual-target";
  onDetectSkyWindow: () => void;
  onExperimentalInputEnabledChange: (enabled: boolean) => void;
  onExperimentalInputModeChange: (mode: ExperimentalInputMode) => void;
  onRefreshWindows: () => void;
  onSelectedWindowChange: (hwnd: string) => void;
  onTargetWindowCompatibilityProfileChange: (
    profile: TargetWindowCompatibilityProfile,
  ) => void;
  selectedWindowHwnd: string | null;
  selectedWindowSnapshot:
    | {
        className: string;
        hwnd: string;
        processName?: string;
        title: string;
      }
    | undefined;
  targetWindowCompatibilityProfile: TargetWindowCompatibilityProfile;
};

export type ShortcutBindingRefs = {
  current: Partial<Record<PlaybackShortcutAction, HTMLButtonElement | null>>;
};
