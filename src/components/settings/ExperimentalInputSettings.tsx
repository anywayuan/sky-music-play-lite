// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { TargetWindowCompatibilityProfile } from "../../types/experimentalInput";
import { PanelHeader } from "../PanelHeader";
import type { ExperimentalInputPanelState } from "./settingsTypes";

type ExperimentalInputSettingsProps = {
  experimentalInput: ExperimentalInputPanelState;
  text: UiText["settings"];
};

export function ExperimentalInputSettings({
  experimentalInput,
  text,
}: ExperimentalInputSettingsProps) {
  const experimentalPlaybackPercent = Math.round(
    experimentalInput.experimentalPlaybackProgress.percent,
  );
  const restoredSelectedWindow =
    experimentalInput.selectedWindowHwnd !== null &&
    !experimentalInput.candidateWindows.some(
      (window) => window.hwnd === experimentalInput.selectedWindowHwnd,
    )
      ? {
          hwnd: experimentalInput.selectedWindowHwnd,
          label: getRestoredTargetLabel(
            experimentalInput.selectedWindowSnapshot,
            experimentalInput.selectedWindowHwnd,
            text,
          ),
        }
      : null;
  const selectedWindowIsAvailable =
    experimentalInput.selectedWindowHwnd !== null &&
    experimentalInput.candidateWindows.some(
      (window) => window.hwnd === experimentalInput.selectedWindowHwnd,
    );

  return (
    <article className="panel settings-panel experimental-input-panel">
      <PanelHeader
        id="settings-experimental-input-title"
        title={text.experimentalInputTitle}
        description={text.experimentalInputDescription}
      />
      <div className="setting-row">
        <span>{text.experimentalInputEnable}</span>
        <button
          className={`experimental-toggle${
            experimentalInput.experimentalInputEnabled ? " is-on" : ""
          }`}
          type="button"
          aria-pressed={experimentalInput.experimentalInputEnabled}
          onClick={() =>
            experimentalInput.onExperimentalInputEnabledChange(
              !experimentalInput.experimentalInputEnabled,
            )
          }
        >
          <span className="visually-hidden">
            {text.experimentalInputEnable}
          </span>
        </button>
      </div>
      <p className="experimental-setting-description">
        {experimentalInput.experimentalInputEnabled
          ? text.experimentalInputOnDescription
          : text.experimentalInputOffDescription}
      </p>
      {experimentalInput.experimentalInputEnabled ? (
        <>
          <p className="experimental-warning">
            {text.experimentalInputWarning}
          </p>
          <div className="setting-row">
            <span>{text.experimentalPlaybackMethod}</span>
          </div>
          <div className="experimental-mode-options">
            <button
              className={`experimental-mode-card${
                experimentalInput.experimentalInputMode ===
                "target-window-message"
                  ? " is-selected"
                  : ""
              }`}
              type="button"
              aria-pressed={
                experimentalInput.experimentalInputMode ===
                "target-window-message"
              }
              onClick={() =>
                experimentalInput.onExperimentalInputModeChange(
                  "target-window-message",
                )
              }
            >
              <strong>{text.experimentalTargetWindowMode}</strong>
              <span>{text.experimentalTargetWindowModeDescription}</span>
            </button>
            <button
              className={`experimental-mode-card${
                experimentalInput.experimentalInputMode === "foreground"
                  ? " is-selected"
                  : ""
              }`}
              type="button"
              aria-pressed={
                experimentalInput.experimentalInputMode === "foreground"
              }
              onClick={() =>
                experimentalInput.onExperimentalInputModeChange("foreground")
              }
            >
              <strong>{text.experimentalForegroundMode}</strong>
              <span>{text.experimentalForegroundModeDescription}</span>
            </button>
          </div>
          {experimentalInput.experimentalInputMode ===
          "target-window-message" ? (
            <>
              <p className="experimental-setting-description">
                {text.experimentalTargetWindowModeHelp}
              </p>
              <p className="experimental-setting-description" aria-live="polite">
                {text.experimentalSkyMonitorStatuses[experimentalInput.skyMonitorStatus]}
              </p>
              <div className="setting-row">
                <span>
                  {text.experimentalTargetWindowCompatibilityProfile}
                </span>
                <div className="language-options">
                  {(
                    [
                      "legacy-activate-scan-lparam",
                      "grouped-legacy",
                    ] as TargetWindowCompatibilityProfile[]
                  ).map((profile) => (
                    <button
                      className={`language-option${
                        experimentalInput.targetWindowCompatibilityProfile ===
                        profile
                          ? " is-selected"
                          : ""
                      }`}
                      key={profile}
                      type="button"
                      aria-pressed={
                        experimentalInput.targetWindowCompatibilityProfile ===
                        profile
                      }
                      onClick={() =>
                        experimentalInput.onTargetWindowCompatibilityProfileChange(
                          profile,
                        )
                      }
                    >
                      {
                        text.experimentalTargetWindowCompatibilityProfiles[
                          profile
                        ]
                      }
                    </button>
                  ))}
                </div>
              </div>
              <p className="experimental-setting-description">
                {text.experimentalTargetWindowCompatibilityHint}
              </p>
              <div className="experimental-input-actions">
                <button
                  className="language-option"
                  type="button"
                  disabled={experimentalInput.isRefreshingWindows}
                  onClick={experimentalInput.onRefreshWindows}
                >
                  {experimentalInput.isRefreshingWindows
                    ? text.experimentalInputRefreshing
                    : text.experimentalInputRefreshWindows}
                </button>
                <button
                  className="language-option"
                  type="button"
                  disabled={
                    experimentalInput.isDetectingSkyWindow ||
                    experimentalInput.isTargetWindowSelectionLocked
                  }
                  onClick={experimentalInput.onDetectSkyWindow}
                >
                  {experimentalInput.isDetectingSkyWindow
                    ? text.experimentalInputDetecting
                    : text.experimentalInputDetectSkyWindow}
                </button>
              </div>
              <p className="experimental-setting-description">
                {text.experimentalTargetWindowListHint}
              </p>
              <div className="experimental-window-list">
                {restoredSelectedWindow !== null ? (
                  <button
                    className="experimental-window-row is-selected"
                    type="button"
                    aria-pressed
                    disabled={experimentalInput.isTargetWindowSelectionLocked}
                    onClick={() =>
                      experimentalInput.onSelectedWindowChange(
                        restoredSelectedWindow.hwnd,
                      )
                    }
                  >
                    <span className="experimental-window-title">
                      {text.experimentalSavedTargetWindowLabel}
                    </span>
                    <span className="experimental-window-meta">
                      {restoredSelectedWindow.label}
                    </span>
                    <span className="experimental-window-status">
                      {text.experimentalSavedTargetWindowMissingHint}
                    </span>
                  </button>
                ) : null}
                {experimentalInput.candidateWindows.length === 0 ? (
                  <p>{text.experimentalInputNoWindows}</p>
                ) : (
                  experimentalInput.candidateWindows.map((window) => (
                    <button
                      className={`experimental-window-row${
                        experimentalInput.selectedWindowHwnd === window.hwnd
                          ? " is-selected"
                          : ""
                      }`}
                      key={window.hwnd}
                      type="button"
                      disabled={experimentalInput.isTargetWindowSelectionLocked}
                      aria-pressed={
                        experimentalInput.selectedWindowHwnd === window.hwnd
                      }
                      onClick={() =>
                        experimentalInput.onSelectedWindowChange(window.hwnd)
                      }
                    >
                      <span className="experimental-window-title">
                        {experimentalInput.selectedWindowHwnd === window.hwnd &&
                        selectedWindowIsAvailable
                          ? text.experimentalCurrentTargetWindowLabel
                          : window.title || text.experimentalInputUntitledWindow}
                      </span>
                      <span className="experimental-window-meta">
                        {experimentalInput.selectedWindowHwnd === window.hwnd &&
                        selectedWindowIsAvailable
                          ? `${window.title || text.experimentalInputUntitledWindow} / `
                          : ""}
                        {window.process_name ??
                          text.experimentalInputUnknownProcess}
                        {" / "}
                        {window.class_name ||
                          text.experimentalInputUnknownClass}
                        {" / HWND "}
                        {window.hwnd}
                      </span>
                    </button>
                  ))
                )}
              </div>
              <div className="experimental-playback-controls">
                <div className="experimental-target-summary">
                  <span>{text.experimentalPlaybackStatusLabel}</span>
                  <strong>
                    {experimentalInput.isExperimentalPlaybackRunning
                      ? text.experimentalPlaybackRunning
                      : text.experimentalPlaybackIdle}
                    {" / "}
                    {experimentalPlaybackPercent}%
                  </strong>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="experimental-setting-description">
                {text.experimentalForegroundModeHelp}
              </p>
              <div className="experimental-playback-controls">
                <div className="experimental-target-summary">
                  <span>{text.experimentalForegroundStatusLabel}</span>
                  <strong>
                    {experimentalInput.foregroundPlaybackState ===
                      "countdown" &&
                    experimentalInput.foregroundCountdown !== null
                      ? experimentalInput.foregroundCountdown
                      : text.experimentalForegroundStates[
                          experimentalInput.foregroundPlaybackState
                        ]}
                  </strong>
                </div>
              </div>
            </>
          )}
          {experimentalInput.lastError !== null ? (
            <p className="parse-error">{experimentalInput.lastError}</p>
          ) : null}
        </>
      ) : null}
    </article>
  );
}

function getRestoredTargetLabel(
  snapshot: ExperimentalInputPanelState["selectedWindowSnapshot"],
  hwnd: string,
  text: UiText["settings"],
) {
  if (snapshot?.title) {
    return `${snapshot.title} / HWND ${hwnd}`;
  }

  if (snapshot?.className) {
    return `${snapshot.className} / HWND ${hwnd}`;
  }

  return `${text.experimentalInputHwndLabel} ${hwnd}`;
}
