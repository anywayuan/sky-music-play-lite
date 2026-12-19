// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  ChevronDown,
  ChevronRight,
  CircleDot,
  Eye,
  FolderDown,
  Heart,
  Library,
  ListMusic,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import appIconUrl from "../../../src-tauri/icons/64x64.png";
import type { UiText } from "../../i18n/uiText";
import type { UpdateInfo } from "../../lib/updateCheck";
import type { UserPlaylist } from "../../types/library";
import {
  SidebarCategoryButton,
  SidebarNavButton,
  SidebarRippleButton,
} from "./SidebarButtons";
import type { AppSection, LibraryCategoryId } from "./appShellTypes";

type AppSidebarProps = {
  activeSection: AppSection;
  onCreatePlaylistRequest: () => void;
  onLibraryCategorySelect: (category: LibraryCategoryId) => void;
  onPlaylistSelect: (playlistId: string) => void;
  onSectionChange: (section: AppSection) => void;
  onUpdateClick: () => void;
  playlists: UserPlaylist[];
  selectedLibraryCategory: LibraryCategoryId;
  selectedPlaylistId: string | null;
  text: UiText;
  updateInfo: UpdateInfo | null;
};

export function AppSidebar({
  activeSection,
  onCreatePlaylistRequest,
  onLibraryCategorySelect,
  onPlaylistSelect,
  onSectionChange,
  onUpdateClick,
  playlists,
  selectedLibraryCategory,
  selectedPlaylistId,
  text,
  updateInfo,
}: AppSidebarProps) {
  const [isCreatedPlaylistsOpen, setIsCreatedPlaylistsOpen] = useState(true);
  const [isSidebarScrollable, setIsSidebarScrollable] = useState(false);
  const [isSidebarScrollHovered, setIsSidebarScrollHovered] = useState(false);
  const [sidebarScrollThumb, setSidebarScrollThumb] = useState({
    height: 0,
    top: 0,
  });
  const sidebarScrollAreaRef = useRef<HTMLDivElement | null>(null);

  function updateSidebarScrollbar() {
    const element = sidebarScrollAreaRef.current;

    if (!element) {
      setIsSidebarScrollable(false);
      setSidebarScrollThumb({ height: 0, top: 0 });
      return;
    }

    const { clientHeight, scrollHeight, scrollTop } = element;
    const scrollable = scrollHeight > clientHeight + 1;

    setIsSidebarScrollable(scrollable);

    if (!scrollable) {
      setSidebarScrollThumb({ height: 0, top: 0 });
      return;
    }

    const minThumbHeight = 36;
    const thumbHeight = Math.max(
      minThumbHeight,
      Math.round((clientHeight / scrollHeight) * clientHeight),
    );
    const maxScrollTop = scrollHeight - clientHeight;
    const maxThumbTop = Math.max(0, clientHeight - thumbHeight);
    const thumbTop =
      maxScrollTop <= 0
        ? 0
        : Math.round((scrollTop / maxScrollTop) * maxThumbTop);

    setSidebarScrollThumb({
      height: thumbHeight,
      top: thumbTop,
    });
  }

  useEffect(() => {
    const element = sidebarScrollAreaRef.current;

    if (!element) {
      return;
    }
    const frame = window.requestAnimationFrame(updateSidebarScrollbar);
    window.addEventListener("resize", updateSidebarScrollbar);

    const resizeObserver =
      "ResizeObserver" in window
        ? new ResizeObserver(updateSidebarScrollbar)
        : null;

    resizeObserver?.observe(element);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", updateSidebarScrollbar);
      resizeObserver?.disconnect();
    };
  }, [activeSection, isCreatedPlaylistsOpen, playlists.length]);

  return (
    <aside className="app-sidebar" aria-label={text.app.navigationAria}>
      <div className="sidebar-brand">
        <img
          className="brand-icon"
          src={appIconUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          width={28}
          height={28}
        />
        <h1 className="brand-title" title={text.brand.name}>
          {text.brand.name}
        </h1>
        {updateInfo ? (
          <button
            className="update-badge"
            type="button"
            aria-label={`${text.actions.updateAvailable}: ${updateInfo.latestVersion}`}
            title={`${text.actions.updateAvailable} ${updateInfo.latestVersion}`}
            onClick={onUpdateClick}
          >
            {text.actions.updateBadge}
          </button>
        ) : null}
      </div>

      <div className="sidebar-scroll-frame">
        <div
          ref={sidebarScrollAreaRef}
          className={`sidebar-scroll-area${
            isSidebarScrollable ? " is-scrollable" : ""
          }`}
          onPointerEnter={() => {
            setIsSidebarScrollHovered(true);
            updateSidebarScrollbar();
          }}
          onPointerLeave={() => setIsSidebarScrollHovered(false)}
          onScroll={updateSidebarScrollbar}
        >
          <section className="sidebar-section sidebar-my-section">
            <p className="sidebar-section-title">{text.sidebar.mySection}</p>
            <SidebarCategoryButton
              Icon={Library}
              isActive={
                activeSection === "Library" &&
                selectedLibraryCategory === "built-in"
              }
              label={text.sidebar.builtIn}
              onClick={() => onLibraryCategorySelect("built-in")}
            />
            <SidebarCategoryButton
              Icon={FolderDown}
              isActive={
                activeSection === "Library" &&
                selectedLibraryCategory === "local-imports"
              }
              label={text.sidebar.localImports}
              onClick={() => onLibraryCategorySelect("local-imports")}
            />
            <SidebarCategoryButton
              Icon={RefreshCw}
              isActive={activeSection === "Library" && selectedLibraryCategory === "converted"}
              label={text.sidebar.converted}
              onClick={() => onLibraryCategorySelect("converted")}
            />
            <SidebarCategoryButton
              Icon={Heart}
              isActive={
                activeSection === "Library" &&
                selectedLibraryCategory === "liked"
              }
              label={text.sidebar.liked}
              onClick={() => onLibraryCategorySelect("liked")}
            />
          </section>

          <section className="sidebar-created-playlists-section">
            <div className="sidebar-playlist-header">
              <button
                className="sidebar-playlist-toggle"
                type="button"
                aria-expanded={isCreatedPlaylistsOpen}
                aria-label={
                  isCreatedPlaylistsOpen
                    ? text.sidebar.collapseCreatedPlaylists
                    : text.sidebar.expandCreatedPlaylists
                }
                onClick={() =>
                  setIsCreatedPlaylistsOpen((currentValue) => !currentValue)
                }
              >
                <span className="sidebar-playlist-toggle-label">
                  {text.sidebar.createdPlaylists}
                </span>
                <small className="sidebar-playlist-toggle-count">
                  {playlists.length}
                </small>
                {isCreatedPlaylistsOpen ? (
                  <ChevronDown
                    className="sidebar-playlist-toggle-chevron"
                    aria-hidden="true"
                    focusable="false"
                  />
                ) : (
                  <ChevronRight
                    className="sidebar-playlist-toggle-chevron"
                    aria-hidden="true"
                    focusable="false"
                  />
                )}
              </button>
              <button
                className="sidebar-playlist-create"
                type="button"
                aria-label={text.sidebar.createPlaylist}
                title={text.sidebar.createPlaylist}
                onClick={onCreatePlaylistRequest}
              >
                <Plus aria-hidden="true" focusable="false" />
              </button>
            </div>

            {isCreatedPlaylistsOpen ? (
              playlists.length > 0 ? (
                <div className="sidebar-playlist-list" role="list">
                  {playlists.map((playlist) => {
                    const isActive =
                      activeSection === "Library" &&
                      selectedLibraryCategory === "playlists" &&
                      selectedPlaylistId === playlist.id;

                    return (
                      <SidebarRippleButton
                        className={`sidebar-playlist-item${
                          isActive ? " is-active" : ""
                        }`}
                        isCurrent={isActive}
                        key={playlist.id}
                        onClick={() => onPlaylistSelect(playlist.id)}
                      >
                        <span className="sidebar-playlist-item-content">
                          <ListMusic
                            className="sidebar-playlist-icon"
                            aria-hidden="true"
                            focusable="false"
                          />
                          <span className="sidebar-playlist-name">
                            {playlist.name}
                          </span>
                        </span>
                      </SidebarRippleButton>
                    );
                  })}
                </div>
              ) : (
                <p className="sidebar-playlist-empty">
                  {text.sidebar.noCreatedPlaylists}
                </p>
              )
            ) : null}
          </section>

          <nav
            className="sidebar-section sidebar-nav"
            aria-label={text.app.mainSectionsAria}
          >
            <p className="sidebar-section-title">{text.sidebar.toolsSection}</p>
            <SidebarNavButton
              Icon={CircleDot}
              isActive={activeSection === "Recording"}
              isCompact
              label={text.sidebar.recording}
              section="Recording"
              onClick={() => onSectionChange("Recording")}
            />
            <SidebarNavButton
              Icon={Eye}
              isActive={activeSection === "Playback"}
              isCompact
              label={text.sidebar.preview}
              section="Playback"
              onClick={() => onSectionChange("Playback")}
            />
          </nav>
        </div>

        {isSidebarScrollable && isSidebarScrollHovered ? (
          <span className="sidebar-custom-scrollbar" aria-hidden="true">
            <span
              className="sidebar-custom-scrollbar-thumb"
              style={{
                height: `${sidebarScrollThumb.height}px`,
                transform: `translateY(${sidebarScrollThumb.top}px)`,
              }}
            />
          </span>
        ) : null}
      </div>
    </aside>
  );
}
