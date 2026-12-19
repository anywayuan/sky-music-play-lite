// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { LibrarySongId, LocalLibrarySong } from "../../types/library";

export type LocateScoreRequest = {
  requestId: number;
  songId: LibrarySongId;
};

export type UpgradeSongToV2Result =
  | { status: "created"; librarySong: LocalLibrarySong }
  | { status: "duplicate"; message: string }
  | { status: "failed"; message: string };
