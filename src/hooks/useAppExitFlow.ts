// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState } from "react";
import type { UiText } from "../i18n/uiText";
import {
  dismissExitConfirmationDialog,
  getExitCloseRequestDecision,
  openExitConfirmationDialog,
  runConfirmBeforeExitPreferenceChange,
  runExitConfirmationAction,
  runForceCloseAction,
  type ExitConfirmationDialogState,
} from "../lib/exitConfirmationFlow";
import { formatText } from "../lib/formatText";
import { forceCloseApp, type AppLogLevel } from "../lib/tauriApi";

type AppendDetailedLog = (entry: {
  details?: unknown;
  level?: AppLogLevel;
  message: string;
  source?: string;
}) => void;

type UseAppExitFlowOptions = {
  appendDetailedLogRef: { current: AppendDetailedLog };
  appendLog: (message: string) => void;
  confirmBeforeExitRef: { current: boolean };
  fileLogContextRef: { current: Record<string, unknown> };
  onConfirmBeforeExitChange: (nextConfirmBeforeExit: boolean) => void;
  persistConfirmBeforeExit: (nextConfirmBeforeExit: boolean) => Promise<void>;
  showAppNotice: (message: string) => void;
  text: Pick<UiText, "closeConfirm" | "logs">;
};

export function useAppExitFlow({
  appendDetailedLogRef,
  appendLog,
  confirmBeforeExitRef,
  fileLogContextRef,
  onConfirmBeforeExitChange,
  persistConfirmBeforeExit,
  showAppNotice,
  text,
}: UseAppExitFlowOptions) {
  const [closeConfirmDialog, setCloseConfirmDialog] =
    useState<ExitConfirmationDialogState>(dismissExitConfirmationDialog);
  const [isCloseConfirmSaving, setIsCloseConfirmSaving] = useState(false);
  const [isConfirmBeforeExitSaving, setIsConfirmBeforeExitSaving] =
    useState(false);
  const isClosingAfterConfirmRef = useRef(false);
  const closeConfirmationGuardRef = useRef({ current: false });
  const isCloseConfirmOpenRef = useRef(false);
  const confirmBeforeExitSettingGuardRef = useRef({ current: false });
  const isConfirmBeforeExitSavingRef = useRef(false);
  const closeRequestedUnlistenRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let isMounted = true;

    void getCurrentWindow()
      .onCloseRequested((event) => {
        const closeRequestDecision = getExitCloseRequestDecision({
          confirmBeforeExit: confirmBeforeExitRef.current,
          isDialogOpen: isCloseConfirmOpenRef.current,
          isExitInProgress: isClosingAfterConfirmRef.current,
          isPreferenceSaveInProgress: isConfirmBeforeExitSavingRef.current,
        });

        event.preventDefault();

        if (closeRequestDecision === "ignore") {
          return;
        }

        if (closeRequestDecision === "force-close") {
          void requestAppShutdown().catch(() => {});
          return;
        }

        openCloseConfirmationDialog();
        appendDetailedLogRef.current({
          details: fileLogContextRef.current,
          message: "Native close requested; confirmation dialog opened",
          source: "window",
        });
      })
      .then((unlistenCloseRequested) => {
        if (!isMounted) {
          unlistenCloseRequested();
          return;
        }

        closeRequestedUnlistenRef.current = unlistenCloseRequested;
      })
      .catch((error) => {
        appendDetailedLogRef.current({
          details: {
            error: String(error instanceof Error ? error.message : error),
          },
          level: "warn",
          message: "Failed to register close confirmation handler",
          source: "window",
        });
      });

    return () => {
      isMounted = false;
      closeRequestedUnlistenRef.current?.();
      closeRequestedUnlistenRef.current = null;
    };
  }, []);

  async function handleConfirmAppClose() {
    const result = await runExitConfirmationAction(
      closeConfirmationGuardRef.current,
      setIsCloseConfirmSaving,
      {
        doNotAskAgain: closeConfirmDialog.doNotAskAgain,
        exit: closeAppAfterConfirmation,
        persistConfirmBeforeExit: async (nextConfirmBeforeExit) => {
          await persistConfirmBeforeExit(nextConfirmBeforeExit);
          onConfirmBeforeExitChange(nextConfirmBeforeExit);
        },
      },
    );

    if (result.status === "preference-save-failed") {
      reportConfirmBeforeExitSaveFailure(result.error);
      return;
    }

    if (result.status === "exit-failed") {
      openCloseConfirmationDialog();
    }
  }

  async function closeAppAfterConfirmation() {
    dismissCloseConfirmationDialog();
    appendDetailedLogRef.current({
      details: fileLogContextRef.current,
      message: "Close confirmed",
      source: "window",
    });

    await requestAppShutdown();
  }

  async function requestAppShutdown() {
    const result = await runForceCloseAction(
      isClosingAfterConfirmRef,
      forceCloseApp,
    );

    if (result.status === "failure") {
      reportAppShutdownFailure(result.error);
      throw result.error;
    }
  }

  async function handleConfirmBeforeExitSettingChange(
    nextConfirmBeforeExit: boolean,
  ) {
    const result = await runConfirmBeforeExitPreferenceChange(
      confirmBeforeExitSettingGuardRef.current,
      setConfirmBeforeExitSavingState,
      {
        applyConfirmBeforeExit: onConfirmBeforeExitChange,
        nextConfirmBeforeExit,
        persistConfirmBeforeExit,
      },
    );

    if (result.status === "preference-save-failed") {
      reportConfirmBeforeExitSaveFailure(result.error);
    }
  }

  function setConfirmBeforeExitSavingState(isSaving: boolean) {
    isConfirmBeforeExitSavingRef.current = isSaving;
    setIsConfirmBeforeExitSaving(isSaving);
  }

  function reportConfirmBeforeExitSaveFailure(error: unknown) {
    const errorMessage = String(
      error instanceof Error ? error.message : error,
    );
    const message = formatText(text.logs.appDataSaveFailed, {
      error: errorMessage,
    });

    appendLog(message);
    showAppNotice(message);
    appendDetailedLogRef.current({
      details: { error: errorMessage },
      level: "error",
      message: "Failed to save exit confirmation preference",
      source: "window",
    });
  }

  function reportAppShutdownFailure(error: unknown) {
    const errorMessage = String(
      error instanceof Error ? error.message : error,
    );
    const message = text.closeConfirm.closeFailed;

    appendLog(message);
    showAppNotice(message);
    appendDetailedLogRef.current({
      details: { error: errorMessage },
      level: "error",
      message: "Force-close command failed",
      source: "window",
    });
  }

  function openCloseConfirmationDialog() {
    isCloseConfirmOpenRef.current = true;
    setCloseConfirmDialog(openExitConfirmationDialog());
  }

  function dismissCloseConfirmationDialog() {
    isCloseConfirmOpenRef.current = false;
    setCloseConfirmDialog(dismissExitConfirmationDialog());
  }

  function handleCloseConfirmDialogOpenChange(isOpen: boolean) {
    if (!isOpen) {
      dismissCloseConfirmationDialog();
    }
  }

  function handleCloseConfirmDoNotAskAgainChange(checked: boolean) {
    setCloseConfirmDialog((currentDialog) => ({
      ...currentDialog,
      doNotAskAgain: checked,
    }));
  }

  return {
    closeConfirmDialog,
    handleCloseConfirmDialogOpenChange,
    handleCloseConfirmDoNotAskAgainChange,
    handleConfirmAppClose,
    handleConfirmBeforeExitSettingChange,
    dismissCloseConfirmationDialog,
    isCloseConfirmSaving,
    isConfirmBeforeExitSaving,
  };
}
