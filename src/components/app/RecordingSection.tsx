// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { UiText } from "../../i18n/uiText";
import type { useScoreRecording } from "../../hooks/useScoreRecording";
import { ScoreRecordingPage } from "../ScoreRecordingPage";

type RecordingSectionProps = {
  scoreRecording: ReturnType<typeof useScoreRecording>;
  text: UiText["scoreRecording"];
};

export function RecordingSection({
  scoreRecording,
  text,
}: RecordingSectionProps) {
  return (
    <ScoreRecordingPage
      completedName={scoreRecording.completedName}
      completedNoteCount={scoreRecording.completedSession?.notes.length ?? null}
      completedSession={scoreRecording.completedSession}
      isSaving={scoreRecording.isSaving}
      lifecycle={scoreRecording.lifecycle}
      liveSession={scoreRecording.liveSession}
      onCancel={() => void scoreRecording.handleCancel()}
      onCompletedNameChange={scoreRecording.handleCompletedNameChange}
      onSave={() => void scoreRecording.handleSave()}
      onStart={() => void scoreRecording.handleStart()}
      onStop={() => void scoreRecording.handleStop()}
      recordedNoteCount={scoreRecording.recordedNoteCount}
      text={text}
    />
  );
}
