use serde_json::Value;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

mod content;
mod managed_files;
mod migrate;
mod naming;
mod paths;
mod reconcile;
mod storage;
mod validation;

#[cfg(test)]
mod tests;

use migrate::{
    migrate_imported_score_storage_at, ImportedScoreStorageMigrationReport,
    ImportedScoreStorageMigrationRequest,
};
use paths::{
    current_exe_exported_scores_directory, current_exe_imported_scores_directory, display_path,
    ensure_exported_scores_directory_at, ensure_imported_scores_directory_at,
};
use reconcile::{
    reconcile_imported_score_files_at, ImportedScoreReconcileEntry, ImportedScoreReconcileReport,
};
use storage::{
    clear_imported_score_files_at, delete_imported_score_file_at, export_imported_score_song_at,
    imported_score_file_exists_at, list_imported_score_files_at, read_imported_score_song_at,
    save_imported_score_song_at, ExportedScoreFile, ImportedScoreFileMetadata,
};

#[tauri::command]
pub fn resolve_imported_scores_directory() -> Result<String, String> {
    current_exe_imported_scores_directory().map(|directory| display_path(&directory))
}

#[tauri::command]
pub fn ensure_imported_scores_directory() -> Result<String, String> {
    let directory = current_exe_imported_scores_directory()?;

    ensure_imported_scores_directory_at(&directory)?;

    Ok(display_path(&directory))
}

#[tauri::command]
pub fn save_imported_score_song(song_id: String, song: Value) -> Result<String, String> {
    let directory = current_exe_imported_scores_directory()?;
    let file_path = save_imported_score_song_at(&directory, &song_id, &song)?;

    Ok(display_path(&file_path))
}

#[tauri::command]
pub fn read_imported_score_song(song_id: String) -> Result<Value, String> {
    let directory = current_exe_imported_scores_directory()?;

    read_imported_score_song_at(&directory, &song_id)
}

#[tauri::command]
pub fn imported_score_file_exists(song_id: String) -> Result<bool, String> {
    let directory = current_exe_imported_scores_directory()?;

    imported_score_file_exists_at(&directory, &song_id)
}

#[tauri::command]
pub fn delete_imported_score_file(song_id: String) -> Result<bool, String> {
    let directory = current_exe_imported_scores_directory()?;

    delete_imported_score_file_at(&directory, &song_id)
}

#[tauri::command]
pub fn list_imported_score_files() -> Result<Vec<ImportedScoreFileMetadata>, String> {
    let directory = current_exe_imported_scores_directory()?;

    list_imported_score_files_at(&directory)
}

#[tauri::command]
pub fn clear_imported_score_files() -> Result<usize, String> {
    let directory = current_exe_imported_scores_directory()?;

    clear_imported_score_files_at(&directory)
}

#[tauri::command]
pub fn reconcile_imported_score_files(
    entries: Vec<ImportedScoreReconcileEntry>,
) -> Result<ImportedScoreReconcileReport, String> {
    let directory = current_exe_imported_scores_directory()?;

    reconcile_imported_score_files_at(&directory, entries)
}

#[tauri::command]
pub fn migrate_imported_score_storage(
    request: ImportedScoreStorageMigrationRequest,
) -> Result<ImportedScoreStorageMigrationReport, String> {
    let directory = current_exe_imported_scores_directory()?;
    migrate_imported_score_storage_at(&directory, request.song_ids)
}

#[tauri::command]
pub fn open_imported_scores_directory(app: AppHandle) -> Result<(), String> {
    let directory = current_exe_imported_scores_directory()?;

    ensure_imported_scores_directory_at(&directory)?;
    app.opener()
        .open_path(display_path(&directory), None::<String>)
        .map_err(|error| {
            format!(
                "Failed to open imported score directory at {}: {}",
                directory.display(),
                error
            )
        })
}

#[tauri::command]
pub fn export_imported_score_song(song_id: String) -> Result<ExportedScoreFile, String> {
    let imported_directory = current_exe_imported_scores_directory()?;
    let exported_directory = current_exe_exported_scores_directory()?;

    export_imported_score_song_at(&imported_directory, &exported_directory, &song_id)
}

#[tauri::command]
pub fn open_exported_scores_directory(app: AppHandle) -> Result<(), String> {
    let directory = current_exe_exported_scores_directory()?;

    ensure_exported_scores_directory_at(&directory)?;
    app.opener()
        .open_path(display_path(&directory), None::<String>)
        .map_err(|error| {
            format!(
                "Failed to open exported score directory at {}: {}",
                directory.display(),
                error
            )
        })
}
