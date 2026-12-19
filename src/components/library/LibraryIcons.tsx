// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  BookmarkPlus,
  Heart,
  ListPlus,
  LocateFixed,
  MoreHorizontal,
  Play,
  Plus,
  SkipForward,
} from "lucide-react";

export function HeartIcon({ isLiked }: { isLiked: boolean }) {
  return (
    <Heart
      className="library-heart-icon"
      aria-hidden="true"
      focusable="false"
      fill={isLiked ? "currentColor" : "none"}
    />
  );
}

export function LibraryRowPlayIcon() {
  return (
    <Play
      className="library-row-play-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryLocateIcon() {
  return (
    <LocateFixed
      className="library-locate-floating-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryPlayNextIcon() {
  return (
    <SkipForward
      className="library-title-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryAddToQueueIcon() {
  return (
    <ListPlus
      className="library-title-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryCollectIcon() {
  return (
    <BookmarkPlus
      className="library-title-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryMoreIcon() {
  return (
    <MoreHorizontal
      className="library-title-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}

export function LibraryPlusIcon() {
  return (
    <Plus
      className="library-title-icon"
      aria-hidden="true"
      focusable="false"
    />
  );
}
