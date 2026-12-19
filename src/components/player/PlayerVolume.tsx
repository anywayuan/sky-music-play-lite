// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { Volume2, VolumeX } from "lucide-react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { UiText } from "../../i18n/uiText";

type PlayerVolumeProps = {
  isPreviewAudioEnabled: boolean;
  isVolumeDragging: boolean;
  onPreviewAudioToggle: () => void;
  onPreviewVolumeChange: (volume: number) => void;
  onVolumePointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  previewVolume: number;
  text: UiText["bottomPlayer"];
};

export function renderPlayerVolume({
  isPreviewAudioEnabled,
  isVolumeDragging,
  onPreviewAudioToggle,
  onPreviewVolumeChange,
  onVolumePointerDown,
  previewVolume,
  text,
}: PlayerVolumeProps) {
  const audioLabel = isPreviewAudioEnabled ? text.disablePreviewAudio : text.enablePreviewAudio;
  const AudioIcon = isPreviewAudioEnabled && previewVolume > 0 ? Volume2 : VolumeX;

  return (
    <div className="bottom-player-volume" data-dragging={isVolumeDragging}>
      <button
        className="player-icon-button player-icon-button-secondary bottom-player-speaker-button"
        type="button"
        aria-label={audioLabel}
        aria-pressed={isPreviewAudioEnabled}
        title={audioLabel}
        onClick={onPreviewAudioToggle}
      >
        <AudioIcon className="player-icon" aria-hidden="true" focusable="false" />
      </button>
      <div className="bottom-player-volume-popup">
        <div className="bottom-player-volume-panel">
          <div
            className="bottom-player-volume-track"
            onPointerDown={onVolumePointerDown}
          >
            <input
              className="bottom-player-volume-slider"
              type="range"
              min={0}
              max={100}
              value={previewVolume}
              aria-label={text.previewVolume}
              aria-valuetext={`${previewVolume}%`}
              aria-orientation="vertical"
              style={{ backgroundImage: `linear-gradient(to top, var(--app-primary) ${previewVolume}%, transparent ${previewVolume}%)` }}
              onChange={event => onPreviewVolumeChange(event.currentTarget.valueAsNumber)}
              onKeyDown={event => {
                if (event.key === "Escape") event.currentTarget.blur();
              }}
            />
          </div>
          <span aria-hidden="true">{previewVolume}%</span>
        </div>
      </div>
    </div>
  );
}
