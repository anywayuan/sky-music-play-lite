// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import { appDataVersion } from "../../types/appData";
import { isRecord } from "./common";

export type SupportedAppDataVersion = 1 | 2 | typeof appDataVersion;

export function getPersistedAppDataVersion(
  rawData: unknown,
): SupportedAppDataVersion | null {
  if (!isRecord(rawData)) {
    return null;
  }

  const rawVersion = rawData.appDataVersion;

  return rawVersion === 1 || rawVersion === 2 || rawVersion === appDataVersion
    ? rawVersion
    : null;
}
