// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { CircleAlert, FileUp } from "lucide-react";
import type { UiText } from "../../i18n/uiText";

type ScoreDropOverlayProps = {
  isImportDisabled: boolean;
  text: UiText["dragImport"];
};

export function ScoreDropOverlay({
  isImportDisabled,
  text,
}: ScoreDropOverlayProps) {
  return (
    <div
      className={`app-drag-import-overlay${
        isImportDisabled ? " is-disabled" : ""
      }`}
      aria-hidden="true"
    >
      <div className="app-drag-import-card">
        <span className="app-drag-import-icon" aria-hidden="true">
          {isImportDisabled ? <CircleAlert /> : <FileUp />}
        </span>
        <strong>{text.title}</strong>
        <span>
          {isImportDisabled
            ? text.disabledDescription
            : text.description}
        </span>
      </div>
    </div>
  );
}
