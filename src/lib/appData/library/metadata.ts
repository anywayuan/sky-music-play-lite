// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import type { LocalSongMetadata } from "../../../types/library";
import { isRecord } from "../common";

export function sanitizeLocalSongMetadata(rawMetadata: unknown): LocalSongMetadata | null {
  if (!isRecord(rawMetadata)) {
    return null;
  }

  const scalarFields = [
    "bpm",
    "bitsPerPage",
    "pitchLevel",
    "lastNoteTimeMs",
  ] as const;

  if (
    typeof rawMetadata.name !== "string" ||
    typeof rawMetadata.isComposed !== "boolean" ||
    typeof rawMetadata.fingerprint !== "string" ||
    rawMetadata.fingerprint.length === 0 ||
    !scalarFields.every(
      (field) =>
        typeof rawMetadata[field] === "number" &&
        Number.isFinite(rawMetadata[field]),
    ) ||
    !isNonnegativeInteger(rawMetadata.noteCount) ||
    !isNonnegativeInteger(rawMetadata.noteGroupCount) ||
    rawMetadata.noteGroupCount > rawMetadata.noteCount ||
    (rawMetadata.lastNoteTimeMs as number) < 0
  ) {
    return null;
  }

  const noteGroupDelaysMs = sanitizeNoteGroupDelays(
    rawMetadata.noteGroupDelaysMs,
    rawMetadata.noteGroupCount,
  );

  if (rawMetadata.noteGroupDelaysMs !== undefined && noteGroupDelaysMs === null) {
    return null;
  }

  const noteGroupMaxHoldMs = sanitizeNoteGroupMaxHolds(
    rawMetadata.noteGroupMaxHoldMs,
    rawMetadata.noteGroupCount,
  );

  const rawSustainTailMs = rawMetadata.sustainTailMs;
  const contentFingerprint =
    typeof rawMetadata.contentFingerprint === "string" &&
    rawMetadata.contentFingerprint.length > 0
      ? rawMetadata.contentFingerprint
      : undefined;

  if (
    rawSustainTailMs !== undefined &&
    (typeof rawSustainTailMs !== "number" ||
      !Number.isFinite(rawSustainTailMs) ||
      rawSustainTailMs < 0)
  ) {
    return null;
  }

  return {
    bitsPerPage: rawMetadata.bitsPerPage as number,
    bpm: rawMetadata.bpm as number,
    ...(contentFingerprint === undefined ? {} : { contentFingerprint }),
    fingerprint: rawMetadata.fingerprint,
    ...(rawMetadata.formatVersion === 1 || rawMetadata.formatVersion === 2
      ? { formatVersion: rawMetadata.formatVersion }
      : {}),
    isComposed: rawMetadata.isComposed,
    lastNoteTimeMs: rawMetadata.lastNoteTimeMs as number,
    name: rawMetadata.name,
    noteCount: rawMetadata.noteCount,
    noteGroupCount: rawMetadata.noteGroupCount,
    ...(noteGroupDelaysMs === null ? {} : { noteGroupDelaysMs }),
    ...(noteGroupMaxHoldMs === null ? {} : { noteGroupMaxHoldMs }),
    pitchLevel: rawMetadata.pitchLevel as number,
    ...(typeof rawSustainTailMs === "number" && rawSustainTailMs > 0
      ? { sustainTailMs: rawSustainTailMs }
      : {}),
  };
}

function sanitizeNoteGroupMaxHolds(
  rawHolds: unknown,
  noteGroupCount: number,
) {
  if (rawHolds === undefined) {
    return null;
  }

  if (
    !Array.isArray(rawHolds) ||
    rawHolds.length !== noteGroupCount ||
    !rawHolds.every(
      (holdMs) =>
        typeof holdMs === "number" &&
        Number.isFinite(holdMs) &&
        holdMs >= 0 &&
        holdMs <= 60000,
    )
  ) {
    return null;
  }

  return [...rawHolds] as number[];
}

function sanitizeNoteGroupDelays(
  rawDelays: unknown,
  noteGroupCount: number,
) {
  if (rawDelays === undefined) {
    return null;
  }

  if (
    !Array.isArray(rawDelays) ||
    rawDelays.length !== noteGroupCount ||
    !rawDelays.every(
      (delay) =>
        typeof delay === "number" && Number.isFinite(delay) && delay >= 0,
    )
  ) {
    return null;
  }

  return [...rawDelays] as number[];
}

function isNonnegativeInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Number.isFinite(value) &&
    value >= 0
  );
}
