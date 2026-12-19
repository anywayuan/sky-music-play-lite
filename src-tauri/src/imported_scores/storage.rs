use serde::Serialize;
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs::{self, OpenOptions},
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use super::content::{
    ensure_canonical_managed_song_content, read_and_verify_managed_score_file,
    read_regular_managed_score_file, write_imported_score_song_file,
};
use super::managed_files::{
    is_preferred_managed_file, managed_score_file_index_from_files, managed_score_files_for_id,
    scan_managed_score_files, ManagedScoreFile, ManagedScoreObjectKind,
};
use super::naming::{
    canonical_imported_score_file_path, sanitize_exported_score_title, song_name_from_value,
};
use super::paths::{
    display_path, ensure_exported_scores_directory_at, ensure_imported_scores_directory_at,
    path_exists_without_following, require_regular_file_without_following,
};
use super::reconcile::cleanup_verified_redundant_managed_files;
use super::validation::{canonicalize_managed_song, validate_managed_song};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedScoreFileMetadata {
    pub(super) file_name: String,
    pub(super) id: String,
    pub(super) modified_ms: Option<u128>,
    pub(super) path: String,
    pub(super) size_bytes: u64,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportedScoreFile {
    pub file_name: String,
    pub path: String,
}

pub(super) fn export_imported_score_song_at(
    imported_directory: &Path,
    exported_directory: &Path,
    song_id: &str,
) -> Result<ExportedScoreFile, String> {
    let song = read_imported_score_song_at(imported_directory, song_id)?;
    let content = format!(
        "{}\n",
        serde_json::to_string_pretty(&Value::Array(vec![song.clone()])).map_err(|error| {
            format!("Failed to serialize exported score {}: {}", song_id, error)
        })?
    );
    let title = sanitize_exported_score_title(song_name_from_value(&song));

    ensure_exported_scores_directory_at(exported_directory)?;

    for sequence in 1_u32.. {
        let file_name = if sequence == 1 {
            format!("{}.txt", title)
        } else {
            format!("{} ({}).txt", title, sequence)
        };
        let file_path = exported_directory.join(&file_name);
        let mut file = match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&file_path)
        {
            Ok(file) => file,
            Err(error) if error.kind() == ErrorKind::AlreadyExists => continue,
            Err(error) => {
                if path_exists_without_following(&file_path)? {
                    continue;
                }
                return Err(format!(
                    "Failed to create exported score file at {}: {}",
                    file_path.display(),
                    error
                ));
            }
        };

        if let Err(error) = file
            .write_all(content.as_bytes())
            .and_then(|_| file.sync_all())
        {
            let _ = fs::remove_file(&file_path);
            return Err(format!(
                "Failed to write exported score file at {}: {}",
                file_path.display(),
                error
            ));
        }

        return Ok(ExportedScoreFile {
            file_name,
            path: display_path(&file_path),
        });
    }

    unreachable!("export collision suffix sequence cannot be exhausted")
}

pub(super) fn save_imported_score_song_at(
    directory: &Path,
    song_id: &str,
    song: &Value,
) -> Result<PathBuf, String> {
    let canonical_song = canonicalize_managed_song(song)?;
    let song = &canonical_song;
    ensure_imported_scores_directory_at(directory)?;

    let file_path = canonical_imported_score_file_path(directory, song_id, song)?;
    validate_managed_song(&file_path, song)?;
    let files = managed_score_files_for_id(directory, song_id)?;

    for file in &files {
        read_and_verify_managed_score_file(file, song).map_err(|error| {
            format!(
                "Cannot safely save imported score {} because existing candidate {} is invalid or conflicting: {}",
                song_id,
                file.path.display(),
                error
            )
        })?;
    }

    if path_exists_without_following(&file_path)?
        && !files.iter().any(|file| file.path == file_path)
    {
        return Err(format!(
            "Cannot save imported score {} because target {} collides with an unmanaged file",
            song_id,
            file_path.display()
        ));
    }

    if !file_path.exists() {
        write_imported_score_song_file(&file_path, song_id, song)?;
    }
    ensure_canonical_managed_song_content(&file_path, song_id, song)?;

    let mut file_index = managed_score_file_index_from_files(files.clone());
    cleanup_verified_redundant_managed_files(&mut file_index, song_id, &files, &file_path, song)?;

    Ok(file_path)
}

pub(super) fn read_imported_score_song_at(
    directory: &Path,
    song_id: &str,
) -> Result<Value, String> {
    let files = managed_score_files_for_id(directory, song_id)?;

    if files.is_empty() {
        return Err(format!(
            "No imported score file found for ID {} in {}",
            song_id,
            directory.display()
        ));
    }

    let mut failures = Vec::new();

    for file in files {
        if file.object_kind != ManagedScoreObjectKind::RegularFile {
            failures.push(format!(
                "{}: recognized managed path is not a regular file",
                file.path.display()
            ));
            continue;
        }
        match read_regular_managed_score_file(&file) {
            Ok(song) => return Ok(song),
            Err(error) => failures.push(format!("{}: {}", file.path.display(), error)),
        }
    }

    Err(format!(
        "No valid imported score file found for ID {} in {}. Attempted files: {}",
        song_id,
        directory.display(),
        failures.join("; ")
    ))
}

pub(super) fn imported_score_file_exists_at(
    directory: &Path,
    song_id: &str,
) -> Result<bool, String> {
    Ok(!managed_score_files_for_id(directory, song_id)?.is_empty())
}

pub(super) fn delete_imported_score_file_at(
    directory: &Path,
    song_id: &str,
) -> Result<bool, String> {
    let files = managed_score_files_for_id(directory, song_id)?;

    if files.is_empty() {
        return Ok(false);
    }

    let mut removed_any = false;
    for file in files {
        if file.object_kind != ManagedScoreObjectKind::RegularFile {
            continue;
        }
        require_regular_file_without_following(&file.path, "managed score delete target")?;
        fs::remove_file(&file.path).map_err(|error| {
            format!(
                "Failed to delete imported score file at {}: {}",
                file.path.display(),
                error
            )
        })?;
        removed_any = true;
    }

    Ok(removed_any)
}

pub(super) fn list_imported_score_files_at(
    directory: &Path,
) -> Result<Vec<ImportedScoreFileMetadata>, String> {
    let files = scan_managed_score_files(directory)?;
    let mut selected_files = BTreeMap::<String, ManagedScoreFile>::new();

    for file in files {
        selected_files
            .entry(file.id.clone())
            .and_modify(|current_file| {
                if is_preferred_managed_file(&file, current_file) {
                    *current_file = file.clone();
                }
            })
            .or_insert(file);
    }

    Ok(selected_files
        .into_values()
        .map(|file| ImportedScoreFileMetadata {
            file_name: file.file_name,
            id: file.id,
            modified_ms: file.modified_ms,
            path: display_path(&file.path),
            size_bytes: file.size_bytes,
        })
        .collect())
}

pub(super) fn clear_imported_score_files_at(directory: &Path) -> Result<usize, String> {
    let files = scan_managed_score_files(directory)?;
    let mut removed_count = 0;

    for file in files {
        if file.object_kind != ManagedScoreObjectKind::RegularFile {
            continue;
        }
        require_regular_file_without_following(&file.path, "managed score clear target")?;
        fs::remove_file(&file.path).map_err(|error| {
            format!(
                "Failed to clear imported score file at {}: {}",
                file.path.display(),
                error
            )
        })?;
        removed_count += 1;
    }

    Ok(removed_count)
}
