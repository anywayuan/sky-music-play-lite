// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import {
  defaultKeyMapping,
  skyKeyNames,
  type KeyMapping,
} from "../../types/keyMapping";
import { isRecord } from "./common";

export function sanitizeKeyMapping(rawKeyMapping: unknown): KeyMapping {
  if (!isRecord(rawKeyMapping)) {
    return defaultKeyMapping;
  }

  return skyKeyNames.reduce<KeyMapping>(
    (nextMapping, skyKeyName) => ({
      ...nextMapping,
      [skyKeyName]:
        typeof rawKeyMapping[skyKeyName] === "string"
          ? rawKeyMapping[skyKeyName]
          : defaultKeyMapping[skyKeyName],
    }),
    { ...defaultKeyMapping },
  );
}
