// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { ChevronRight, LoaderCircle, RefreshCw } from "lucide-react";
import type { ManualUpdateCheckStatus } from "../../hooks/useUpdateCheck";
import type { UiText } from "../../i18n/uiText";
import {
  formatUpdateCheckFailureDiagnostics,
  type UpdateCheckFailure,
} from "../../lib/updateCheck";
import type { AppRuntimeInfo } from "../../lib/tauriApi";
import { PanelHeader } from "../PanelHeader";

type AppInfoSettingsProps = {
  appRuntimeInfo: AppRuntimeInfo | null;
  manualUpdateCheckFailure: UpdateCheckFailure[] | null;
  manualUpdateCheckStatus: ManualUpdateCheckStatus;
  onCheckForUpdates: () => void;
  onOpenReleasesPage: () => void;
  onOpenLogDirectory: () => void;
  text: UiText["settings"];
  updateAvailableVersion: string | null;
};

export function AppInfoSettings({
  appRuntimeInfo,
  manualUpdateCheckFailure,
  manualUpdateCheckStatus,
  onCheckForUpdates,
  onOpenReleasesPage,
  onOpenLogDirectory,
  text,
  updateAvailableVersion,
}: AppInfoSettingsProps) {
  const isCheckingUpdate = manualUpdateCheckStatus === "checking";
  const updateCheckMessage = getUpdateCheckMessage(
    manualUpdateCheckStatus,
    text,
    updateAvailableVersion,
  );
  const updateCheckStatusClass =
    manualUpdateCheckStatus === "failed"
      ? " is-error"
      : manualUpdateCheckStatus === "available"
        ? " is-available"
        : "";
  const failureDiagnostics =
    manualUpdateCheckStatus === "failed" &&
    manualUpdateCheckFailure !== null
      ? formatUpdateCheckFailureDiagnostics(manualUpdateCheckFailure)
      : null;

  return (
    <article className="panel settings-panel settings-app-info-panel">
      <PanelHeader
        id="settings-app-info-title"
        title={text.appInfoTitle}
      />
      <div className="settings-plain-row-list">
        <button
          className="settings-plain-row settings-plain-row-action"
          type="button"
          disabled={appRuntimeInfo === null}
          title={appRuntimeInfo?.logDirectory}
          onClick={onOpenLogDirectory}
        >
          <span>{text.logDirectory}</span>
          <ChevronRight
            className="settings-row-chevron"
            aria-hidden="true"
          />
        </button>
        <div className="settings-plain-row">
          <span>{text.appVersion}</span>
          <span className="settings-version-value">
            {formatAppVersion(appRuntimeInfo?.version)}
          </span>
        </div>
        <button
          className="settings-plain-row settings-plain-row-action"
          type="button"
          disabled={isCheckingUpdate}
          aria-busy={isCheckingUpdate}
          onClick={onCheckForUpdates}
        >
          <span>{text.checkForUpdates}</span>
          {isCheckingUpdate ? (
            <LoaderCircle
              className="settings-row-chevron motion-safe:animate-spin"
              aria-hidden="true"
            />
          ) : (
            <RefreshCw
              className="settings-row-chevron"
              aria-hidden="true"
            />
          )}
        </button>
      </div>
      <div className="settings-update-recovery">
        <p
          className={`settings-update-status${updateCheckStatusClass}`}
          role="status"
          aria-live="polite"
        >
          {updateCheckMessage}
          {failureDiagnostics !== null ? (
            <span className="settings-update-diagnostics">
              {text.updateCheckDiagnostics.replace(
                "{diagnostic}",
                failureDiagnostics,
              )}
            </span>
          ) : null}
        </p>
        {manualUpdateCheckStatus === "failed" ? (
          <button
            className="settings-update-release-link"
            type="button"
            onClick={onOpenReleasesPage}
          >
            {text.openReleasesPage}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function getUpdateCheckMessage(
  status: ManualUpdateCheckStatus,
  text: UiText["settings"],
  updateAvailableVersion: string | null,
) {
  if (status === "checking") {
    return text.checkingForUpdates;
  }

  if (status === "up-to-date") {
    return text.updateCheckUpToDate;
  }

  if (status === "failed") {
    return text.updateCheckFailed;
  }

  if (status === "available" && updateAvailableVersion !== null) {
    return text.updateCheckAvailable.replace(
      "{version}",
      updateAvailableVersion,
    );
  }

  return "";
}

function formatAppVersion(version: string | undefined) {
  if (!version) {
    return "v--";
  }

  return version.startsWith("v") ? version : `v${version}`;
}
