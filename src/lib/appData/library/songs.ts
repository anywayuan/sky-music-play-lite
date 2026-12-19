// SPDX-FileCopyrightText: 2026 Whitewind0987
// SPDX-FileCopyrightText: 2026 wjhhuizi (LemonGo)
// SPDX-License-Identifier: GPL-3.0-only

import {
  createLocalSongMetadata,
  ensureLibrarySongs,
} from "../../libraryCollections";
import { normalizePersistedSong } from "../../scoreNormalization";
import type {
  LocalLibrarySong,
  MigrationFallbackSongs,
} from "../../../types/library";
import type { Song } from "../../../types/score";
import { isRecord } from "../common";
import type { SupportedAppDataVersion } from "../version";
import { sanitizeLocalSongMetadata } from "./metadata";

function sanitizeSongs(rawSongs: unknown): Song[] {
  if (!Array.isArray(rawSongs)) {
    return [];
  }

  return rawSongs.reduce<Song[]>((songs, rawSong) => {
    const song = normalizePersistedSong(rawSong);
    if (song !== null) {
      songs.push(song);
    }
    return songs;
  }, []);
}

export function sanitizeLibraryForVersion(
  version: SupportedAppDataVersion,
  rawLibrary: Record<string, unknown>,
): {
  librarySongs: LocalLibrarySong[];
  migrationFallbackSongs: MigrationFallbackSongs;
} {
  if (version === 1) {
    const songs = sanitizeSongs(rawLibrary.importedSongs);
    const librarySongs = ensureLibrarySongs(songs);

    return {
      librarySongs,
      migrationFallbackSongs: Object.fromEntries(
        librarySongs.map((librarySong, index) => [
          librarySong.id,
          songs[index] as Song,
        ]),
      ),
    };
  }

  if (version === 2) {
    return sanitizeV2Library(rawLibrary.librarySongs);
  }

  return sanitizeV3Library(
    rawLibrary.librarySongs,
    rawLibrary.migrationFallbackSongs,
  );
}

function sanitizeV2Library(rawLibrarySongs: unknown): {
  librarySongs: LocalLibrarySong[];
  migrationFallbackSongs: MigrationFallbackSongs;
} {
  if (!Array.isArray(rawLibrarySongs)) {
    return { librarySongs: [], migrationFallbackSongs: {} };
  }

  const seenIds = new Set<string>();
  const migrationFallbackSongs: MigrationFallbackSongs = {};
  const librarySongs = rawLibrarySongs.reduce<LocalLibrarySong[]>(
    (nextSongs, rawLibrarySong) => {
      if (
        !isRecord(rawLibrarySong) ||
        !isValidLocalSongId(rawLibrarySong.id) ||
        seenIds.has(rawLibrarySong.id) ||
        (rawLibrarySong.source !== undefined &&
          rawLibrarySong.source !== "local-import")
      ) {
        return nextSongs;
      }

      const song = normalizePersistedSong(rawLibrarySong.song);
      if (song === null) {
        return nextSongs;
      }
      seenIds.add(rawLibrarySong.id);

      nextSongs.push({
        id: rawLibrarySong.id,
        importedAt: sanitizeImportedAt(rawLibrarySong.importedAt),
        metadata: createLocalSongMetadata(song),
        source: "local-import",
      });
      migrationFallbackSongs[rawLibrarySong.id] = song;

      return nextSongs;
    },
    [],
  );

  return { librarySongs, migrationFallbackSongs };
}

export function sanitizeV3Library(
  rawLibrarySongs: unknown,
  rawMigrationFallbackSongs: unknown,
): {
  librarySongs: LocalLibrarySong[];
  migrationFallbackSongs: MigrationFallbackSongs;
} {
  const seenIds = new Set<string>();
  const candidates = Array.isArray(rawLibrarySongs)
    ? rawLibrarySongs.reduce<
        Array<{
          id: string;
          importedAt: number;
          libraryGroup?: LocalLibrarySong["libraryGroup"];
          rawMetadata: unknown;
        }>
      >((nextCandidates, rawLibrarySong) => {
        if (
          !isRecord(rawLibrarySong) ||
          !isValidLocalSongId(rawLibrarySong.id) ||
          seenIds.has(rawLibrarySong.id) ||
          rawLibrarySong.source !== "local-import"
        ) {
          return nextCandidates;
        }

        seenIds.add(rawLibrarySong.id);
        nextCandidates.push({
          id: rawLibrarySong.id,
          importedAt: sanitizeImportedAt(rawLibrarySong.importedAt),
          ...(rawLibrarySong.libraryGroup === "converted" || rawLibrarySong.libraryGroup === "imported"
            ? { libraryGroup: rawLibrarySong.libraryGroup } : {}),
          rawMetadata: rawLibrarySong.metadata,
        });

        return nextCandidates;
      }, [])
    : [];
  const rawFallbackSongs = isRecord(rawMigrationFallbackSongs)
    ? rawMigrationFallbackSongs
    : {};
  const migrationFallbackSongs: MigrationFallbackSongs = {};
  const librarySongs = candidates.reduce<LocalLibrarySong[]>(
    (nextSongs, candidate) => {
      const persistedMetadata = sanitizeLocalSongMetadata(
        candidate.rawMetadata,
      );
      const rawFallbackSong = rawFallbackSongs[candidate.id];
      const fallbackSong = normalizePersistedSong(rawFallbackSong);
      const metadata =
        fallbackSong === null
          ? persistedMetadata
          : createLocalSongMetadata(fallbackSong);

      if (metadata === null) {
        return nextSongs;
      }

      if (fallbackSong !== null) {
        migrationFallbackSongs[candidate.id] = fallbackSong;
      }

      nextSongs.push({
        id: candidate.id,
        importedAt: candidate.importedAt,
        ...(candidate.libraryGroup === undefined ? {} : { libraryGroup: candidate.libraryGroup }),
        metadata,
        source: "local-import",
      });

      return nextSongs;
    },
    [],
  );

  return { librarySongs, migrationFallbackSongs };
}

function sanitizeImportedAt(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : Date.now();
}

function isValidLocalSongId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    /^(?:local|legacy)-[A-Za-z0-9_-]+$/.test(value)
  );
}
