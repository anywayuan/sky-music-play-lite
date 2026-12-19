// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  CircleHelp,
  Pin,
  ScrollText,
  Settings,
} from "lucide-react";
import type { UiText } from "../../i18n/uiText";
import type { UserPlaylist } from "../../types/library";
import { HeaderLibrarySearch } from "../HeaderLibrarySearch";
import type { AppSection, LibraryCategoryId } from "./appShellTypes";

type WorkspaceHeaderProps = {
  activeSection: AppSection;
  libraryCategory?: LibraryCategoryId;
  selectedPlaylist?: UserPlaylist | null;
  isAlwaysOnTop: boolean;
  isAlwaysOnTopReady: boolean;
  isAlwaysOnTopUpdating: boolean;
  onAlwaysOnTopToggle: () => void;
  onLogsClick: () => void;
  onSettingsClick: () => void;
  onUserManualClick: () => void;
  search?: {
    isToolbarVisible: boolean;
    onQueryChange: (query: string) => void;
    query: string;
  };
  text: UiText;
};

export function getAlwaysOnTopActionText(
  isAlwaysOnTop: boolean,
  text: UiText["actions"],
) {
  return isAlwaysOnTop
    ? text.disableAlwaysOnTop
    : text.enableAlwaysOnTop;
}

export function getWorkspaceHeaderTitle({
  activeSection,
  libraryCategory,
  selectedPlaylist,
  text,
}: Pick<
  WorkspaceHeaderProps,
  "activeSection" | "libraryCategory" | "selectedPlaylist" | "text"
>) {
  if (activeSection !== "Library" || libraryCategory === undefined) {
    return text.sections[activeSection].title;
  }

  return {
    "built-in": text.library.categoryBuiltIn,
    "local-imports": text.library.categoryLocalImports,
    converted: text.library.categoryConverted,
    liked: text.library.categoryLiked,
    playlists: selectedPlaylist?.name ?? text.sidebar.createdPlaylists,
  }[libraryCategory];
}

export function WorkspaceHeader({
  activeSection,
  libraryCategory,
  selectedPlaylist,
  isAlwaysOnTop,
  isAlwaysOnTopReady,
  isAlwaysOnTopUpdating,
  onAlwaysOnTopToggle,
  onLogsClick,
  onSettingsClick,
  onUserManualClick,
  search,
  text,
}: WorkspaceHeaderProps) {
  const title = getWorkspaceHeaderTitle({
    activeSection,
    libraryCategory,
    selectedPlaylist,
    text,
  });
  const alwaysOnTopActionText = getAlwaysOnTopActionText(
    isAlwaysOnTop,
    text.actions,
  );

  return (
    <header
      className={`workspace-header${
        activeSection === "Library" ? " workspace-header-library" : ""
      }`}
    >
      <h2 title={activeSection === "Library" ? title : undefined}>{title}</h2>
      <div className="header-actions" aria-label={text.app.placeholderActionsAria}>
        {search ? (
          <HeaderLibrarySearch
            closeLabel={text.library.headerSearchClose}
            isLibrary={activeSection === "Library"}
            isToolbarVisible={search.isToolbarVisible}
            onQueryChange={search.onQueryChange}
            openLabel={text.library.headerSearchOpen}
            placeholder={text.library.searchPlaceholder}
            query={search.query}
          />
        ) : null}
        <button
          className={`icon-action always-on-top-action${
            isAlwaysOnTop ? " is-active" : ""
          }`}
          type="button"
          aria-label={alwaysOnTopActionText}
          aria-pressed={isAlwaysOnTop}
          disabled={!isAlwaysOnTopReady || isAlwaysOnTopUpdating}
          title={alwaysOnTopActionText}
          onClick={onAlwaysOnTopToggle}
        >
          <Pin aria-hidden="true" focusable="false" />
        </button>
        <button
          className="icon-action"
          type="button"
          onClick={onLogsClick}
          title={text.actions.logs}
          aria-label={text.actions.logs}
        >
          <ScrollText aria-hidden="true" focusable="false" />
        </button>
        <button
          className="icon-action"
          type="button"
          onClick={onSettingsClick}
          title={text.actions.settings}
          aria-label={text.actions.settings}
        >
          <Settings aria-hidden="true" focusable="false" />
        </button>
        <button
          className="icon-action"
          type="button"
          onClick={onUserManualClick}
          title={text.actions.userManual}
          aria-label={text.actions.userManual}
        >
          <CircleHelp aria-hidden="true" focusable="false" />
        </button>
      </div>
    </header>
  );
}
