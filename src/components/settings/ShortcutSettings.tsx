// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { Dispatch, SetStateAction } from "react";
import type { UiText } from "../../i18n/uiText";
import {
  clearManualPlaybackShortcut,
  clearPlaybackShortcutNotice,
  formatPlaybackShortcut,
  getPlaybackShortcutNotice,
  getPlaybackShortcutRecordingScope,
  isUnsafeGlobalPlaybackShortcut,
} from "../../lib/playbackShortcuts";
import type { SkyKeyName } from "../../types/keyMapping";
import {
  defaultPlaybackShortcuts,
  playbackShortcutActions,
  type PlaybackShortcutAction,
  type PlaybackShortcutNotices,
  type PlaybackShortcuts,
} from "../../types/playbackShortcuts";
import { PanelHeader } from "../PanelHeader";
import type { ShortcutBindingRefs } from "./settingsTypes";

type ShortcutSettingsProps = {
  listeningShortcutAction: PlaybackShortcutAction | null;
  listeningSkyKey: SkyKeyName | null;
  onPlaybackShortcutsChange: (playbackShortcuts: PlaybackShortcuts) => void;
  onShortcutConflictNoticesChange: Dispatch<SetStateAction<PlaybackShortcutNotices>>;
  onShortcutNoticeClear: (action?: PlaybackShortcutAction) => void;
  onShortcutRecordingEnd: () => Promise<void>;
  onShortcutRecordingStart: (
    action: PlaybackShortcutAction,
  ) => Promise<boolean>;
  pendingShortcutRecordingAction: PlaybackShortcutAction | null;
  playbackShortcuts: PlaybackShortcuts;
  shortcutBindingRefs: ShortcutBindingRefs;
  shortcutConflictNotices: PlaybackShortcutNotices;
  shortcutNotice: PlaybackShortcutNotices;
  text: UiText["settings"];
};

export function ShortcutSettings({
  listeningShortcutAction,
  listeningSkyKey,
  onPlaybackShortcutsChange,
  onShortcutConflictNoticesChange,
  onShortcutNoticeClear,
  onShortcutRecordingEnd,
  onShortcutRecordingStart,
  pendingShortcutRecordingAction,
  playbackShortcuts,
  shortcutBindingRefs,
  shortcutConflictNotices,
  shortcutNotice,
  text,
}: ShortcutSettingsProps) {
  return (
    <article className="panel settings-panel settings-shortcuts-panel">
      <PanelHeader
        id="settings-shortcuts-title"
        title={text.keyboardShortcutsTitle}
      />
      <p className="shortcut-warning">{text.keyboardShortcutWarning}</p>
      <div className="setting-placeholder-list">
        {playbackShortcutActions.map((action) => {
          const binding = playbackShortcuts[action];
          const shortcutScope = getPlaybackShortcutRecordingScope(
            playbackShortcuts,
            action,
          );
          const isUnbound = binding === null;
          const isListening = listeningShortcutAction === action;
          const isPending = pendingShortcutRecordingAction === action;
          const isDisabled =
            listeningSkyKey !== null ||
            (pendingShortcutRecordingAction !== null && !isPending);
          const rowShortcutNotice = getPlaybackShortcutNotice(
            action,
            shortcutConflictNotices,
            shortcutNotice,
          );

          return (
            <div className="shortcut-setting-item" key={action}>
              <div className="setting-row">
                <div className="shortcut-action-label">
                  <span>{text.keyboardShortcutActions[action]}</span>
                  <button
                    type="button"
                    disabled={isUnbound || isListening || isDisabled}
                    aria-pressed={shortcutScope === "global"}
                    aria-label={
                      shortcutScope === "global"
                        ? text.keyboardShortcutScopes.inApp
                        : text.keyboardShortcutScopes.global
                    }
                    title={
                      shortcutScope === "global"
                        ? text.keyboardShortcutScopes.inApp
                        : text.keyboardShortcutScopes.global
                    }
                    onClick={() => {
                      if (binding === null) return;
                      onShortcutNoticeClear(action);
                      const isRequestingUnsafeGlobal =
                        binding.scope === "in-app" &&
                        isUnsafeGlobalPlaybackShortcut(binding);
                      onPlaybackShortcutsChange({
                        ...playbackShortcuts,
                        [action]: {
                          ...binding,
                          scope:
                            binding.scope === "global" ||
                            isRequestingUnsafeGlobal
                              ? "in-app"
                              : "global",
                        },
                      });
                      onShortcutConflictNoticesChange((current) => {
                        const remaining = clearPlaybackShortcutNotice(
                          current,
                          action,
                        );
                        return isRequestingUnsafeGlobal
                          ? {
                              ...remaining,
                              [action]: text.keyboardShortcutUnsafeGlobal,
                            }
                          : remaining;
                      });
                    }}
                    className={`shortcut-scope-badge ${
                      shortcutScope === "global"
                        ? "is-global"
                        : "is-in-app"
                    }`}
                  >
                    {
                      text.keyboardShortcutScopes[
                        shortcutScope === "global"
                          ? "global"
                          : "inApp"
                      ]
                    }
                  </button>
                </div>
                <div className="shortcut-binding-actions">
                  <button
                    ref={(element) => {
                      shortcutBindingRefs.current[action] = element;
                    }}
                    className={`shortcut-binding-button${
                      isListening ? " is-listening" : ""
                    }`}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      onShortcutNoticeClear(action);
                      onShortcutConflictNoticesChange((current) =>
                        clearPlaybackShortcutNotice(current, action),
                      );
                      void onShortcutRecordingStart(action);
                    }}
                  >
                    {isListening
                      ? text.keyboardShortcutListening
                      : binding === null
                        ? text.keyboardShortcutNotSet
                        : formatPlaybackShortcut(binding)}
                  </button>
                  {action === "manualStep" && binding !== null ? (
                    <button
                      className="shortcut-reset-button"
                      type="button"
                      disabled={isListening || isDisabled}
                      onClick={() => {
                        onShortcutNoticeClear(action);
                        onShortcutConflictNoticesChange((current) =>
                          clearPlaybackShortcutNotice(current, action),
                        );
                        onPlaybackShortcutsChange(
                          clearManualPlaybackShortcut(playbackShortcuts),
                        );
                      }}
                    >
                      {text.keyboardShortcutClear}
                    </button>
                  ) : null}
                </div>
              </div>
              {rowShortcutNotice ? (
                <p className="shortcut-inline-notice" aria-live="polite">
                  {rowShortcutNotice}
                </p>
              ) : null}
            </div>
          );
        })}
        {listeningSkyKey !== null ? (
          <p className="shortcut-helper-note">
            {text.keyboardShortcutMappingActive}
          </p>
        ) : null}
        <div className="setting-row">
          <span>{text.keyboardShortcutResetLabel}</span>
          <button
            className="shortcut-reset-button"
            type="button"
            onClick={() => {
              onShortcutNoticeClear();
              onPlaybackShortcutsChange(defaultPlaybackShortcuts);
              void onShortcutRecordingEnd();
              onShortcutConflictNoticesChange({});
            }}
          >
            {text.keyboardShortcutReset}
          </button>
        </div>
      </div>
    </article>
  );
}
