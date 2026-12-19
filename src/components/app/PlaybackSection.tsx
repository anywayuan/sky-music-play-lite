// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { usePlaybackOutput } from "../../hooks/usePlaybackOutput";
import type { usePlayerScoreVisualization } from "../../hooks/usePlayerScoreVisualization";
import { PlaybackScorePreview } from "../score-visualization/PlaybackScorePreview";

type PlaybackSectionProps = {
  playbackOutput: ReturnType<typeof usePlaybackOutput>;
  playerScoreVisualization: ReturnType<typeof usePlayerScoreVisualization>;
  text: UiText["playbackScorePreview"];
};

export function PlaybackSection({
  playbackOutput,
  playerScoreVisualization,
  text,
}: PlaybackSectionProps) {
  return (
    <div className="playback-workspace-content">
      <PlaybackScorePreview
        followsProgress={playbackOutput.visualizationFollowsProgress}
        hasLoadFailed={playerScoreVisualization.hasLoadFailed}
        isLoading={playerScoreVisualization.isLoading}
        noteIntervalDelayMs={playbackOutput.noteIntervalDelayMs}
        playbackSpeed={playbackOutput.playbackSpeed}
        progress={playbackOutput.progress}
        showsActiveKeys={playbackOutput.visualizationShowsActiveKeys}
        song={playerScoreVisualization.resolvedSong}
        text={text}
        timingMode={playbackOutput.visualizationTimingMode}
      />
    </div>
  );
}
