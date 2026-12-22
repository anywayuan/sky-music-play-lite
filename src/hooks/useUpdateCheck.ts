import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useEffect, useRef, useState } from "react";
import {
  ALLOWED_RELEASE_URL_PREFIX,
  UPDATE_MANIFEST_URL,
  UPDATE_RELEASE_REDIRECT_URL,
} from "../config/update";
import {
  checkForUpdate,
  checkForUpdateResult,
  type UpdateInfo,
} from "../lib/updateCheck";
import { ignoreUpdate, isUpdateIgnored } from "../lib/updateIgnore";

export type ManualUpdateCheckStatus =
  | "idle"
  | "checking"
  | "available"
  | "up-to-date"
  | "failed";

export function useUpdateCheck() {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isUpdateDialogOpen, setIsUpdateDialogOpen] = useState(false);
  const [manualUpdateCheckStatus, setManualUpdateCheckStatus] =
    useState<ManualUpdateCheckStatus>("idle");
  const isManualUpdateCheckInFlightRef = useRef(false);

  useEffect(() => {
    let isCancelled = false;

    async function loadUpdateInfo() {
      try {
        const currentVersion = await getVersion();
        const nextUpdateInfo = await checkForUpdate({
          allowedReleaseUrlPrefix: ALLOWED_RELEASE_URL_PREFIX,
          currentVersion,
          manifestUrl: UPDATE_MANIFEST_URL,
          releaseRedirectUrl: UPDATE_RELEASE_REDIRECT_URL,
        });

        if (
          !isCancelled &&
          nextUpdateInfo !== null &&
          !isUpdateIgnored(nextUpdateInfo)
        ) {
          setUpdateInfo(nextUpdateInfo);
        }
      } catch (error) {
        console.warn("[update-check] startup check failed", error);
      }
    }

    void loadUpdateInfo();

    return () => {
      isCancelled = true;
    };
  }, []);

  async function checkForUpdates() {
    if (isManualUpdateCheckInFlightRef.current) {
      return;
    }

    isManualUpdateCheckInFlightRef.current = true;
    setManualUpdateCheckStatus("checking");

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
      } else if (result.status === "up-to-date") {
        setUpdateInfo(null);
        setManualUpdateCheckStatus("up-to-date");
      } else {
        setManualUpdateCheckStatus("failed");
      }
    } catch (error) {
      console.warn("[update-check] manual check failed", error);
      setManualUpdateCheckStatus("failed");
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
    manualUpdateCheckStatus,
    openUpdateDialog,
    openUpdateReleasePage,
    updateInfo,
  };
}
