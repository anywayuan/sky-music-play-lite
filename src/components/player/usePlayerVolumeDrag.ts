// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

type PlayerVolumeDragOptions = {
  isRealInputOutput: boolean;
  onPreviewVolumeChange: (volume: number) => void;
};

export function usePlayerVolumeDrag({
  isRealInputOutput,
  onPreviewVolumeChange,
}: PlayerVolumeDragOptions) {
  const [isVolumeDragging, setIsVolumeDragging] = useState(false);
  const volumeDragRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isRealInputOutput) {
      volumeDragRef.current?.abort();
      setIsVolumeDragging(false);
    }
    return () => volumeDragRef.current?.abort();
  }, [isRealInputOutput]);

  function handleVolumePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const track = event.currentTarget.getBoundingClientRect();
    const pointerId = event.pointerId;
    volumeDragRef.current?.abort();
    const listeners = new AbortController();
    volumeDragRef.current = listeners;
    const update = (clientY: number) => {
      const fraction = (track.bottom - clientY) / track.height;
      onPreviewVolumeChange(Math.round(100 * Math.max(0, Math.min(1, fraction))));
    };
    const finish = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pointerId) return;
      listeners.abort();
      setIsVolumeDragging(false);
    };
    const options = { signal: listeners.signal };
    window.addEventListener("pointermove", pointer => {
      if (pointer.pointerId === pointerId) update(pointer.clientY);
    }, options);
    window.addEventListener("pointerup", finish, options);
    window.addEventListener("pointercancel", finish, options);
    window.addEventListener("blur", () => {
      listeners.abort();
      setIsVolumeDragging(false);
    }, options);
    setIsVolumeDragging(true);
    update(event.clientY);
  }

  return {
    handleVolumePointerDown,
    isVolumeDragging,
  };
}
