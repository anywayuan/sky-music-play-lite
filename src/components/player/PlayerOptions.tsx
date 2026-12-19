// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import {
  normalizeNoteIntervalDelay,
  normalizePlaybackSpeed,
  noteIntervalDelayLimits,
  playbackSpeedLimits,
  type NoteIntervalDelayMs,
  type PlaybackSpeed,
} from "../../types/playbackOptions";
import { PlayerStepper } from "./PlayerStepper";

type PlayerOptionsProps = {
  noteIntervalDelayMs: NoteIntervalDelayMs;
  onNoteIntervalDelayChange: (noteIntervalDelayMs: NoteIntervalDelayMs) => void;
  onPlaybackSpeedChange: (playbackSpeed: PlaybackSpeed) => void;
  playbackSpeed: PlaybackSpeed;
  text: UiText["bottomPlayer"];
};

export function PlayerOptions({
  noteIntervalDelayMs,
  onNoteIntervalDelayChange,
  onPlaybackSpeedChange,
  playbackSpeed,
  text,
}: PlayerOptionsProps) {
  return (
    <div
      className="bottom-player-options"
      aria-label={text.optionsAria}
      role="group"
    >
      <div className="player-option" title={text.delay}>
        <span className="player-option-label">{text.delay}</span>
        <PlayerStepper
          buttonStep={noteIntervalDelayLimits.buttonStep}
          inputStep={noteIntervalDelayLimits.inputStep}
          label={text.delay}
          max={noteIntervalDelayLimits.max}
          min={noteIntervalDelayLimits.min}
          normalizeValue={normalizeNoteIntervalDelay}
          onChange={(value) =>
            onNoteIntervalDelayChange(value as NoteIntervalDelayMs)
          }
          unit="ms"
          value={noteIntervalDelayMs}
        />
      </div>

      <span className="bottom-player-options-divider" aria-hidden="true" />

      <div className="player-option" title={text.speed}>
        <span className="player-option-label">{text.speed}</span>
        <PlayerStepper
          buttonStep={playbackSpeedLimits.buttonStep}
          inputStep={playbackSpeedLimits.inputStep}
          label={text.speed}
          max={playbackSpeedLimits.max}
          min={playbackSpeedLimits.min}
          normalizeValue={normalizePlaybackSpeed}
          onChange={(value) => onPlaybackSpeedChange(value as PlaybackSpeed)}
          unit="x"
          value={playbackSpeed}
        />
      </div>
    </div>
  );
}
