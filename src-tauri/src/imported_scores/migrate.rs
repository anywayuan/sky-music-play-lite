use serde::{Deserialize, Serialize};
use std::{collections::BTreeSet, path::Path};

use super::content::read_regular_managed_score_file;
use super::managed_files::{
    indexed_managed_score_files_for_id, managed_score_file_index_from_files,
    scan_managed_score_files, ManagedScoreFile, ManagedScoreObjectKind,
};
use super::naming::{canonical_imported_score_file_path, validate_imported_score_id};
use super::paths::ensure_imported_scores_directory_at;
use super::reconcile::{reconcile_one_imported_score_file, ReconcileAction};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreStorageMigrationRequest {
    pub(super) song_ids: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreStorageMigrationFailure {
    pub(super) song_id: String,
    pub(super) error: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreStorageMigrationReport {
    pub(super) migrated_count: usize,
    pub(super) renamed_count: usize,
    pub(super) deduplicated_count: usize,
    pub(super) unchanged_count: usize,
    pub(super) failed: Vec<ImportedScoreStorageMigrationFailure>,
}

pub(super) fn migrate_imported_score_storage_at(
    directory: &Path,
    song_ids: Vec<String>,
) -> Result<ImportedScoreStorageMigrationReport, String> {
    migrate_imported_score_storage_at_with_scan(directory, song_ids, scan_managed_score_files)
}

pub(super) fn migrate_imported_score_storage_at_with_scan<F>(
    directory: &Path,
    song_ids: Vec<String>,
    scan_files: F,
) -> Result<ImportedScoreStorageMigrationReport, String>
where
    F: FnOnce(&Path) -> Result<Vec<ManagedScoreFile>, String>,
{
    ensure_imported_scores_directory_at(directory)?;
    for song_id in &song_ids {
        validate_imported_score_id(song_id)?;
    }

    let mut file_index = managed_score_file_index_from_files(scan_files(directory)?);
    let mut report = ImportedScoreStorageMigrationReport {
        migrated_count: 0,
        renamed_count: 0,
        deduplicated_count: 0,
        unchanged_count: 0,
        failed: Vec::new(),
    };

    for song_id in song_ids.into_iter().collect::<BTreeSet<_>>() {
        let files = indexed_managed_score_files_for_id(&file_index, &song_id);
        if files.is_empty() {
            continue;
        }

        let mut parsed_songs = Vec::new();
        let mut parse_failures = Vec::new();
        for file in &files {
            if file.object_kind != ManagedScoreObjectKind::RegularFile {
                parse_failures.push(format!(
                    "{}: recognized managed path is not a regular file",
                    file.path.display()
                ));
                continue;
            }
            match read_regular_managed_score_file(file) {
                Ok(song) => parsed_songs.push(song),
                Err(error) => parse_failures.push(format!("{}: {}", file.path.display(), error)),
            }
        }
        if !parse_failures.is_empty() {
            report.failed.push(ImportedScoreStorageMigrationFailure {
                song_id,
                error: format!(
                    "Cannot migrate because managed candidate(s) are invalid: {}",
                    parse_failures.join("; ")
                ),
            });
            continue;
        }
        let song = parsed_songs
            .into_iter()
            .next()
            .expect("non-empty candidates produce at least one parsed song");
        let target_path = canonical_imported_score_file_path(directory, &song_id, &song)?;
        let had_target = files.iter().any(|file| file.path == target_path);
        let had_duplicates = files.len() > 1;

        match reconcile_one_imported_score_file(directory, &mut file_index, &song_id, &song) {
            Ok(ReconcileAction::Renamed) => {
                report.migrated_count += 1;
                report.renamed_count += 1;
                if had_duplicates {
                    report.deduplicated_count += 1;
                }
            }
            Ok(ReconcileAction::Unchanged) => {
                report.migrated_count += 1;
                if had_target && had_duplicates {
                    report.deduplicated_count += 1;
                } else {
                    report.unchanged_count += 1;
                }
            }
            Ok(ReconcileAction::Created) => {
                unreachable!("existing candidates cannot create a target")
            }
            Err(error) => report
                .failed
                .push(ImportedScoreStorageMigrationFailure { song_id, error }),
        }
    }

    Ok(report)
}
