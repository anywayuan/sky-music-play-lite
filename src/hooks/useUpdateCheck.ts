import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import {
  ALLOWED_RELEASE_URL_PREFIX,
  RELEASES_PAGE_URL,
  UPDATE_MANIFEST_URL,
  UPDATE_RELEASE_REDIRECT_URL,
} from "../config/update";
import {
  checkForUpdateResult,
  type UpdateCheckFailure,
  type UpdateInfo,
} from "../lib/updateCheck";
import { ignoreUpdate, isUpdateIgnored } from "../lib/updateIgnore";
import type { AppLogLevel } from "../lib/tauriApi";

export type ManualUpdateCheckStatus =
  | "idle"
  | "checking"
  | "available"
  | "up-to-date"
  | "failed";

type AppendUpdateLog = (entry: {
  details?: unknown;
  level?: AppLogLevel;
  message: string;
  source?: string;
}) => void;

export function useUpdateCheck({
  appendDetailedLog,
}: {
  appendDetailedLog?: AppendUpdateLog;
} = {}) {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [manualUpdateCheckStatus, setManualUpdateCheckStatus] =
    useState<ManualUpdateCheckStatus>("idle");
  const [manualUpdateCheckFailure, setManualUpdateCheckFailure] = useState<
    UpdateCheckFailure[] | null
  >(null);
  const isManualUpdateCheckInFlightRef = useRef(false);

  useEffect(() => {
    let isCancelled = false;

    async function loadUpdateInfo() {
      try {
        const currentVersion = await getVersion();
        const result = await checkForUpdateResult({
          allowedReleaseUrlPrefix: ALLOWED_RELEASE_URL_PREFIX,
          currentVersion,
          manifestUrl: UPDATE_MANIFEST_URL,
          releaseRedirectUrl: UPDATE_RELEASE_REDIRECT_URL,
        });

        if (isCancelled) {
          return;
        }

        if (result.status === "available" && !isUpdateIgnored(result.update)) {
          setUpdateInfo(result.update);
        } else if (result.status === "failed") {
          appendDetailedLog?.({
            details: { failures: result.failures },
            level: "warn",
            message: "Startup update check failed",
            source: "update-check",
          });
        }
      } catch (error) {
        console.warn("[update-check] startup check failed", error);
        if (!isCancelled) {
          appendDetailedLog?.({
            details: {
              error: String(error),
              failures: [{ code: "unexpected", stage: "app" }],
            },
            level: "warn",
            message: "Startup update check failed",
            source: "update-check",
          });
        }
      }
    }

    void loadUpdateInfo();

    return () => {
      isCancelled = true;
    };
  }, [appendDetailedLog]);

  async function checkForUpdates() {
    if (isManualUpdateCheckInFlightRef.current) {
      return;
    }

    isManualUpdateCheckInFlightRef.current = true;
    setManualUpdateCheckStatus("checking");
    setManualUpdateCheckFailure(null);

    try {
      const currentVersion = await getVersion();
      const result = await checkForUpdateResult({
        allowedReleaseUrlPrefix: ALLOWED_RELEASE_URL_PREFIX,
        currentVersion,
        manifestUrl: UPDATE_MANIFEST_URL,
        releaseRedirectUrl: UPDATE_RELEASE_REDIRECT_URL,
      });

      if (result.status === "available") {
        setUpdateInfo(result.update);
        setIsUpdateDialogOpen(true);
        setManualUpdateCheckStatus("available");
        setManualUpdateCheckFailure(null);
      } else if (result.status === "up-to-date") {
        setUpdateInfo(null);
        setManualUpdateCheckStatus("up-to-date");
        setManualUpdateCheckFailure(null);
      } else {
        setManualUpdateCheckStatus("failed");
        setManualUpdateCheckFailure(result.failures);
        appendDetailedLog?.({
          details: { failures: result.failures },
          level: "warn",
          message: "Manual update check failed",
          source: "update-check",
        });
      }
    } catch (error) {
      console.warn("[update-check] manual check failed", error);
      setManualUpdateCheckStatus("failed");
      setManualUpdateCheckFailure([
        { code: "unexpected", stage: "app" },
      ]);
      appendDetailedLog?.({
        details: {
          error: String(error),
          failures: [{ code: "unexpected", stage: "app" }],
        },
        level: "warn",
        message: "Manual update check failed",
        source: "update-check",
      });
    } finally {
      isManualUpdateCheckInFlightRef.current = false;
    }
  }

  function openUpdateDialog() {
    if (updateInfo !== null) {
      setIsUpdateDialogOpen(true);
    }
  }

  function closeUpdateDialog() {
    setIsUpdateDialogOpen(false);
  }

  async function openUpdateReleasePage() {
    if (updateInfo === null) {
      return;
    }

    try {
      await openUrl(updateInfo.releaseUrl);
    } catch (error) {
      console.warn("Failed to open release page.", error);
    }
  }

  async function openReleasesPage() {
    try {
      await openUrl(RELEASES_PAGE_URL);
    } catch (error) {
      console.warn("Failed to open releases page.", error);
      appendDetailedLog?.({
        details: { error: String(error) },
        level: "warn",
        message: "Failed to open releases page",
        source: "update-check",
      });
    }
  }

  function ignoreCurrentUpdate() {
    if (updateInfo === null || updateInfo.updateKind !== "alpha") {
      return;
    }

    ignoreUpdate(updateInfo);
    setIsUpdateDialogOpen(false);
    setUpdateInfo(null);
  }

  return {
    checkForUpdates,
    closeUpdateDialog,
    ignoreCurrentUpdate,
    isUpdateDialogOpen,
    manualUpdateCheckFailure,
    manualUpdateCheckStatus,
    openUpdateDialog,
    openUpdateReleasePage,
    openReleasesPage,
    updateInfo,
  };
}
