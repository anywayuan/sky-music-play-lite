use std::{
    fs,
    path::{Path, PathBuf},
    time::UNIX_EPOCH,
};

pub(super) const IMPORTED_SCORES_DIR_NAME: &str = "imported-scores";
pub(super) const EXPORTED_SCORES_DIR_NAME: &str = "exported-scores";

pub(super) fn current_exe_imported_scores_directory() -> Result<PathBuf, String> {
    current_exe_score_directory(IMPORTED_SCORES_DIR_NAME)
}

pub(super) fn current_exe_exported_scores_directory() -> Result<PathBuf, String> {
    current_exe_score_directory(EXPORTED_SCORES_DIR_NAME)
}

pub(super) fn current_exe_score_directory(directory_name: &str) -> Result<PathBuf, String> {
    let exe_path = std::env::current_exe()
        .map_err(|error| format!("Failed to resolve current executable path: {}", error))?;
    let exe_directory = exe_path.parent().ok_or_else(|| {
        format!(
            "Current executable path has no parent directory: {}",
            exe_path.display()
        )
    })?;

    Ok(exe_directory.join(directory_name))
}

pub(super) fn ensure_imported_scores_directory_at(directory: &Path) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|error| {
        format!(
            "Failed to create imported score directory at {}: {}",
            directory.display(),
            error
        )
    })
}

pub(super) fn ensure_exported_scores_directory_at(directory: &Path) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|error| {
        format!(
            "Failed to create exported score directory at {}: {}",
            directory.display(),
            error
        )
    })
}

pub(super) fn remove_file_if_exists(file_path: &Path, label: &str) -> Result<(), String> {
    match fs::remove_file(file_path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!(
            "Failed to remove {} at {}: {}",
            label,
            file_path.display(),
            error
        )),
    }
}

pub(super) fn path_exists_without_following(path: &Path) -> Result<bool, String> {
    match fs::symlink_metadata(path) {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(format!(
            "Failed to inspect filesystem object at {}: {}",
            path.display(),
            error
        )),
    }
}

pub(super) fn require_regular_file_without_following(
    path: &Path,
    label: &str,
) -> Result<(), String> {
    let metadata = fs::symlink_metadata(path).map_err(|error| {
        format!(
            "Failed to inspect {} at {}: {}",
            label,
            path.display(),
            error
        )
    })?;

    if metadata.file_type().is_file() {
        Ok(())
    } else {
        Err(format!(
            "{} at {} is not a regular file",
            label,
            path.display()
        ))
    }
}

pub(super) fn metadata_modified_ms(metadata: &fs::Metadata) -> Option<u128> {
    metadata
        .modified()
        .ok()
        .and_then(|modified| modified.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis())
}

pub(super) fn display_path(path: &Path) -> String {
    path.display().to_string()
}
