// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import { useRef, useState, type DragEvent as ReactDragEvent } from "react";

type UseScoreFileDropOptions = {
  isImportDisabled: boolean;
  isSuppressed: boolean;
  onFiles: (files: File[]) => void;
};

export function useScoreFileDrop({
  isImportDisabled,
  isSuppressed,
  onFiles,
}: UseScoreFileDropOptions) {
  const dragDepthRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  function handleDragEnter(event: ReactDragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event)) {
      return;
    }

    event.preventDefault();
    if (isSuppressed) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect =
      isSuppressed || isImportDisabled ? "none" : "copy";
  }

  function handleDragLeave(event: ReactDragEvent<HTMLElement>) {
    if (isSuppressed || !hasDraggedFiles(event)) {
      return;
    }

    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);

    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event)) {
      return;
    }

    event.preventDefault();
    resetDragState();

    if (isSuppressed) return;

    const files = Array.from(event.dataTransfer.files);

    if (files.length === 0) {
      return;
    }

    onFiles(files);
  }

  function resetDragState() {
    dragDepthRef.current = 0;
    setIsDragging(false);
  }

  return {
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    isDragging,
    resetDragState,
  };
}

function hasDraggedFiles(event: ReactDragEvent<HTMLElement>) {
  return Array.from(event.dataTransfer.types).includes("Files");
}
