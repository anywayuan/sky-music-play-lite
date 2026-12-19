// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import { PlaybackLog } from "../LogPanel";

type LogsSectionProps = {
  entries: string[];
  text: UiText["logs"];
};

export function LogsSection({ entries, text }: LogsSectionProps) {
  return <PlaybackLog entries={entries} text={text} />;
}
