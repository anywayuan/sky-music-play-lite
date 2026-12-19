import type { MutableRefObject } from "react";
import type { UiText } from "../../i18n/uiText";
import type { ExperimentalInputPreferences } from "../../types/appData";
import type { KeyMapping } from "../../types/keyMapping";
import type { LibrarySong, LibrarySongId } from "../../types/library";
import type { PlaybackQueueItem } from "../../types/playbackQueue";
import type {
  NoteIntervalDelayMs,
  PlaybackMode,
  PlaybackSpeed,
} from "../../types/playbackOptions";
import type { Song } from "../../types/score";

export type SelectedWindowSnapshot = NonNullable<
  ExperimentalInputPreferences
>["selectedWindowSnapshot"];

export type SkyMonitorStatus =
  | "inactive"
  | "waiting"
  | "connected"
  | "reconnecting"
  | "manual-target";

export type UseExperimentalInputOptions = {
  advanceQueuePlayback: (queueItemId: string, previousSongId: LibrarySongId | null) => void;
  appendLog: (message: string) => void;
  currentSong: LibrarySong | null;
  currentPlaybackSongIndex: number | null;
  getPlaybackOrderNextSongIndex: (options: {
    currentSongIndex: number;
    isShuffleEnabled: boolean;
    playbackMode: PlaybackMode;
  }) => number | null;
  librarySongsRef: MutableRefObject<LibrarySong[]>;
  isShuffleEnabled: boolean;
  keyMapping: KeyMapping;
  getSongIdentityForPlayback: (songIndex: number) => string | null;
  noteIntervalDelayMs: NoteIntervalDelayMs;
  playbackMode: PlaybackMode;
  playbackSpeed: PlaybackSpeed;
  peekNextQueueItemAfterCurrent: (currentSongIndex: number, songCount: number) => PlaybackQueueItem | null;
  resolveSongForPlayback: (songIndex: number) => Promise<Song | null>;
  resolveSongForWarmPreparation: (songIndex: number) => Promise<Song | null>;
  selectedSongIndex: number | null;
  setRequestedPlaybackSongIndex: (songIndex: number | null) => void;
  setSelectedSongIndex: (songIndex: number | null) => void;
  showNotice?: (message: string) => void;
  startQueuePlayback: (songIndex: number, previousSongIndex: number | null) => void;
  stopPreviewPlayback: () => void;
  text: UiText;
};

export type BackgroundPlaybackContext = {
  sessionId: number;
  song: Song;
  songId: LibrarySongId | null;
};

export type BackgroundHandoffTiming = {
  finish: (label: string) => void;
  mark: (label: string) => void;
};
