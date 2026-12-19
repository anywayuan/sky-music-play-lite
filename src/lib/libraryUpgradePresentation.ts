// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { LibrarySongListItem } from "../types/library";
import type { Song } from "../types/score";
import { getLibrarySongFormatVersion } from "./libraryCollections";

export function shouldShowUpgradeToV2Action(item: LibrarySongListItem) {
  return getLibrarySongFormatVersion(item.librarySong) === 1;
}

export function isLatestUpgradeSourceRequest(
  latestRequestId: number,
  requestId: number,
) {
  return latestRequestId === requestId;
}

export function getVisibleUpgradeActionCount(
  item: LibrarySongListItem,
): number {
  return shouldShowUpgradeToV2Action(item) ? 1 : 0;
}

export function getNextUpgradeSourceRequestId(
  currentRequestId: number,
  isV1ToV2UpgradePreferenceReady: boolean,
) {
  return isV1ToV2UpgradePreferenceReady
    ? currentRequestId + 1
    : currentRequestId;
}

export function getV1ToV2UpgradePreferenceReadiness(
  hasLoadedAppData: boolean,
) {
  return hasLoadedAppData;
}

export function getUpgradeToV2ActionState(
  item: LibrarySongListItem,
  isV1ToV2UpgradePreferenceReady: boolean,
) {
  return {
    disabled: !isV1ToV2UpgradePreferenceReady,
    visible: shouldShowUpgradeToV2Action(item),
  };
}

export async function requestUpgradeSourceWhenReady({
  getLatestRequestId,
  isV1ToV2UpgradePreferenceReady,
  loadSource,
  onFailed,
  onLoaded,
  setLatestRequestId,
}: {
  getLatestRequestId: () => number;
  isV1ToV2UpgradePreferenceReady: boolean;
  loadSource: () => Promise<Song | null>;
  onFailed: () => void;
  onLoaded: (sourceSong: Song) => void;
  setLatestRequestId: (requestId: number) => void;
}): Promise<"failed" | "loaded" | "not-ready" | "stale"> {
  if (!isV1ToV2UpgradePreferenceReady) {
    return "not-ready";
  }

  const requestId = getNextUpgradeSourceRequestId(
    getLatestRequestId(),
    isV1ToV2UpgradePreferenceReady,
  );
  setLatestRequestId(requestId);

  return resolveUpgradeSourceRequest({
    getLatestRequestId,
    loadSource,
    onFailed,
    onLoaded,
    requestId,
  });
}

export async function resolveUpgradeSourceRequest({
  getLatestRequestId,
  loadSource,
  onFailed,
  onLoaded,
  requestId,
}: {
  getLatestRequestId: () => number;
  loadSource: () => Promise<Song | null>;
  onFailed: () => void;
  onLoaded: (sourceSong: Song) => void;
  requestId: number;
}): Promise<"failed" | "loaded" | "stale"> {
  try {
    const sourceSong = await loadSource();

    if (
      !isLatestUpgradeSourceRequest(getLatestRequestId(), requestId)
    ) {
      return "stale";
    }

    if (sourceSong === null) {
      onFailed();
      return "failed";
    }

    onLoaded(sourceSong);
    return "loaded";
  } catch {
    if (
      !isLatestUpgradeSourceRequest(getLatestRequestId(), requestId)
    ) {
      return "stale";
    }

    onFailed();
    return "failed";
  }
}
