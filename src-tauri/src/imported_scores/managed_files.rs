use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
};

use super::naming::{
    parse_managed_score_file_name, validate_imported_score_id, ManagedScoreFileExtension,
    ManagedScoreFileNaming,
};
use super::paths::metadata_modified_ms;

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ManagedScoreObjectKind {
    RegularFile,
    NonRegular,
}

pub(super) fn classify_managed_score_object(file_type: &fs::FileType) -> ManagedScoreObjectKind {
    if file_type.is_file() {
        ManagedScoreObjectKind::RegularFile
    } else {
        ManagedScoreObjectKind::NonRegular
    }
}

#[derive(Clone)]
pub(super) struct ManagedScoreFile {
    pub(super) file_name: String,
    pub(super) id: String,
    pub(super) naming: ManagedScoreFileNaming,
    pub(super) extension: ManagedScoreFileExtension,
    pub(super) object_kind: ManagedScoreObjectKind,
    pub(super) modified_ms: Option<u128>,
    pub(super) path: PathBuf,
    pub(super) size_bytes: u64,
}

pub(super) type ManagedScoreFileIndex = BTreeMap<String, Vec<ManagedScoreFile>>;

pub(super) fn managed_score_files_for_id(
    directory: &Path,
    song_id: &str,
) -> Result<Vec<ManagedScoreFile>, String> {
    validate_imported_score_id(song_id)?;

    Ok(scan_managed_score_files(directory)?
        .into_iter()
        .filter(|file| file.id == song_id)
        .collect())
}

pub(super) fn managed_score_file_index_from_files(
    files: Vec<ManagedScoreFile>,
) -> ManagedScoreFileIndex {
    let mut index = ManagedScoreFileIndex::new();

    for file in files {
        insert_indexed_managed_score_file(&mut index, file);
    }

    index
}

pub(super) fn indexed_managed_score_files_for_id(
    file_index: &ManagedScoreFileIndex,
    song_id: &str,
) -> Vec<ManagedScoreFile> {
    file_index.get(song_id).cloned().unwrap_or_default()
}

pub(super) fn insert_indexed_managed_score_file(
    file_index: &mut ManagedScoreFileIndex,
    file: ManagedScoreFile,
) {
    let files = file_index.entry(file.id.clone()).or_default();

    files.push(file);
    sort_managed_score_files(files);
}

pub(super) fn remove_indexed_managed_score_file_path(
    file_index: &mut ManagedScoreFileIndex,
    song_id: &str,
    removed_path: &Path,
) {
    if let Some(files) = file_index.get_mut(song_id) {
        files.retain(|file| file.path != removed_path);
    }

    remove_empty_index_entry(file_index, song_id);
}

pub(super) fn remove_empty_index_entry(file_index: &mut ManagedScoreFileIndex, song_id: &str) {
    if file_index
        .get(song_id)
        .is_some_and(|files| files.is_empty())
    {
        file_index.remove(song_id);
    }
}

pub(super) fn managed_score_file_from_path(
    path: PathBuf,
    id: String,
    naming: ManagedScoreFileNaming,
    extension: ManagedScoreFileExtension,
) -> Result<ManagedScoreFile, String> {
    let metadata = fs::symlink_metadata(&path).map_err(|error| {
        format!(
            "Failed to read imported score file metadata at {}: {}",
            path.display(),
            error
        )
    })?;
    if !metadata.file_type().is_file() {
        return Err(format!(
            "Imported score path at {} is not a regular file",
            path.display()
        ));
    }
    let file_name = path
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .ok_or_else(|| {
            format!(
                "Imported score file path has no valid file name: {}",
                path.display()
            )
        })?;

    Ok(ManagedScoreFile {
        file_name,
        id,
        naming,
        extension,
        object_kind: ManagedScoreObjectKind::RegularFile,
        modified_ms: metadata_modified_ms(&metadata),
        path,
        size_bytes: metadata.len(),
    })
}

pub(super) fn scan_managed_score_files(directory: &Path) -> Result<Vec<ManagedScoreFile>, String> {
    if !directory.exists() {
        return Ok(Vec::new());
    }

    let entries = fs::read_dir(directory).map_err(|error| {
        format!(
            "Failed to list imported score directory at {}: {}",
            directory.display(),
            error
        )
    })?;
    let mut files = Vec::new();

    for entry_result in entries {
        let entry = entry_result.map_err(|error| {
            format!(
                "Failed to read imported score directory entry at {}: {}",
                directory.display(),
                error
            )
        })?;
        let file_name = entry.file_name().to_string_lossy().to_string();
        let Some(parsed_file_name) = parse_managed_score_file_name(&file_name) else {
            continue;
        };
        let file_type = entry.file_type().map_err(|error| {
            format!(
                "Failed to read imported score entry type at {}: {}",
                entry.path().display(),
                error
            )
        })?;
        let metadata = fs::symlink_metadata(entry.path()).map_err(|error| {
            format!(
                "Failed to read imported score entry metadata at {}: {}",
                entry.path().display(),
                error
            )
        })?;
        let entry_kind = classify_managed_score_object(&file_type);
        let metadata_kind = classify_managed_score_object(&metadata.file_type());
        let object_kind = if entry_kind == ManagedScoreObjectKind::RegularFile
            && metadata_kind == ManagedScoreObjectKind::RegularFile
        {
            ManagedScoreObjectKind::RegularFile
        } else {
            ManagedScoreObjectKind::NonRegular
        };

        files.push(ManagedScoreFile {
            file_name,
            id: parsed_file_name.id,
            naming: parsed_file_name.naming,
            extension: parsed_file_name.extension,
            object_kind,
            modified_ms: metadata_modified_ms(&metadata),
            path: entry.path(),
            size_bytes: metadata.len(),
        });
    }

    sort_managed_score_files(&mut files);

    Ok(files)
}

pub(super) fn sort_managed_score_files(files: &mut [ManagedScoreFile]) {
    files.sort_by(|left, right| {
        left.id
            .cmp(&right.id)
            .then_with(|| {
                managed_score_file_sort_key(left).cmp(&managed_score_file_sort_key(right))
            })
            .then_with(|| left.file_name.cmp(&right.file_name))
    });
}

pub(super) fn is_preferred_managed_file(
    candidate: &ManagedScoreFile,
    current: &ManagedScoreFile,
) -> bool {
    managed_score_file_sort_key(candidate)
        .cmp(&managed_score_file_sort_key(current))
        .then_with(|| candidate.file_name.cmp(&current.file_name))
        .is_lt()
}

pub(super) fn managed_score_file_sort_key(file: &ManagedScoreFile) -> u8 {
    match (file.naming, file.extension) {
        (ManagedScoreFileNaming::Canonical, ManagedScoreFileExtension::Txt) => 0,
        (ManagedScoreFileNaming::Legacy, ManagedScoreFileExtension::Txt) => 1,
        (ManagedScoreFileNaming::Canonical, ManagedScoreFileExtension::Json) => 2,
        (ManagedScoreFileNaming::Legacy, ManagedScoreFileExtension::Json) => 3,
    }
}
