// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import { skyKeyNames, type KeyMapping, type SkyKeyName } from "../../types/keyMapping";
import { PanelHeader } from "../PanelHeader";

type KeyMappingSettingsProps = {
  keyMapping: KeyMapping;
  listeningSkyKey: SkyKeyName | null;
  onKeyMappingListenStart: (skyKey: SkyKeyName) => void;
  onShortcutRecordingEnd: () => Promise<void>;
  text: UiText["settings"];
};

export function KeyMappingSettings({
  keyMapping,
  listeningSkyKey,
  onKeyMappingListenStart,
  onShortcutRecordingEnd,
  text,
}: KeyMappingSettingsProps) {
  return (
    <article className="panel settings-panel key-mapping-panel">
      <PanelHeader
        id="settings-key-mapping-title"
        title={text.keyMappingTitle}
      />
      <div className="key-mapping-grid">
        {skyKeyNames.map((skyKey) => {
          const isListening = listeningSkyKey === skyKey;

          return (
            <button
              className={`key-binding-card${
                isListening ? " is-listening" : ""
              }`}
              key={skyKey}
              type="button"
              aria-pressed={isListening}
              onClick={() => {
                void onShortcutRecordingEnd();
                onKeyMappingListenStart(skyKey);
              }}
            >
              <span className="key-binding-name">{skyKey}</span>
              <span className="key-binding-value">
                {isListening ? text.keyMappingListening : keyMapping[skyKey]}
              </span>
              <span className="key-binding-helper">
                {isListening
                  ? text.keyMappingCancelHint
                  : text.keyMappingClickHint}
              </span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
