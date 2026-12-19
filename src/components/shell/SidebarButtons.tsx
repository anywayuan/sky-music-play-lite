// SPDX-FileCopyrightText: 2026 Whitewind0987 and contributors
// SPDX-License-Identifier: GPL-3.0-only

import type { LucideIcon } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { AppSection } from "./appShellTypes";

const RIPPLE_EXIT_MS = 320;

type RippleState = {
  id: number;
  phase: "enter" | "hold" | "exit";
  size: number;
  x: number;
  y: number;
};

type SidebarNavButtonProps = {
  Icon: LucideIcon;
  isActive: boolean;
  isCompact?: boolean;
  label: string;
  onClick: () => void;
  section: AppSection;
};

type SidebarRippleButtonProps = {
  children: ReactNode;
  isCurrent?: boolean;
  className: string;
  onClick: () => void;
};

type SidebarCategoryButtonProps = {
  Icon: LucideIcon;
  isActive: boolean;
  label: string;
  onClick: () => void;
};

export function SidebarRippleButton({
  children,
  className,
  isCurrent = false,
  onClick,
}: SidebarRippleButtonProps) {
  const [ripple, setRipple] = useState<RippleState | null>(null);
  const [isPressing, setIsPressing] = useState(false);
  const cleanupTimerRef = useRef<number | null>(null);
  const holdFrameRef = useRef<number | null>(null);
  const rippleIdRef = useRef(0);

  useEffect(
    () => () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }

      if (holdFrameRef.current !== null) {
        window.cancelAnimationFrame(holdFrameRef.current);
      }
    },
    [],
  );

  function clearRippleCleanupTimer() {
    if (cleanupTimerRef.current === null) {
      return;
    }

    window.clearTimeout(cleanupTimerRef.current);
    cleanupTimerRef.current = null;
  }

  function clearRippleHoldFrame() {
    if (holdFrameRef.current === null) {
      return;
    }

    window.cancelAnimationFrame(holdFrameRef.current);
    holdFrameRef.current = null;
  }

  function addRipple(button: HTMLButtonElement, x: number, y: number) {
    const rect = button.getBoundingClientRect();
    const size = Math.hypot(rect.width, rect.height) * 2;
    const id = rippleIdRef.current;

    rippleIdRef.current += 1;
    clearRippleCleanupTimer();
    clearRippleHoldFrame();
    setIsPressing(true);
    setRipple({
      id,
      phase: "enter",
      size,
      x,
      y,
    });

    holdFrameRef.current = window.requestAnimationFrame(() => {
      holdFrameRef.current = null;
      setRipple((currentRipple) =>
        currentRipple?.id === id
          ? {
              ...currentRipple,
              phase: "hold",
            }
          : currentRipple,
      );
    });
  }

  function releaseRipple() {
    setIsPressing(false);
    clearRippleHoldFrame();
    setRipple((currentRipple) =>
      currentRipple
        ? {
            ...currentRipple,
            phase: "exit",
          }
        : currentRipple,
    );

    clearRippleCleanupTimer();
    cleanupTimerRef.current = window.setTimeout(() => {
      setRipple(null);
      cleanupTimerRef.current = null;
    }, RIPPLE_EXIT_MS);
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    addRipple(
      event.currentTarget,
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.repeat || (event.key !== "Enter" && event.key !== " ")) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();

    addRipple(event.currentTarget, rect.width / 2, rect.height / 2);
  }

  function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    releaseRipple();
  }

  return (
    <button
      className={`${className}${isPressing ? " is-pressing" : ""}`}
      type="button"
      aria-current={isCurrent ? "page" : undefined}
      onBlur={releaseRipple}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onPointerCancel={releaseRipple}
      onPointerDown={handlePointerDown}
      onPointerLeave={releaseRipple}
      onPointerUp={releaseRipple}
    >
      {children}
      <span className="sidebar-ripple-layer" aria-hidden="true">
        {ripple ? (
          <span
            className={`sidebar-ripple is-${ripple.phase}`}
            key={ripple.id}
            style={
              {
                "--sidebar-ripple-size": `${ripple.size}px`,
                "--sidebar-ripple-x": `${ripple.x}px`,
                "--sidebar-ripple-y": `${ripple.y}px`,
              } as CSSProperties
            }
          />
        ) : null}
      </span>
    </button>
  );
}

export function SidebarCategoryButton({
  Icon,
  isActive,
  label,
  onClick,
}: SidebarCategoryButtonProps) {
  return (
    <SidebarRippleButton
      className={`sidebar-link is-compact${isActive ? " is-active" : ""}`}
      isCurrent={isActive}
      onClick={onClick}
    >
      <span className="sidebar-link-content">
        <Icon
          className="sidebar-icon"
          aria-hidden="true"
          focusable="false"
        />
        <span className="sidebar-category-label">{label}</span>
      </span>
    </SidebarRippleButton>
  );
}

export function SidebarNavButton({
  Icon,
  isActive,
  isCompact = false,
  label,
  onClick,
  section,
}: SidebarNavButtonProps) {
  return (
    <SidebarRippleButton
      className={`sidebar-link${isCompact ? " is-compact" : ""}${
        isActive ? " is-active" : ""
      }`}
      isCurrent={isActive}
      onClick={onClick}
    >
      <span className="sidebar-link-content">
        <Icon
          className={`sidebar-icon sidebar-icon-${section.toLowerCase()}`}
          aria-hidden="true"
          focusable="false"
        />
        <span>{label}</span>
      </span>
    </SidebarRippleButton>
  );
}
