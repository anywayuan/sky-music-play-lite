// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { ChevronRight } from "lucide-react";
import type { UiText } from "../../i18n/uiText";
import type { AppRuntimeInfo } from "../../lib/tauriApi";
import { PanelHeader } from "../PanelHeader";

type AppInfoSettingsProps = {
  appRuntimeInfo: AppRuntimeInfo | null;
  onOpenLogDirectory: () => void;
  text: UiText["settings"];
};

export function AppInfoSettings({
  appRuntimeInfo,
  onOpenLogDirectory,
  text,
}: AppInfoSettingsProps) {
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
      </div>
    </article>
  );
}

function formatAppVersion(version: string | undefined) {
  if (!version) {
    return "v--";
  }

  return version.startsWith("v") ? version : `v${version}`;
}
