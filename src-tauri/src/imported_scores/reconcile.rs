use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{fs, path::Path};

use super::content::{
    ensure_canonical_managed_song_content, read_and_verify_managed_score_file,
    write_imported_score_song_file,
};
use super::managed_files::{
    indexed_managed_score_files_for_id, insert_indexed_managed_score_file,
    managed_score_file_from_path, managed_score_file_index_from_files,
    remove_indexed_managed_score_file_path, scan_managed_score_files, ManagedScoreFile,
    ManagedScoreFileIndex,
};
use super::naming::{
    canonical_imported_score_file_path, song_name_from_value, validate_imported_score_id,
    ManagedScoreFileExtension, ManagedScoreFileNaming,
};
use super::paths::{
    ensure_imported_scores_directory_at, path_exists_without_following,
    require_regular_file_without_following,
};
use super::validation::{canonicalize_managed_song, validate_managed_song};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreReconcileEntry {
    pub(super) song_id: String,
    pub(super) song: Value,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreReconcileReport {
    pub(super) created_count: usize,
    pub(super) failed: Vec<ImportedScoreReconcileFailure>,
    pub(super) renamed_count: usize,
    pub(super) unchanged_count: usize,
    pub(super) verified_song_ids: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreReconcileFailure {
    pub(super) error: String,
    pub(super) song_id: String,
    pub(super) song_name: String,
}

pub(super) fn reconcile_imported_score_files_at(
    directory: &Path,
    entries: Vec<ImportedScoreReconcileEntry>,
) -> Result<ImportedScoreReconcileReport, String> {
    reconcile_imported_score_files_at_with_scan(directory, entries, scan_managed_score_files)
}

pub(super) fn reconcile_imported_score_files_at_with_scan<F>(
    directory: &Path,
    entries: Vec<ImportedScoreReconcileEntry>,
    scan_files: F,
) -> Result<ImportedScoreReconcileReport, String>
where
    F: FnOnce(&Path) -> Result<Vec<ManagedScoreFile>, String>,
{
    ensure_imported_scores_directory_at(directory)?;
    let mut file_index = managed_score_file_index_from_files(scan_files(directory)?);

    let mut report = ImportedScoreReconcileReport {
        created_count: 0,
        failed: Vec::new(),
        renamed_count: 0,
        unchanged_count: 0,
        verified_song_ids: Vec::new(),
    };

    for entry in entries {
        let song_name = song_name_from_value(&entry.song).to_string();

        match reconcile_one_imported_score_file(
            directory,
            &mut file_index,
            &entry.song_id,
            &entry.song,
        ) {
            Ok(action) => {
                if !report.verified_song_ids.contains(&entry.song_id) {
                    report.verified_song_ids.push(entry.song_id.clone());
                }

                match action {
                    ReconcileAction::Created => report.created_count += 1,
                    ReconcileAction::Renamed => report.renamed_count += 1,
                    ReconcileAction::Unchanged => report.unchanged_count += 1,
                }
            }
            Err(error) => report.failed.push(ImportedScoreReconcileFailure {
                error,
                song_id: entry.song_id,
                song_name,
            }),
        }
    }

    Ok(report)
}

pub(super) enum ReconcileAction {
    Created,
    Renamed,
    Unchanged,
}

pub(super) fn reconcile_one_imported_score_file(
    directory: &Path,
    file_index: &mut ManagedScoreFileIndex,
    song_id: &str,
    song: &Value,
) -> Result<ReconcileAction, String> {
    let canonical_song = canonicalize_managed_song(song)?;
    let song = &canonical_song;
    validate_imported_score_id(song_id)?;

    let canonical_path = canonical_imported_score_file_path(directory, song_id, song)?;
    validate_managed_song(&canonical_path, song)?;
    let files = indexed_managed_score_files_for_id(file_index, song_id);

    if files.is_empty() {
        if path_exists_without_following(&canonical_path)? {
            return Err(format!(
                "Cannot create imported score {} because target {} already exists and is not a recognized regular managed file",
                song_id,
                canonical_path.display()
            ));
        }
        write_imported_score_song_file(&canonical_path, song_id, song)?;
        ensure_canonical_managed_song_content(&canonical_path, song_id, song)?;
        insert_indexed_managed_score_file(
            file_index,
            managed_score_file_from_path(
                canonical_path,
                song_id.to_string(),
                ManagedScoreFileNaming::Canonical,
                ManagedScoreFileExtension::Txt,
            )?,
        );
        return Ok(ReconcileAction::Created);
    }

    for file in &files {
        read_and_verify_managed_score_file(file, song).map_err(|error| {
            format!(
                "Cannot safely canonicalize imported score {} because candidate {} is invalid or conflicting: {}",
                song_id,
                file.path.display(),
                error
            )
        })?;
    }

    if let Some(canonical_file) = files.iter().find(|file| file.path == canonical_path) {
        require_regular_file_without_following(
            &canonical_file.path,
            "canonical managed score target",
        )?;
        ensure_canonical_managed_song_content(&canonical_path, song_id, song)?;

        cleanup_verified_redundant_managed_files(
            file_index,
            song_id,
            &files,
            &canonical_path,
            song,
        )?;
        return Ok(ReconcileAction::Unchanged);
    }

    if path_exists_without_following(&canonical_path)? {
        return Err(format!(
            "Cannot canonicalize imported score {} because target {} already exists and is not a recognized candidate",
            song_id,
            canonical_path.display()
        ));
    }

    let selected_file = files[0].clone();

    let canonical_file = rename_and_validate_managed_score_file(
        &selected_file.path,
        &canonical_path,
        |target_path| {
            let canonical_file = managed_score_file_from_path(
                target_path.to_path_buf(),
                song_id.to_string(),
                ManagedScoreFileNaming::Canonical,
                ManagedScoreFileExtension::Txt,
            )?;
            ensure_canonical_managed_song_content(target_path, song_id, song)?;
            Ok(canonical_file)
        },
    )?;
    remove_indexed_managed_score_file_path(file_index, song_id, &selected_file.path);
    insert_indexed_managed_score_file(file_index, canonical_file);
    let updated_files = indexed_managed_score_files_for_id(file_index, song_id);
    cleanup_verified_redundant_managed_files(
        file_index,
        song_id,
        &updated_files,
        &canonical_path,
        song,
    )?;

    Ok(ReconcileAction::Renamed)
}

pub(super) fn cleanup_verified_redundant_managed_files(
    file_index: &mut ManagedScoreFileIndex,
    song_id: &str,
    files: &[ManagedScoreFile],
    keep_path: &Path,
    expected_song: &Value,
) -> Result<(), String> {
    for file in files {
        if file.path == keep_path {
            continue;
        }
        read_and_verify_managed_score_file(file, expected_song).map_err(|error| {
            format!(
                "Cannot remove redundant imported score candidate {} because fresh verification failed: {}",
                file.path.display(),
                error
            )
        })?;
        fs::remove_file(&file.path).map_err(|error| {
            format!(
                "Failed to remove redundant imported score file at {}: {}",
                file.path.display(),
                error
            )
        })?;
        remove_indexed_managed_score_file_path(file_index, song_id, &file.path);
    }

    Ok(())
}

pub(super) fn rename_and_validate_managed_score_file<F>(
    source_path: &Path,
    target_path: &Path,
    validate_target: F,
) -> Result<ManagedScoreFile, String>
where
    F: FnOnce(&Path) -> Result<ManagedScoreFile, String>,
{
    require_regular_file_without_following(source_path, "rename source")?;
    fs::rename(source_path, target_path).map_err(|error| {
        format!(
            "Failed to rename imported score file at {} to {}: {}",
            source_path.display(),
            target_path.display(),
            error
        )
    })?;

    match validate_target(target_path) {
        Ok(file) => Ok(file),
        Err(validation_error) => match fs::rename(target_path, source_path) {
            Ok(()) => Err(format!(
                "Renamed imported score target failed post-rename validation and the original source was restored: {}",
                validation_error
            )),
            Err(rollback_error) => Err(format!(
                "Renamed imported score target failed post-rename validation: {}. Rollback to {} also failed: {}",
                validation_error,
                source_path.display(),
                rollback_error
            )),
        },
    }
}
