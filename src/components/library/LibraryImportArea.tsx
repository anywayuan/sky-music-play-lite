// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { LibraryPanelProps } from "./libraryPanelTypes";
import { LibraryPlusIcon } from "./LibraryIcons";

function readFilesFromInput(fileList: FileList | null) {
  return Array.from(fileList ?? []);
}

export function LibraryImportArea({
  importDisabled,
  onImportFiles,
  text,
}: Pick<
  LibraryPanelProps,
  "importDisabled" | "onImportFiles" | "text"
>) {
  return (
    <div className="library-import-area">
      <label
        className={`library-import-button${importDisabled ? " is-disabled" : ""}`}
        aria-disabled={importDisabled}
        title={importDisabled ? text.importDisabledDescription : undefined}
      >
        <LibraryPlusIcon />
        <span>{text.importTitle}</span>
        <input
          accept=".json,.txt"
          aria-label={text.importLabel}
          title={importDisabled ? undefined : text.importDescription}
          disabled={importDisabled}
          multiple
          type="file"
          onChange={(event) => {
            const files = readFilesFromInput(event.currentTarget.files);

            if (files.length > 0) {
              onImportFiles(files);
            }

            event.currentTarget.value = "";
          }}
        />
      </label>
    </div>
  );
}
