// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { openUrl } from "@tauri-apps/plugin-opener";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  AppSidebar,
  WorkspaceHeader,
  type AppSection,
} from "./components/AppShell";
import { AppNoticeToast } from "./components/AppNoticeToast";
import { AppExitConfirmDialog } from "./components/app/AppExitConfirmDialog";
import { LibrarySection } from "./components/app/LibrarySection";
import { LogsSection } from "./components/app/LogsSection";
import { PlaybackSection } from "./components/app/PlaybackSection";
import { RecordingSection } from "./components/app/RecordingSection";
import { ScoreDropOverlay } from "./components/app/ScoreDropOverlay";
import { SettingsSection } from "./components/app/SettingsSection";
import { BottomPlayer } from "./components/BottomPlayer";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { CustomInstrumentDialog } from "./components/CustomInstrumentDialog";
import { customInstrumentText } from "./i18n/customInstrumentText";
import { CreatePlaylistDialog } from "./components/CreatePlaylistDialog";
import { useMultiSelect } from "./hooks/useMultiSelect";
import { RenamePlaylistDialog } from "./components/RenamePlaylistDialog";
import { PlayerScoreVisualizer } from "./components/score-visualization/PlayerScoreVisualizer";
import { UpdateDialog } from "./components/UpdateDialog";
import { USER_MANUAL_URL } from "./config/update";
import { useAccentColor } from "./hooks/useAccentColor";
import { useUiScale } from "./hooks/useUiScale";
import { useThemeMode } from "./hooks/useThemeMode";
import { useAppFileLogger } from "./hooks/useAppFileLogger";
import { useAppExitFlow } from "./hooks/useAppExitFlow";
import { useAppPersistence } from "./hooks/useAppPersistence";
import { useAlwaysOnTop } from "./hooks/useAlwaysOnTop";
import { useExperimentalInput } from "./hooks/useExperimentalInput";
import { useKeyMapping } from "./hooks/useKeyMapping";
import { useLibraryDialogs } from "./hooks/useLibraryDialogs";
import { usePlaybackLog } from "./hooks/usePlaybackLog";
import { usePlaybackCoordinator } from "./hooks/usePlaybackCoordinator";
import { usePlaybackOrder } from "./hooks/usePlaybackOrder";
import { usePlaybackOutput } from "./hooks/usePlaybackOutput";
import { usePlaybackQueue } from "./hooks/usePlaybackQueue";
import { usePlaybackShortcuts } from "./hooks/usePlaybackShortcuts";
import { useScoreFileDrop } from "./hooks/useScoreFileDrop";
import { usePlayerScoreVisualization } from "./hooks/usePlayerScoreVisualization";
import { usePreviewPlayback } from "./hooks/usePreviewPlayback";
import { useScoreLibrary } from "./hooks/useScoreLibrary";
import { useScoreRecording } from "./hooks/useScoreRecording";
import { useScoreUpgradeGuard } from "./hooks/useScoreUpgradeGuard";
import { useUpdateCheck } from "./hooks/useUpdateCheck";
import { useV1ToV2UpgradePreferences } from "./hooks/useV1ToV2UpgradePreferences";
import {
  defaultLanguage,
  uiText,
  type LanguageCode,
} from "./i18n/uiText";
import { shouldBlockLocalSongDeletion } from "./lib/libraryDeletionBlocking";
import { getLibrarySongName } from "./lib/libraryCollections";
import {
  synchronizeRemovedLibrarySongsWithPlayback,
  type RemovedLibrarySong,
} from "./lib/missingScorePlaybackSync";
import { shouldStopPlaybackForRemovedSong } from "./lib/missingScorePlaybackActivity";
import { runScoreUpgradePlaybackStartGuard } from "./lib/scoreUpgradePlaybackGuard";
import type { LibrarySongId } from "./types/library";
import "./tailwind.css";
import "../font/iconfont.css";
import "./App.css";

function preventMiddleMouseAutoscroll(event: ReactMouseEvent<HTMLElement>) {
  if (event.button === 1) {
    event.preventDefault();
  }
}

function App() {
  const stopPreviewRef = useRef<() => void>(() => {});
  const confirmBeforeExitRef = useRef(true);
  const fileLogContextRef = useRef<Record<string, unknown>>({});
  const [language, setLanguage] = useState<LanguageCode>(defaultLanguage);
  const [activeSection, setActiveSection] = useState<AppSection>("Library");
  const [confirmBeforeExit, setConfirmBeforeExit] = useState(true);
  const [appNotice, setAppNotice] = useState<{
    id: number;
    message: string;
  } | null>(null);
  const [isAppNoticeOpen, setIsAppNoticeOpen] = useState(false);
  const text = uiText[language];
  const appFileLogger = useAppFileLogger(language);
  const updateCheck = useUpdateCheck({
    appendDetailedLog: appFileLogger.appendDetailedLog,
  });
  const themeMode = useThemeMode();
  const accentColor = useAccentColor(themeMode.resolvedTheme);
  const uiScale = useUiScale();
  const appendDetailedLogRef = useRef(appFileLogger.appendDetailedLog);
  const missingLocalSongsRemovedRef = useRef<
    (removedSongs: RemovedLibrarySong[]) => void
  >(() => {});
  const missingPlaybackSongRemovalRef = useRef<
    (songId: LibrarySongId) => void
  >(() => {});
  const warmPlaybackPlanRef = useRef<(songIndex: number) => void>(() => {});

  useEffect(() => {
    appendDetailedLogRef.current = appFileLogger.appendDetailedLog;
  }, [appFileLogger.appendDetailedLog]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.info("[startup] App mounted", `${performance.now().toFixed(1)}ms`);
    }
  }, []);

  const { appendLog, logEntries } = usePlaybackLog(
    [uiText[defaultLanguage].logs.appReady],
    {
      onAppend: (entry) => {
        appFileLogger.appendDetailedLog({
          details: fileLogContextRef.current,
          message: entry,
          source: "ui-log",
        });
      },
    },
  );
  const alwaysOnTop = useAlwaysOnTop({
    appendDetailedLog: appFileLogger.appendDetailedLog,
    appendLog,
    showNotice: showAppNotice,
    text: text.logs,
  });
  const playbackShortcutsController = usePlaybackShortcuts({
    appendLog,
    showNotice: showAppNotice,
    text,
  });
  const keyMappingController = useKeyMapping();
  const { applyKeyMapping, keyMapping } = keyMappingController;
  const v1ToV2UpgradePreferences =
    useV1ToV2UpgradePreferences();
  const scoreLibrary = useScoreLibrary({
    appendLog,
    onBeforeLibraryMutation: () => stopPreviewRef.current(),
    onBeforeMissingPlaybackSongRemoval: (songId) =>
      missingPlaybackSongRemovalRef.current(songId),
    onMissingLocalSongsRemoved: (removedSongs) =>
      missingLocalSongsRemovedRef.current(removedSongs),
    showNotice: showAppNotice,
    text,
  });
  const scoreRecording = useScoreRecording({
    appendLog,
    keyMapping,
    saveRecordedSong: async (song) => {
      const librarySong = await scoreLibrary.handleSaveRecordedSong(song);
      const songIndex = scoreLibrary.librarySongsRef.current.findIndex(
        (candidate) => candidate.id === librarySong.id,
      );

      if (songIndex >= 0) {
        warmPlaybackPlanRef.current(songIndex);
      }

      return librarySong;
    },
    showNotice: showAppNotice,
    text: text.scoreRecording,
  });
  const playbackOrder = usePlaybackOrder();
  const playbackQueue = usePlaybackQueue({
    appendLog,
    librarySongsRef: scoreLibrary.librarySongsRef,
    showNotice: showAppNotice,
    text: text.logs,
  });
  missingLocalSongsRemovedRef.current = (removedSongs) => {
    synchronizeRemovedLibrarySongsWithPlayback(removedSongs, {
      removeSongFromPlaybackContext:
        playbackOrder.removeSongFromPlaybackContext,
      removeSongIndices: playbackQueue.removeSongIndices,
    });
  };
  function handlePlaybackSongIndexChange(songIndex: number | null) {
    scoreLibrary.setPlaybackSongIndex(songIndex);
    scoreLibrary.setSelectedSongIndex(songIndex);
  }
  const previewPlayback = usePreviewPlayback({
    advanceQueuePlayback: playbackQueue.advanceQueuePlayback,
    appendLog,
    currentSelectedSong: scoreLibrary.currentSelectedSong,
    getPlaybackOrderNextSongIndex: (options) =>
      playbackOrder.getNextPlaybackOrderSongIndex({
        ...options,
        librarySongs: scoreLibrary.librarySongs,
      }),
    librarySongsRef: scoreLibrary.librarySongsRef,
    peekNextQueueItemAfterCurrent: playbackQueue.peekNextQueueItemAfterCurrent,
    resolveSongForPlayback: scoreLibrary.resolveSongForPlayback,
    selectedSongIndex: scoreLibrary.selectedSongIndex,
    setSelectedSongIndex: handlePlaybackSongIndexChange,
    startQueuePlayback: playbackQueue.startQueuePlayback,
    text,
  });
  const [showCustomInstruments, setShowCustomInstruments] = useState(false);
  const experimentalInput = useExperimentalInput({
    advanceQueuePlayback: playbackQueue.advanceQueuePlayback,
    appendLog,
    currentSong: scoreLibrary.currentSelectedSong,
    currentPlaybackSongIndex: scoreLibrary.playbackSongIndex,
    getPlaybackOrderNextSongIndex: (options) =>
      playbackOrder.getNextPlaybackOrderSongIndex({
        ...options,
        librarySongs: scoreLibrary.librarySongs,
      }),
    getSongIdentityForPlayback: (songIndex) =>
      scoreLibrary.librarySongsRef.current[songIndex]?.id ?? null,
    librarySongsRef: scoreLibrary.librarySongsRef,
    isShuffleEnabled: previewPlayback.isShuffleEnabled,
    keyMapping,
    noteIntervalDelayMs: previewPlayback.noteIntervalDelayMs,
    playbackMode: previewPlayback.playbackMode,
    playbackSpeed: previewPlayback.playbackSpeed,
    peekNextQueueItemAfterCurrent:
      playbackQueue.peekNextQueueItemAfterCurrent,
    resolveSongForPlayback: scoreLibrary.resolveSongForPlayback,
    resolveSongForWarmPreparation:
      scoreLibrary.resolveSongForWarmPreparation,
    selectedSongIndex: scoreLibrary.selectedSongIndex,
    setRequestedPlaybackSongIndex: scoreLibrary.setPlaybackSongIndex,
    setSelectedSongIndex: handlePlaybackSongIndexChange,
    showNotice: showAppNotice,
    startQueuePlayback: playbackQueue.startQueuePlayback,
    stopPreviewPlayback: previewPlayback.stopCurrentPreview,
    text,
  });
  warmPlaybackPlanRef.current = (songIndex) => {
    void experimentalInput.handlePrepareExperimentalSong(songIndex);
  };

  function warmPlaybackPlan(songIndex: number) {
    warmPlaybackPlanRef.current(songIndex);
  }

  function handleLibrarySongSelection(songIndex: number) {
    scoreLibrary.handleSelectImportedSong(songIndex);
    warmPlaybackPlan(songIndex);
  }

  function handleAddSongToQueue(songIndex: number) {
    void playbackCoordinator.handleAddSongToQueue(
      songIndex, !scoreLibrary.getIsScoreUpgradeInProgress(),
    );
    warmPlaybackPlan(songIndex);
  }

  function handlePlaySongNext(songIndex: number) {
    void playbackCoordinator.handlePlaySongNext(
      songIndex, !scoreLibrary.getIsScoreUpgradeInProgress(),
    );
    warmPlaybackPlan(songIndex);
  }
  const appPersistence = useAppPersistence({
    accentColor: accentColor.accentColor,
    appendDetailedLog: appFileLogger.appendDetailedLog,
    appendLog,
    applyAlwaysOnTop: alwaysOnTop.applyPersistedPreference,
    applyAccentColor: accentColor.applyPersistedAccentColor,
    applyConfirmBeforeExit: handleConfirmBeforeExitChange,
    applyExperimentalInputPreferences:
      experimentalInput.applyExperimentalInputPreferences,
    applyKeyMapping,
    applyPlaybackSettings: previewPlayback.applyPlaybackSettings,
    previewAudio: previewPlayback.previewAudio,
    applyPlaybackShortcuts: playbackShortcutsController.setPlaybackShortcuts,
    applyScoreLibrary: scoreLibrary.applyScoreLibrary,
    applyThemeMode: themeMode.applyPersistedThemeMode,
    applyUiScale: uiScale.applyPersistedUiScale,
    applyV1ToV2UpgradePreferences:
      v1ToV2UpgradePreferences.applyPersistedPreferences,
    canSaveAppData: scoreLibrary.hasLoadedBuiltInSongs,
    confirmBeforeExit,
    experimentalInputEnabled: experimentalInput.experimentalInputEnabled,
    experimentalInputMode: experimentalInput.experimentalInputMode,
    isShuffleEnabled: previewPlayback.isShuffleEnabled,
    keyMapping,
    language,
    librarySongs: scoreLibrary.localLibrarySongs,
    librarySorting: scoreLibrary.librarySortingPreferences,
    libraryOrderRevision: scoreLibrary.libraryOrderRevision,
    likedSongs: scoreLibrary.likedSongs,
    migrationFallbackSongs: scoreLibrary.migrationFallbackSongs,
    noteIntervalDelayMs: previewPlayback.noteIntervalDelayMs,
    playbackMode: previewPlayback.playbackMode,
    playbackShortcuts: playbackShortcutsController.playbackShortcuts,
    playbackSpeed: previewPlayback.playbackSpeed,
    persistedAlwaysOnTop: alwaysOnTop.persistedAlwaysOnTop,
    playlists: scoreLibrary.playlists,
    selectedLibraryCategory: scoreLibrary.selectedLibraryCategory,
    selectedPlaylistId: scoreLibrary.selectedPlaylistId,
    selectedSongIndex: scoreLibrary.persistedSelectedSongIndex,
    selectedWindowHwnd: experimentalInput.selectedWindowHwnd,
    selectedWindowSnapshot: experimentalInput.selectedWindowSnapshot,
    setLanguage,
    showNotice: showAppNotice,
    targetWindowCompatibilityProfile:
      experimentalInput.targetWindowCompatibilityProfile,
    targetWindowKeyHoldMs: experimentalInput.targetWindowKeyHoldMs,
    targetWindowMessageMethod: experimentalInput.targetWindowMessageMethod,
    themeMode: themeMode.themeMode,
    text: text.logs,
    uiScale: uiScale.uiScale,
    validCollectionSongIds: scoreLibrary.validCollectionSongIds,
    v1ToV2UpgradePreferences:
      v1ToV2UpgradePreferences.preferences,
  });
  useEffect(() => {
    if (appPersistence.hasLoadedAppData) {
      void alwaysOnTop.initializeNativeState();
    }
  }, [
    alwaysOnTop.initializeNativeState,
    appPersistence.hasLoadedAppData,
  ]);
  const playbackOutput = usePlaybackOutput({
    experimentalInput,
    hasQueuedSong: playbackQueue.getFirstQueueItem() !== null,
    previewPlayback,
    text: text.bottomPlayer,
  });
  const playerScoreVisualization = usePlayerScoreVisualization({
    currentSongId: scoreLibrary.currentPlaybackSong?.id ?? null,
    currentSongIndex: scoreLibrary.playbackSongIndex,
    isInlinePreviewActive: activeSection === "Playback",
    preloadSong: scoreLibrary.preloadSong,
  });
  missingPlaybackSongRemovalRef.current = (removedPlaybackSongId) => {
    if (
      shouldStopPlaybackForRemovedSong({
        activePlaybackSongIds: [
          previewPlayback.getActivePreviewPlaybackSongId(),
          experimentalInput.getActiveForegroundPlaybackSongId(),
          experimentalInput.getActiveManualPlaybackSongId(),
          experimentalInput.getActiveTargetWindowPlaybackSongId(),
        ],
        removedPlaybackSongId,
      })
    ) {
      playbackOutput.onStop();
    }
  };
  const playbackCoordinator = usePlaybackCoordinator({
    appendLog,
    experimentalInput,
    getActivePreviewPlaybackSongId: previewPlayback.getActivePreviewPlaybackSongId,
    onManualNextDecision: (details) =>
      appFileLogger.appendDetailedLog({
        details,
        message: "Manual next decision",
        source: "playback",
      }),
    playbackOrder,
    playbackOutput,
    playbackQueue,
    scoreLibrary,
    text,
  });
  const isLocalSongDeleteBlocked = shouldBlockLocalSongDeletion({
    isBackgroundHandoffPending: experimentalInput.isBackgroundHandoffPending,
    isForegroundStartPending: experimentalInput.isForegroundStartPending,
    isImportedScoreReconciliationInProgress:
      appPersistence.isImportedScoreReconciliationInProgress,
  });
  const libraryDialogs = useLibraryDialogs({
    librarySongs: scoreLibrary.librarySongs,
    onDeleteLocalSong: playbackCoordinator.handleDeleteLocalSong,
    onDeletePlaylist: scoreLibrary.handleDeletePlaylist,
    onRenamePlaylist: scoreLibrary.handleRenamePlaylist,
    playlists: scoreLibrary.playlists,
    isLocalSongDeleteBlocked,
    selectedSongId: scoreLibrary.selectedSongId,
    text: text.library,
  });
  const [queueOpen, setQueueOpen] = useState(false);
  const [isLibrarySearchToolbarVisible, setIsLibrarySearchToolbarVisible] =
    useState(true);
  const multiSelect = useMultiSelect(JSON.stringify([
    scoreLibrary.selectedLibraryCategory,
    scoreLibrary.selectedLibraryCategory === "playlists" ? scoreLibrary.selectedPlaylistId : null,
  ]));

  const [isCreatingPlaylistFromSidebar, setIsCreatingPlaylistFromSidebar] =
    useState(false);
  const isAnyPlaybackActive =
    previewPlayback.playbackState === "playing" ||
    previewPlayback.playbackState === "paused" ||
    experimentalInput.foregroundPlaybackState === "countdown" ||
    experimentalInput.foregroundPlaybackState === "playing" ||
    experimentalInput.foregroundPlaybackState === "paused" ||
    experimentalInput.isForegroundStartPending ||
    experimentalInput.manualPlaybackState === "starting" ||
    experimentalInput.manualPlaybackState === "active" ||
    experimentalInput.manualPlaybackState === "tail" ||
    experimentalInput.isExperimentalPlaybackRunning;
  const scoreUpgradeGuard = useScoreUpgradeGuard({
    appendLog,
    isAnyPlaybackActive,
    isImportedScoreReconciliationInProgress:
      appPersistence.isImportedScoreReconciliationInProgress,
    showNotice: showAppNotice,
    text: text.logs,
  });
  const appExitFlow = useAppExitFlow({
    appendDetailedLogRef,
    appendLog,
    confirmBeforeExitRef,
    fileLogContextRef,
    onConfirmBeforeExitChange: handleConfirmBeforeExitChange,
    persistConfirmBeforeExit: appPersistence.saveConfirmBeforeExitPreference,
    showAppNotice,
    text,
  });
  const scoreFileDrop = useScoreFileDrop({
    isImportDisabled: isAnyPlaybackActive,
    isSuppressed: showCustomInstruments,
    onFiles: (files) => {
      if (!isAnyPlaybackActive) {
        setActiveSection("Library");
        scoreLibrary.handleLibraryCategoryChange("local-imports");
      }

      handleImportScoreFiles(files);
    },
  });

  useEffect(() => {
    stopPreviewRef.current = playbackCoordinator.handleStopPlayback;
  }, [playbackCoordinator.handleStopPlayback]);

  useEffect(() => {
    fileLogContextRef.current = {
      activeSection,
      isExperimentalInputEnabled: experimentalInput.experimentalInputEnabled,
      language,
      noteIntervalDelayMs: playbackOutput.noteIntervalDelayMs,
      outputMode: playbackOutput.mode,
      playbackMode: playbackOutput.playbackMode,
      playbackSpeed: playbackOutput.playbackSpeed,
      playbackState: playbackOutput.playbackState,
      selectedSongIndex: scoreLibrary.selectedSongIndex,
      selectedSongName:
        scoreLibrary.currentSelectedSong === null
          ? null
          : getLibrarySongName(scoreLibrary.currentSelectedSong),
      targetWindowCompatibilityProfile:
        experimentalInput.targetWindowCompatibilityProfile,
      targetWindowHwnd: experimentalInput.selectedWindowHwnd,
    };
  });

  useEffect(() => {
    playbackShortcutsController.setPlaybackHotkeyControls({
      manualStep: {
        begin: (source) => {
          runScoreUpgradePlaybackStartGuard({
            getIsScoreUpgradeInProgress:
              scoreLibrary.getIsScoreUpgradeInProgress,
            onBlocked: scoreUpgradeGuard.reportPlaybackStartBlocked,
            onStart: () => {
              if (
                playbackOutput.canManualStep &&
                !playbackCoordinator.isCurrentSongLoading
              ) {
                playbackOutput.onManualStepHoldBegin(source);
              }
            },
          });
        },
        end: playbackOutput.onManualStepHoldEnd,
      },
      next: () => {
        runScoreUpgradePlaybackStartGuard({
          getIsScoreUpgradeInProgress:
            scoreLibrary.getIsScoreUpgradeInProgress,
          onBlocked: scoreUpgradeGuard.reportPlaybackStartBlocked,
          onStart: playbackCoordinator.handleNextPlayback,
        });
      },
      pauseResume: () => {
        if (playbackOutput.playbackState === "playing") {
          playbackOutput.onPause();
          return;
        }

        runScoreUpgradePlaybackStartGuard({
          getIsScoreUpgradeInProgress:
            scoreLibrary.getIsScoreUpgradeInProgress,
          onBlocked: scoreUpgradeGuard.reportPlaybackStartBlocked,
          onStart: () => {
            if (playbackOutput.playbackState === "paused") {
              playbackOutput.onResume();
              return;
            }

            if (playbackCoordinator.canPlay) {
              void playbackCoordinator.handleBottomPlayerPlay();
            }
          },
        });
      },
      stop: playbackCoordinator.handleStopPlayback,
    });
  });

  function showAppNotice(message: string) {
    setAppNotice((currentNotice) => ({
      id: (currentNotice?.id ?? 0) + 1,
      message,
    }));
    setIsAppNoticeOpen(true);
  }

  async function handleOpenUserManual() {
    try {
      await openUrl(USER_MANUAL_URL);
    } catch (error) {
      console.warn("Failed to open user manual.", error);
    }
  }

  function handleImportScoreFiles(files: File[]) {
    if (isAnyPlaybackActive) {
      appendLog(text.logs.importBlockedDuringPlayback);
      return;
    }

    void scoreLibrary.handleImportScoreFiles(files);
  }

  function handleConfirmBeforeExitChange(nextConfirmBeforeExit: boolean) {
    confirmBeforeExitRef.current = nextConfirmBeforeExit;
    setConfirmBeforeExit(nextConfirmBeforeExit);
  }

  function renderActiveSection() {
    if (activeSection === "Library") {
      return (
        <LibrarySection
          multiSelect={multiSelect}
          libraryDialogs={libraryDialogs}
          playbackCoordinator={playbackCoordinator}
          playbackOutput={playbackOutput}
          previewPlayback={previewPlayback}
          scoreLibrary={scoreLibrary}
          scoreUpgradeGuard={scoreUpgradeGuard}
          experimentalInput={experimentalInput}
          v1ToV2UpgradePreferences={v1ToV2UpgradePreferences}
          isAppDataLoaded={appPersistence.hasLoadedAppData}
          isAnyPlaybackActive={isAnyPlaybackActive}
          isLocalSongDeleteBlocked={isLocalSongDeleteBlocked}
          isQueueOpen={queueOpen}
          onAddSongToQueue={handleAddSongToQueue}
          onPlaySongNext={handlePlaySongNext}
          onImportFiles={handleImportScoreFiles}
          onPrepareSong={warmPlaybackPlan}
          onCreatePlaylistRequest={() => setIsCreatingPlaylistFromSidebar(true)}
          onSearchToolbarVisibilityChange={setIsLibrarySearchToolbarVisible}
          onSelectSong={handleLibrarySongSelection}
          onNotice={showAppNotice}
          text={text.library}
        />
      );
    }

    if (activeSection === "Recording") {
      return (
        <RecordingSection
          scoreRecording={scoreRecording}
          text={text.scoreRecording}
        />
      );
    }

    if (activeSection === "Playback") {
      return (
        <PlaybackSection
          playbackOutput={playbackOutput}
          playerScoreVisualization={playerScoreVisualization}
          text={text.playbackScorePreview}
        />
      );
    }

    if (activeSection === "Logs") {
      return <LogsSection entries={logEntries} text={text.logs} />;
    }

    if (activeSection === "Settings") {
      return (
        <SettingsSection
          accentColor={accentColor}
          appFileLogger={appFileLogger}
          confirmBeforeExit={confirmBeforeExit}
          experimentalInput={experimentalInput}
          isConfirmBeforeExitSaving={appExitFlow.isConfirmBeforeExitSaving}
          keyMappingController={keyMappingController}
          language={language}
          onConfirmBeforeExitChange={
            appExitFlow.handleConfirmBeforeExitSettingChange
          }
          onLanguageChange={setLanguage}
          playbackShortcutsController={playbackShortcutsController}
          text={text.settings}
          themeMode={themeMode}
          uiScale={uiScale}
          updateCheck={updateCheck}
        />
      );
    }

    return null;
  }

  return (
    <main
      className="app-shell"
      onDragEnter={scoreFileDrop.handleDragEnter}
      onDragLeave={scoreFileDrop.handleDragLeave}
      onDragOver={scoreFileDrop.handleDragOver}
      onDrop={scoreFileDrop.handleDrop}
      onAuxClickCapture={preventMiddleMouseAutoscroll}
      onMouseDownCapture={preventMiddleMouseAutoscroll}
    >
      <AppSidebar
        activeSection={activeSection}
        onCreatePlaylistRequest={() => {
          setActiveSection("Library");
          setIsCreatingPlaylistFromSidebar(true);
        }}
        onLibraryCategorySelect={(category) => {
          setActiveSection("Library");
          scoreLibrary.handleLibraryCategoryChange(category);
        }}
        onPlaylistSelect={(playlistId) => {
          setActiveSection("Library");
          scoreLibrary.handleLibraryCategoryChange("playlists");
          scoreLibrary.setSelectedPlaylistId(playlistId);
        }}
        onSectionChange={setActiveSection}
        onUpdateClick={updateCheck.openUpdateDialog}
        playlists={scoreLibrary.playlists}
        selectedLibraryCategory={scoreLibrary.selectedLibraryCategory}
        selectedPlaylistId={scoreLibrary.selectedPlaylistId}
        text={text}
        updateInfo={updateCheck.updateInfo}
      />

      <section className="workspace-shell" aria-label={text.app.contentAria}>
        <WorkspaceHeader
          activeSection={activeSection}
          libraryCategory={scoreLibrary.selectedLibraryCategory}
          selectedPlaylist={scoreLibrary.selectedPlaylist}
          isAlwaysOnTop={alwaysOnTop.isAlwaysOnTop}
          isAlwaysOnTopReady={alwaysOnTop.isReady}
          isAlwaysOnTopUpdating={alwaysOnTop.isUpdating}
          onAlwaysOnTopToggle={() => {
            void alwaysOnTop.toggle();
          }}
          onLogsClick={() => setActiveSection("Logs")}
          onSettingsClick={() => setActiveSection("Settings")}
          onUserManualClick={handleOpenUserManual}
          search={{
            isToolbarVisible: isLibrarySearchToolbarVisible,
            onQueryChange: scoreLibrary.setSearchQuery,
            query: scoreLibrary.searchQuery,
          }}
          text={text}
        />

        <div
          className={`app-layout app-layout-${activeSection.toLowerCase()}`}
        >
          {renderActiveSection()}
        </div>
      </section>

      <AppNoticeToast
        message={appNotice?.message ?? null}
        noticeKey={appNotice?.id ?? 0}
        open={isAppNoticeOpen}
        onOpenChange={setIsAppNoticeOpen}
      />



      {scoreFileDrop.isDragging ? (
        <ScoreDropOverlay
          isImportDisabled={isAnyPlaybackActive}
          text={text.dragImport}
        />
      ) : null}

      <ConfirmDialog
        cancelLabel={text.library.cancelDelete}
        confirmLabel={text.library.confirmDelete}
        description={libraryDialogs.deleteDialogDescription}
        isConfirming={libraryDialogs.isDeleteInProgress}
        open={libraryDialogs.isDeleteDialogOpen}
        title={libraryDialogs.deleteDialogTitle}
        variant="danger"
        onCancel={libraryDialogs.cancelDelete}
        onConfirm={libraryDialogs.confirmDelete}
        onOpenChange={libraryDialogs.handleDeleteDialogOpenChange}
      />

      <AppExitConfirmDialog
        dialog={appExitFlow.closeConfirmDialog}
        isConfirming={appExitFlow.isCloseConfirmSaving}
        onCancel={appExitFlow.dismissCloseConfirmationDialog}
        onConfirm={appExitFlow.handleConfirmAppClose}
        onDoNotAskAgainChange={
          appExitFlow.handleCloseConfirmDoNotAskAgainChange
        }
        onOpenChange={appExitFlow.handleCloseConfirmDialogOpenChange}
        text={text.closeConfirm}
      />

      {libraryDialogs.pendingRenamePlaylist ? (
        <RenamePlaylistDialog
          initialName={libraryDialogs.pendingRenamePlaylist.playlistName}
          onClose={libraryDialogs.cancelRename}
          onRename={libraryDialogs.confirmRename}
          text={text.library}
        />
      ) : null}

      {updateCheck.isUpdateDialogOpen && updateCheck.updateInfo !== null ? (
        <UpdateDialog
          onClose={updateCheck.closeUpdateDialog}
          onDownload={updateCheck.openUpdateReleasePage}
          onIgnore={updateCheck.ignoreCurrentUpdate}
          text={text.updateDialog}
          updateInfo={updateCheck.updateInfo}
        />
      ) : null}

      <PlayerScoreVisualizer
        followsProgress={playbackOutput.visualizationFollowsProgress}
        hasLoadFailed={playerScoreVisualization.hasLoadFailed}
        isLoading={playerScoreVisualization.isLoading}
        isOpen={playerScoreVisualization.isOpen}
        noteIntervalDelayMs={playbackOutput.noteIntervalDelayMs}
        onClose={playerScoreVisualization.close}
        playbackSpeed={playbackOutput.playbackSpeed}
        progress={playbackOutput.progress}
        showsActiveKeys={playbackOutput.visualizationShowsActiveKeys}
        song={playerScoreVisualization.resolvedSong}
        songTitle={
          scoreLibrary.currentPlaybackSong === null
            ? ""
            : getLibrarySongName(scoreLibrary.currentPlaybackSong)
        }
        text={text.playerScoreVisualization}
        timingMode={playbackOutput.visualizationTimingMode}
      />
      {showCustomInstruments && (
        <CustomInstrumentDialog
          language={language}
          instruments={previewPlayback.customInstruments ?? []}
          catalogError={previewPlayback.customInstrumentError}
          onChange={previewPlayback.setCustomInstruments}
          onClose={() => setShowCustomInstruments(false)}
          audition={previewPlayback.auditionSample}
          stopAudition={previewPlayback.stopAudition}
          audible={!playbackOutput.isRealInputOutput && previewPlayback.isPreviewAudioEnabled && previewPlayback.previewAudio.volume > 0}
        />
      )}
      <BottomPlayer
        customInstrumentMenu={{
          items: previewPlayback.customInstruments?.filter(item => !item.disabled) ?? [],
          text: customInstrumentText[language],
          onManage: () => {
            scoreFileDrop.resetDragState();
            setShowCustomInstruments(true);
          },
        }}
        canManualStep={playbackOutput.canManualStep}
        canPlay={playbackCoordinator.canPlay}
        canSeek={playbackOutput.canSeek}
        canStop={playbackCoordinator.canStop}
        canOpenVisualization={playerScoreVisualization.canOpen}
        currentSong={scoreLibrary.currentPlaybackSong}
        isCurrentSongLoading={playbackCoordinator.isCurrentSongLoading}
        isPreviewAudioEnabled={previewPlayback.isPreviewAudioEnabled}
        isRealInputOutput={playbackOutput.isRealInputOutput}
        isShuffleEnabled={playbackOutput.isShuffleEnabled}
        isVisualizationOpen={playerScoreVisualization.isOpen}
        manualState={playbackOutput.manualState}
        noteIntervalDelayMs={playbackOutput.noteIntervalDelayMs}
        onNoteIntervalDelayChange={playbackOutput.onNoteIntervalDelayChange}
        onNext={playbackCoordinator.handleNextPlayback}
        onVisualizationClose={playerScoreVisualization.close}
        onVisualizationOpen={playerScoreVisualization.open}
        onPause={playbackOutput.onPause}
        onPreviewAudioToggle={previewPlayback.handlePreviewAudioToggle}
        onPreviewVolumeChange={previewPlayback.handlePreviewVolumeChange}
        previewVolume={previewPlayback.previewAudio.volume}
        onPreviewInstrumentChange={previewPlayback.handlePreviewInstrumentChange}
        onManualStep={playbackOutput.onManualStep}
        onManualStepHoldBegin={playbackOutput.onManualStepHoldBegin}
        onManualStepHoldEnd={playbackOutput.onManualStepHoldEnd}
        onPlayQueueItem={playbackCoordinator.handlePlayQueueItem}
        onPlay={playbackCoordinator.handleBottomPlayerPlay}
        onPlaybackSpeedChange={playbackOutput.onPlaybackSpeedChange}
        onQueueClear={playbackCoordinator.handleQueueClear}
        onQueueItemRemove={playbackCoordinator.handleQueueItemRemove}
        onQueueToggle={() => setQueueOpen((isOpen) => !isOpen)}
        onQueueClose={() => setQueueOpen(false)}
        onRepeatModeCycle={playbackOutput.onRepeatModeCycle}
        onResume={playbackOutput.onResume}
        onSeek={(timeMs) => {
          appFileLogger.appendDetailedLog({
            details: {
              ...fileLogContextRef.current,
              seekTargetMs: Math.round(timeMs),
            },
            message:
              playbackOutput.playbackState === "finished"
                ? "Progress seek requested after finish"
                : "Progress seek requested",
            source: "playback",
          });
          playbackOutput.onSeek(timeMs);
        }}
        onShuffleToggle={playbackOutput.onShuffleToggle}
        onStop={playbackCoordinator.handleStopPlayback}
        outputModeLabel={playbackOutput.outputModeLabel}
        playbackMode={playbackOutput.playbackMode}
        playbackState={playbackOutput.playbackState}
        playbackSpeed={playbackOutput.playbackSpeed}
        progress={playbackOutput.progress}
        previewInstrument={previewPlayback.previewInstrument}
        queueItems={playbackQueue.queueItems}
        queueOpen={queueOpen}
        songs={scoreLibrary.librarySongs}
        text={text.bottomPlayer}
      />
      {isCreatingPlaylistFromSidebar ? (
        <CreatePlaylistDialog
          onClose={() => setIsCreatingPlaylistFromSidebar(false)}
          onCreate={(playlistName) => {
            scoreLibrary.handleCreatePlaylist(playlistName);
            setActiveSection("Library");
            setIsCreatingPlaylistFromSidebar(false);
          }}
          text={text.library}
        />
      ) : null}
    </main>
  );
}

export default App;
