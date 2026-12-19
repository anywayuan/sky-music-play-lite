use serde_json::Value;
use std::{
    fs::{self, File},
    io::Write,
    path::Path,
};

use super::managed_files::{ManagedScoreFile, ManagedScoreObjectKind};
use super::paths::{remove_file_if_exists, require_regular_file_without_following};
use super::validation::{
    canonicalize_managed_song, validate_managed_song, verify_managed_song_semantics,
};

pub(super) fn write_imported_score_song_file(
    file_path: &Path,
    song_id: &str,
    song: &Value,
) -> Result<(), String> {
    let parent_dir = file_path
        .parent()
        .ok_or_else(|| "Imported score file path has no parent directory.".to_string())?;
    let file_name = file_path
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or_else(|| "Imported score file path has no valid file name.".to_string())?;
    let temp_file_path = parent_dir.join(format!("{}.tmp", file_name));
    let backup_file_path = parent_dir.join(format!("{}.bak", file_name));
    let content = serde_json::to_string_pretty(&Value::Array(vec![song.clone()]))
        .map_err(|error| format!("Failed to serialize imported score {}: {}", song_id, error))?;

    remove_file_if_exists(&temp_file_path, "stale temporary imported score file")?;

    {
        let mut temp_file = File::create(&temp_file_path).map_err(|error| {
            format!(
                "Failed to create temporary imported score file at {}: {}",
                temp_file_path.display(),
                error
            )
        })?;

        temp_file.write_all(content.as_bytes()).map_err(|error| {
            let _ = fs::remove_file(&temp_file_path);
            format!(
                "Failed to write temporary imported score file at {}: {}",
                temp_file_path.display(),
                error
            )
        })?;

        temp_file.sync_all().map_err(|error| {
            let _ = fs::remove_file(&temp_file_path);
            format!(
                "Failed to sync temporary imported score file at {}: {}",
                temp_file_path.display(),
                error
            )
        })?;
    }

    match fs::symlink_metadata(file_path) {
        Ok(metadata) if !metadata.file_type().is_file() => {
            let _ = fs::remove_file(&temp_file_path);
            return Err(format!(
                "Refusing to replace non-regular imported score target at {}",
                file_path.display()
            ));
        }
        Ok(_) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => {
            let _ = fs::remove_file(&temp_file_path);
            return Err(format!(
                "Failed to inspect imported score target at {} before replacement: {}",
                file_path.display(),
                error
            ));
        }
    }

    match fs::rename(&temp_file_path, file_path) {
        Ok(()) => Ok(()),
        Err(rename_error) if file_path.exists() => {
            let target_metadata = fs::symlink_metadata(file_path).map_err(|metadata_error| {
                let _ = fs::remove_file(&temp_file_path);
                format!(
                    "Failed to inspect existing imported score target at {} after replace failed ({}): {}",
                    file_path.display(),
                    rename_error,
                    metadata_error
                )
            })?;
            if !target_metadata.file_type().is_file() {
                let _ = fs::remove_file(&temp_file_path);
                return Err(format!(
                    "Refusing to replace non-regular imported score target at {}",
                    file_path.display()
                ));
            }
            replace_existing_imported_score_file(
                file_path,
                &temp_file_path,
                &backup_file_path,
                rename_error,
            )?;
            Ok(())
        }
        Err(rename_error) => {
            let _ = fs::remove_file(&temp_file_path);
            Err(format!(
                "Failed to replace imported score file at {} with temporary file {}: {}",
                file_path.display(),
                temp_file_path.display(),
                rename_error
            ))
        }
    }
}

pub(super) fn read_raw_one_song_from_file(file_path: &Path) -> Result<Value, String> {
    let content = fs::read_to_string(file_path).map_err(|error| {
        format!(
            "Failed to read imported score file at {}: {}",
            file_path.display(),
            error
        )
    })?;
    let parsed: Value = serde_json::from_str(&content).map_err(|error| {
        format!(
            "Imported score file at {} is not valid JSON: {}",
            file_path.display(),
            error
        )
    })?;
    let songs = parsed.as_array().ok_or_else(|| {
        format!(
            "Imported score file at {} must contain a top-level song array",
            file_path.display()
        )
    })?;

    if songs.len() != 1 {
        return Err(format!(
            "Imported score file at {} must contain exactly one song, found {}",
            file_path.display(),
            songs.len()
        ));
    }

    Ok(songs[0].clone())
}

pub(super) fn read_one_song_from_file(file_path: &Path) -> Result<Value, String> {
    let song = canonicalize_managed_song(&read_raw_one_song_from_file(file_path)?)?;
    validate_managed_song(file_path, &song)?;

    Ok(song)
}

pub(super) fn read_and_verify_expected_song(
    file_path: &Path,
    expected_song: &Value,
) -> Result<Value, String> {
    let actual_song = read_one_song_from_file(file_path)?;
    verify_managed_song_semantics(file_path, &actual_song, expected_song)?;

    Ok(actual_song)
}

pub(super) fn ensure_canonical_managed_song_content(
    file_path: &Path,
    song_id: &str,
    expected_song: &Value,
) -> Result<Value, String> {
    require_regular_file_without_following(file_path, "managed score canonical rewrite target")?;
    let raw_song = read_raw_one_song_from_file(file_path)?;
    let canonical_song = canonicalize_managed_song(&raw_song)?;
    validate_managed_song(file_path, &canonical_song)?;
    verify_managed_song_semantics(file_path, &canonical_song, expected_song)?;

    if raw_song != canonical_song {
        write_imported_score_song_file(file_path, song_id, &canonical_song)?;
        let rewritten_raw_song = read_raw_one_song_from_file(file_path)?;
        let rewritten_song = canonicalize_managed_song(&rewritten_raw_song)?;
        validate_managed_song(file_path, &rewritten_song)?;

        if rewritten_raw_song != rewritten_song {
            return Err(format!(
                "Imported score file at {} remains physically noncanonical after rewrite",
                file_path.display()
            ));
        }

        verify_managed_song_semantics(file_path, &rewritten_song, expected_song)?;
        return Ok(rewritten_song);
    }

    Ok(canonical_song)
}

pub(super) fn read_and_verify_managed_score_file(
    file: &ManagedScoreFile,
    expected_song: &Value,
) -> Result<Value, String> {
    if file.object_kind != ManagedScoreObjectKind::RegularFile {
        return Err(format!(
            "Recognized managed path at {} is not a regular file",
            file.path.display()
        ));
    }

    require_regular_file_without_following(&file.path, "managed score candidate")?;
    read_and_verify_expected_song(&file.path, expected_song)
}

pub(super) fn read_regular_managed_score_file(file: &ManagedScoreFile) -> Result<Value, String> {
    if file.object_kind != ManagedScoreObjectKind::RegularFile {
        return Err(format!(
            "Recognized managed path at {} is not a regular file",
            file.path.display()
        ));
    }

    require_regular_file_without_following(&file.path, "managed score read candidate")?;
    read_one_song_from_file(&file.path)
}

pub(super) fn replace_existing_imported_score_file(
    file_path: &Path,
    temp_file_path: &Path,
    backup_file_path: &Path,
    original_rename_error: std::io::Error,
) -> Result<(), String> {
    remove_file_if_exists(backup_file_path, "stale backup imported score file")?;

    fs::rename(file_path, backup_file_path).map_err(|backup_error| {
        let _ = fs::remove_file(temp_file_path);
        format!(
            "Failed to back up existing imported score file at {} to {} after direct replace failed ({}): {}",
            file_path.display(),
            backup_file_path.display(),
            original_rename_error,
            backup_error
        )
    })?;

    match fs::rename(temp_file_path, file_path) {
        Ok(()) => {
            remove_file_if_exists(
                backup_file_path,
                "backup imported score file after replacement",
            )?;
            Ok(())
        }
        Err(final_rename_error) => {
            let restore_result = fs::rename(backup_file_path, file_path);
            let _ = fs::remove_file(temp_file_path);

            match restore_result {
                Ok(()) => Err(format!(
                    "Failed to replace imported score file at {} with temporary file {} after backup: {}. Restored backup from {}.",
                    file_path.display(),
                    temp_file_path.display(),
                    final_rename_error,
                    backup_file_path.display()
                )),
                Err(restore_error) => Err(format!(
                    "Failed to replace imported score file at {} with temporary file {} after backup: {}. Also failed to restore backup from {}: {}",
                    file_path.display(),
                    temp_file_path.display(),
                    final_rename_error,
                    backup_file_path.display(),
                    restore_error
                )),
            }
        }
    }
}
