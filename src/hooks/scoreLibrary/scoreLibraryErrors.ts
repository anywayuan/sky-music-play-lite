// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import { formatText } from "../../lib/formatText";
import { V1ToV2ConversionError } from "../../lib/v1ToV2Conversion";

export function getConversionFailureMessage(error: unknown, text: UiText) {
  if (error instanceof V1ToV2ConversionError) {
    if (error.code === "already-v2") {
      return text.logs.scoreUpgradeAlreadyV2;
    }

    if (error.code === "empty-score" || error.code === "invalid-note-time") {
      return text.logs.scoreUpgradeEmptyScore;
    }

    if (error.code === "empty-name") {
      return text.library.upgradeToV2.validation.emptyName;
    }

    return text.logs.scoreUpgradeInvalidOptions;
  }

  return formatText(text.logs.scoreUpgradeFailed, {
    error: formatUpgradeError(error),
  });
}

export function formatUpgradeError(error: unknown) {
  return String(error instanceof Error ? error.message : error ?? "unknown");
}
