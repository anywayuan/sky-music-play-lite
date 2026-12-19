use super::content::*;
use super::managed_files::*;
use super::migrate::*;
use super::naming::*;
use super::reconcile::*;
use super::storage::*;
use super::validation::*;

use serde_json::Value;
use std::{
    cell::Cell,
    env, fs,
    path::{Path, PathBuf},
    process,
    time::{SystemTime, UNIX_EPOCH},
};

struct TestDirectory {
    path: PathBuf,
}

impl Drop for TestDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn unique_test_dir(test_name: &str) -> TestDirectory {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("system time should be after Unix epoch")
        .as_nanos();

    TestDirectory {
        path: env::temp_dir().join(format!(
            "sky_music_play_lite_imported_scores_test_{}_{}_{}",
            test_name,
            process::id(),
            timestamp
        )),
    }
}

fn sample_song(name: &str) -> Value {
    serde_json::json!({
        "name": name,
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "songNotes": [
            {
                "time": 0,
                "key": "1Key0"
            }
        ]
    })
}

fn unversioned_duration_song(name: &str) -> Value {
    serde_json::json!({
        "name": name,
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "songNotes": [{"time": 0, "key": "1Key0", "duration": 1500}]
    })
}

fn write_score_file(directory: &Path, file_name: &str, song: &Value) {
    fs::create_dir_all(directory).expect("directory should be created");
    fs::write(
        directory.join(file_name),
        serde_json::to_string_pretty(&Value::Array(vec![song.clone()])).unwrap(),
    )
    .expect("score file should be written");
}

fn write_raw_file(directory: &Path, file_name: &str, content: &str) {
    fs::create_dir_all(directory).expect("directory should be created");
    fs::write(directory.join(file_name), content).expect("raw file should be written");
}

#[test]
fn canonical_filename_generation_from_english_song_name() {
    assert_eq!(
        canonical_imported_score_file_name("local-1", &sample_song("Moonlight Sonata")).unwrap(),
        "Moonlight Sonata__local-1.txt"
    );
}

#[test]
fn canonical_filename_generation_from_chinese_song_name() {
    assert_eq!(
        canonical_imported_score_file_name("local-1", &sample_song("夜曲")).unwrap(),
        "夜曲__local-1.txt"
    );
}

#[test]
fn canonical_filename_replaces_invalid_windows_characters() {
    assert_eq!(
        sanitize_score_title_segment(r#"A<B>C:D"E/F\G|H?I*J"#),
        "A B C D E F G H I J"
    );
}

#[test]
fn canonical_filename_removes_ascii_control_characters() {
    assert_eq!(
        sanitize_score_title_segment("A\u{0000}B\tC\u{001f}D"),
        "ABCD"
    );
}

#[test]
fn canonical_filename_trims_and_collapses_whitespace() {
    assert_eq!(
        sanitize_score_title_segment("  Hello     World  "),
        "Hello World"
    );
}

#[test]
fn canonical_filename_removes_trailing_spaces_and_periods() {
    assert_eq!(sanitize_score_title_segment("Hello. . "), "Hello");
}

#[test]
fn canonical_filename_uses_fallback_for_empty_or_invalid_names() {
    assert_eq!(sanitize_score_title_segment("////"), "untitled-score");
    assert_eq!(sanitize_score_title_segment("   ...   "), "untitled-score");
}

#[test]
fn exported_filename_sanitizes_paths_fallbacks_and_windows_devices() {
    assert_eq!(
        sanitize_exported_score_title(r#"../A<B>:C/D\\E?F*"#),
        "A B C D E F"
    );
    assert_eq!(sanitize_exported_score_title("////"), "untitled-score");
    assert_eq!(sanitize_exported_score_title("CON"), "_CON");
    assert_eq!(sanitize_exported_score_title("com1.demo"), "_com1.demo");
    assert_eq!(sanitize_exported_score_title("COM0"), "COM0");
    assert_eq!(sanitize_exported_score_title("LPT10"), "LPT10");
}

#[test]
fn export_round_trips_canonical_v2_without_mutating_managed_source() {
    let root = unique_test_dir("export_v2_round_trip");
    let imported_directory = root.path.join("imported");
    let exported_directory = root.path.join("exported");
    let song_id = "local-export-v2";
    let song = serde_json::json!({
        "name": "夜曲",
        "bpm": 98,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "formatVersion": 2,
        "songNotes": [
            {"time": 0, "key": "1Key0", "duration": 137},
            {"time": 421, "key": "1Key1", "duration": 2048}
        ]
    });
    let managed_path = save_imported_score_song_at(&imported_directory, song_id, &song)
        .expect("managed score should be saved");
    let managed_before = fs::read(&managed_path).expect("managed source should be readable");

    let result = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("score should be exported");

    assert_eq!(result.file_name, "夜曲.txt");
    assert_eq!(
        PathBuf::from(&result.path),
        exported_directory.join("夜曲.txt")
    );
    let exported: Value =
        serde_json::from_str(&fs::read_to_string(&result.path).expect("export should be readable"))
            .expect("export should be JSON");
    let songs = exported.as_array().expect("export should be an array");
    assert_eq!(songs.len(), 1);
    assert_eq!(
        songs[0],
        read_imported_score_song_at(&imported_directory, song_id).unwrap()
    );
    assert_eq!(songs[0]["formatVersion"], 2);
    assert_eq!(songs[0]["songNotes"][0]["duration"], 137);
    assert_eq!(songs[0]["songNotes"][1]["duration"], 2048);
    assert_eq!(fs::read(&managed_path).unwrap(), managed_before);
}

#[test]
fn export_keeps_v1_shape_and_importable_one_song_array() {
    let root = unique_test_dir("export_v1_shape");
    let imported_directory = root.path.join("imported");
    let exported_directory = root.path.join("exported");
    let song_id = "local-export-v1";
    save_imported_score_song_at(&imported_directory, song_id, &sample_song("Simple Song"))
        .expect("managed score should be saved");

    let result = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("score should be exported");
    let exported_song = read_raw_one_song_from_file(Path::new(&result.path))
        .expect("export should satisfy the one-song import contract");

    assert_eq!(result.file_name, "Simple Song.txt");
    assert_eq!(exported_song["name"], "Simple Song");
    assert!(exported_song.get("formatVersion").is_none());
    assert!(exported_song["songNotes"][0].get("duration").is_none());
}

#[test]
fn export_uses_collision_suffixes_without_overwriting_any_existing_object() {
    let root = unique_test_dir("export_collisions");
    let imported_directory = root.path.join("imported");
    let exported_directory = root.path.join("exported");
    let song_id = "local-export-collision";
    save_imported_score_song_at(&imported_directory, song_id, &sample_song("Collision"))
        .expect("managed score should be saved");
    fs::create_dir_all(&exported_directory).unwrap();
    fs::write(exported_directory.join("Collision.txt"), "keep me").unwrap();
    fs::create_dir(exported_directory.join("Collision (2).txt")).unwrap();

    let first = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("first export should skip collisions");
    let second = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("second export should use the next suffix");

    assert_eq!(first.file_name, "Collision (3).txt");
    assert_eq!(second.file_name, "Collision (4).txt");
    assert_eq!(
        fs::read_to_string(exported_directory.join("Collision.txt")).unwrap(),
        "keep me"
    );
    assert!(exported_directory.join("Collision (2).txt").is_dir());
}

#[test]
fn repeated_exports_use_second_and_third_suffixes_without_overwrite() {
    let root = unique_test_dir("export_repeated_suffixes");
    let imported_directory = root.path.join("imported");
    let exported_directory = root.path.join("exported");
    let song_id = "local-export-repeated";
    save_imported_score_song_at(&imported_directory, song_id, &sample_song("Repeated"))
        .expect("managed score should be saved");

    let first = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("first export should succeed");
    let first_content = fs::read(&first.path).expect("first export should be readable");
    let second = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("second export should succeed");
    let third = export_imported_score_song_at(&imported_directory, &exported_directory, song_id)
        .expect("third export should succeed");

    assert_eq!(first.file_name, "Repeated.txt");
    assert_eq!(second.file_name, "Repeated (2).txt");
    assert_eq!(third.file_name, "Repeated (3).txt");
    assert_eq!(fs::read(&first.path).unwrap(), first_content);
}

#[test]
fn export_rejects_missing_or_malformed_managed_sources() {
    let root = unique_test_dir("export_invalid_sources");
    let imported_directory = root.path.join("imported");
    let exported_directory = root.path.join("exported");

    let missing_error =
        export_imported_score_song_at(&imported_directory, &exported_directory, "local-missing")
            .expect_err("missing managed source must fail");
    assert!(missing_error.contains("No imported score file found"));
    assert!(!exported_directory.exists());

    write_raw_file(&imported_directory, "Broken__local-broken.txt", "not json");
    let malformed_error =
        export_imported_score_song_at(&imported_directory, &exported_directory, "local-broken")
            .expect_err("malformed managed source must fail");
    assert!(malformed_error.contains("No valid imported score file found"));
    assert!(!exported_directory.exists());
}

#[test]
fn canonical_filename_truncates_without_splitting_unicode_scalars() {
    let long_name = "曲".repeat(70);
    let sanitized = sanitize_score_title_segment(&long_name);

    assert_eq!(sanitized.chars().count(), 64);
    assert_eq!(sanitized, "曲".repeat(64));
}

#[test]
fn legacy_filename_parsing_extracts_id() {
    let parsed = parse_managed_score_file_name("local-1.json").unwrap();

    assert_eq!(parsed.id, "local-1");
    assert!(matches!(parsed.naming, ManagedScoreFileNaming::Legacy));
    assert!(matches!(parsed.extension, ManagedScoreFileExtension::Json));
}

#[test]
fn canonical_filename_parsing_extracts_final_id_segment() {
    let parsed = parse_managed_score_file_name("夜曲__demo__local-1.json").unwrap();

    assert_eq!(parsed.id, "local-1");
    assert!(matches!(parsed.naming, ManagedScoreFileNaming::Canonical));
    assert!(matches!(parsed.extension, ManagedScoreFileExtension::Json));
}

#[test]
fn malformed_canonical_filename_is_rejected() {
    assert!(parse_managed_score_file_name("bad<name>__local-1.json").is_none());
    assert!(parse_managed_score_file_name("title__bad/id.json").is_none());
    assert!(parse_managed_score_file_name("title__local-1.json.tmp").is_none());
}

#[test]
fn rejected_ids_do_not_escape_supplied_directory() {
    let test_dir = unique_test_dir("no_escape");
    let outside_file = test_dir
        .path
        .parent()
        .expect("test directory should have parent")
        .join("escape.json");

    assert!(
        save_imported_score_song_at(&test_dir.path, "../escape", &sample_song("Escape")).is_err()
    );
    assert!(delete_imported_score_file_at(&test_dir.path, "../escape").is_err());
    assert!(!outside_file.exists());
}

#[test]
fn new_save_uses_canonical_readable_filename() {
    let test_dir = unique_test_dir("save_canonical");
    let song = sample_song("Readable Song");
    let file_path = save_imported_score_song_at(&test_dir.path, "local-1", &song).unwrap();

    assert_eq!(file_path.file_name().unwrap(), "Readable Song__local-1.txt");
    assert!(file_path.exists());
}

#[test]
fn new_save_preserves_and_reports_conflicting_existing_candidates() {
    let test_dir = unique_test_dir("save_no_pre_scan");
    let song = sample_song("Readable Song");

    write_score_file(
        &test_dir.path,
        "Old Title__local-1.json",
        &sample_song("Old Title"),
    );
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Legacy"));

    assert!(save_imported_score_song_at(&test_dir.path, "local-1", &song).is_err());

    assert!(!test_dir.path.join("Readable Song__local-1.txt").exists());
    assert!(test_dir.path.join("Old Title__local-1.json").exists());
    assert!(test_dir.path.join("local-1.json").exists());
}

#[test]
fn legacy_file_can_still_be_read_by_id() {
    let test_dir = unique_test_dir("read_legacy");
    let song = sample_song("Legacy");

    write_score_file(&test_dir.path, "local-1.json", &song);

    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );
}

#[test]
fn canonical_file_can_be_read_by_id() {
    let test_dir = unique_test_dir("read_canonical");
    let song = sample_song("Canonical");

    write_score_file(&test_dir.path, "Canonical__local-1.json", &song);

    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );
}

#[test]
fn read_by_id_falls_back_from_invalid_canonical_to_valid_legacy() {
    let test_dir = unique_test_dir("read_fallback_legacy");
    let legacy_song = sample_song("Legacy");

    write_raw_file(&test_dir.path, "Broken__local-1.json", "[{}]");
    write_score_file(&test_dir.path, "local-1.json", &legacy_song);

    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        legacy_song
    );
    assert_eq!(
        fs::read_to_string(test_dir.path.join("Broken__local-1.json")).unwrap(),
        "[{}]"
    );
}

#[test]
fn read_by_id_reports_all_invalid_candidate_errors() {
    let test_dir = unique_test_dir("read_all_invalid");

    write_raw_file(&test_dir.path, "Broken__local-1.json", "[{}]");
    write_raw_file(
        &test_dir.path,
        "local-1.json",
        r#"[{"name":"Broken","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":{}}]"#,
    );

    let error = read_imported_score_song_at(&test_dir.path, "local-1").unwrap_err();

    assert!(error.contains("No valid imported score file found for ID local-1"));
    assert!(error.contains("Broken__local-1.json"));
    assert!(error.contains("local-1.json"));
    assert!(error.contains("field name must be a string"));
    assert!(error.contains("songNotes must be an array"));
}

#[test]
fn managed_song_validation_rejects_empty_object_song() {
    let test_dir = unique_test_dir("validate_empty_object");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(&test_dir.path, "Broken__local-1.json", "[{}]");

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("field name must be a string"));
}

#[test]
fn managed_song_validation_rejects_invalid_song_notes() {
    let test_dir = unique_test_dir("validate_song_notes");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Broken__local-1.json",
        r#"[{"name":"Broken","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":{}}]"#,
    );

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("songNotes must be an array"));
}

#[test]
fn managed_song_validation_rejects_invalid_note_time_or_key() {
    let test_dir = unique_test_dir("validate_note_fields");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Broken__local-1.json",
        r#"[{"name":"Broken","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":[{"time":"0","key":""}]}]"#,
    );

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("songNotes[0].time must be a number"));
}

#[test]
fn managed_song_validation_rejects_empty_note_key() {
    let test_dir = unique_test_dir("validate_note_key");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Broken__local-1.json",
        r#"[{"name":"Broken","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":[{"time":0,"key":""}]}]"#,
    );

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("songNotes[0].key must be a non-empty string"));
}

#[test]
fn managed_song_validation_rejects_invalid_note_duration() {
    let test_dir = unique_test_dir("validate_note_duration");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Broken__local-1.json",
        r#"[{"name":"Broken","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":[{"time":0,"key":"1Key0","duration":-5}]}]"#,
    );

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("songNotes[0].duration must be a positive number"));
}

#[test]
fn managed_song_validation_accepts_v2_duration() {
    let test_dir = unique_test_dir("validate_v2_duration");
    let file_path = test_dir.path.join("Valid__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Valid__local-1.json",
        r#"[{"name":"Valid","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"formatVersion":2,"songNotes":[{"time":0,"key":"1Key0","duration":1500}]}]"#,
    );

    let song = read_one_song_from_file(&file_path).unwrap();

    assert_eq!(song["songNotes"][0]["duration"], serde_json::json!(1500));
}

#[test]
fn managed_song_duration_limit_is_inclusive() {
    let test_dir = unique_test_dir("duration_limit");
    let valid_path = test_dir.path.join("Valid__local-1.json");
    let invalid_path = test_dir.path.join("Invalid__local-2.json");

    write_raw_file(
        &test_dir.path,
        "Valid__local-1.json",
        r#"[{"name":"Valid","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"formatVersion":2,"songNotes":[{"time":0,"key":"1Key0","duration":60000}]}]"#,
    );
    write_raw_file(
        &test_dir.path,
        "Invalid__local-2.json",
        r#"[{"name":"Invalid","bpm":120,"bitsPerPage":16,"pitchLevel":0,"isComposed":false,"formatVersion":2,"songNotes":[{"time":0,"key":"1Key0","duration":60001}]}]"#,
    );

    assert!(read_one_song_from_file(&valid_path).is_ok());
    assert!(read_one_song_from_file(&invalid_path).is_err());
}

#[test]
fn managed_v2_storage_round_trip_preserves_marker_and_duration() {
    let test_dir = unique_test_dir("v2_round_trip");
    let song = serde_json::json!({
        "name": "Round Trip",
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "formatVersion": 2,
        "songNotes": [{"time": 0, "key": "1Key0", "duration": 1500}]
    });

    save_imported_score_song_at(&test_dir.path, "local-1", &song).unwrap();
    let restored = read_imported_score_song_at(&test_dir.path, "local-1").unwrap();

    assert_eq!(restored["formatVersion"], serde_json::json!(2));
    assert_eq!(
        restored["songNotes"][0]["duration"],
        serde_json::json!(1500)
    );
}

#[test]
fn migration_upgrades_old_duration_file_without_marker() {
    let test_dir = unique_test_dir("upgrade_old_v2");
    let old_song = unversioned_duration_song("Old V2");
    write_score_file(&test_dir.path, "Old V2__local-1.txt", &old_song);

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();
    let restored = read_imported_score_song_at(&test_dir.path, "local-1").unwrap();

    assert!(report.failed.is_empty());
    assert_eq!(restored["formatVersion"], serde_json::json!(2));
    assert_eq!(
        restored["songNotes"][0]["duration"],
        serde_json::json!(1500)
    );
    assert_eq!(
        read_raw_one_song_from_file(&test_dir.path.join("Old V2__local-1.txt")).unwrap()
            ["formatVersion"],
        serde_json::json!(2)
    );
}

#[test]
fn direct_save_upgrades_existing_final_txt_content() {
    let test_dir = unique_test_dir("save_upgrade_final");
    let song = unversioned_duration_song("Existing V2");
    let final_path = test_dir.path.join("Existing V2__local-1.txt");
    write_score_file(&test_dir.path, "Existing V2__local-1.txt", &song);

    save_imported_score_song_at(&test_dir.path, "local-1", &song).unwrap();

    let raw = read_raw_one_song_from_file(&final_path).unwrap();
    assert_eq!(raw["formatVersion"], serde_json::json!(2));
    assert_eq!(raw["songNotes"][0]["duration"], serde_json::json!(1500));
}

#[test]
fn migration_renames_legacy_file_and_rewrites_v2_marker() {
    let test_dir = unique_test_dir("upgrade_legacy_rename");
    let song = unversioned_duration_song("Legacy V2");
    write_score_file(&test_dir.path, "local-1.json", &song);

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();
    let final_path = test_dir.path.join("Legacy V2__local-1.txt");
    let raw = read_raw_one_song_from_file(&final_path).unwrap();

    assert_eq!(report.renamed_count, 1);
    assert!(!test_dir.path.join("local-1.json").exists());
    assert_eq!(raw["formatVersion"], serde_json::json!(2));
}

#[test]
fn migration_renames_outdated_canonical_and_rewrites_v2_marker() {
    let test_dir = unique_test_dir("upgrade_outdated_rename");
    let song = unversioned_duration_song("Current V2");
    write_score_file(&test_dir.path, "Old V2__local-1.json", &song);

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();
    let final_path = test_dir.path.join("Current V2__local-1.txt");
    let raw = read_raw_one_song_from_file(&final_path).unwrap();

    assert_eq!(report.renamed_count, 1);
    assert!(!test_dir.path.join("Old V2__local-1.json").exists());
    assert_eq!(raw["formatVersion"], serde_json::json!(2));
}

#[test]
fn explicit_v1_duration_is_removed_from_managed_read_and_storage() {
    let test_dir = unique_test_dir("normalize_explicit_v1");
    let song = serde_json::json!({
        "name": "Explicit V1",
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "formatVersion": 1,
        "songNotes": [{"time": 0, "key": "1Key0", "duration": 1500}]
    });
    write_score_file(&test_dir.path, "Explicit V1__local-1.txt", &song);

    let read_song = read_imported_score_song_at(&test_dir.path, "local-1").unwrap();
    assert!(read_song["songNotes"][0].get("duration").is_none());

    save_imported_score_song_at(&test_dir.path, "local-1", &song).unwrap();
    let raw = read_raw_one_song_from_file(&test_dir.path.join("Explicit V1__local-1.txt")).unwrap();
    assert_eq!(raw["formatVersion"], serde_json::json!(1));
    assert!(raw["songNotes"][0].get("duration").is_none());
}

#[test]
fn migration_does_not_convert_ordinary_v1_file() {
    let test_dir = unique_test_dir("keep_v1");
    let song = sample_song("V1");
    write_score_file(&test_dir.path, "V1__local-1.txt", &song);

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();
    let restored = read_imported_score_song_at(&test_dir.path, "local-1").unwrap();

    assert!(report.failed.is_empty());
    assert!(restored.get("formatVersion").is_none());
    assert!(
        read_raw_one_song_from_file(&test_dir.path.join("V1__local-1.txt"))
            .unwrap()
            .get("formatVersion")
            .is_none()
    );
}

#[test]
fn semantic_comparison_detects_duration_changes() {
    let with_duration = serde_json::json!({
        "name": "Song",
        "bpm": 120.0,
        "bitsPerPage": 16.0,
        "pitchLevel": 0.0,
        "isComposed": false,
        "songNotes": [{ "time": 0.0, "key": "1Key0", "duration": 1500.0 }]
    });
    let without_duration = serde_json::json!({
        "name": "Song",
        "bpm": 120.0,
        "bitsPerPage": 16.0,
        "pitchLevel": 0.0,
        "isComposed": false,
        "songNotes": [{ "time": 0.0, "key": "1Key0" }]
    });

    assert_ne!(
        semantic_song_from_value(&with_duration).unwrap(),
        semantic_song_from_value(&without_duration).unwrap()
    );
}

#[test]
fn explicit_v1_semantics_ignore_duration_fields() {
    let with_duration = serde_json::json!({
        "name": "V1",
        "bpm": 120.0,
        "bitsPerPage": 16.0,
        "pitchLevel": 0.0,
        "isComposed": false,
        "formatVersion": 1,
        "songNotes": [{ "time": 0.0, "key": "1Key0", "duration": 1500.0 }]
    });
    let without_duration = serde_json::json!({
        "name": "V1",
        "bpm": 120.0,
        "bitsPerPage": 16.0,
        "pitchLevel": 0.0,
        "isComposed": false,
        "formatVersion": 1,
        "songNotes": [{ "time": 0.0, "key": "1Key0" }]
    });

    assert_eq!(
        semantic_song_from_value(&with_duration).unwrap(),
        semantic_song_from_value(&without_duration).unwrap()
    );
}

#[test]
fn managed_song_validation_rejects_invalid_scalar_fields() {
    let test_dir = unique_test_dir("validate_scalars");
    let file_path = test_dir.path.join("Broken__local-1.json");

    write_raw_file(
        &test_dir.path,
        "Broken__local-1.json",
        r#"[{"name":"Broken","bpm":"120","bitsPerPage":16,"pitchLevel":0,"isComposed":false,"songNotes":[]}]"#,
    );

    let error = read_one_song_from_file(&file_path).unwrap_err();

    assert!(error.contains("field bpm must be a number"));
}

#[test]
fn existence_lookup_supports_both_formats() {
    let test_dir = unique_test_dir("exists_formats");

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Legacy"));
    write_score_file(
        &test_dir.path,
        "Canonical__local-2.json",
        &sample_song("Canonical"),
    );

    assert!(imported_score_file_exists_at(&test_dir.path, "local-1").unwrap());
    assert!(imported_score_file_exists_at(&test_dir.path, "local-2").unwrap());
    assert!(!imported_score_file_exists_at(&test_dir.path, "local-3").unwrap());
}

#[test]
fn delete_by_id_removes_legacy_files() {
    let test_dir = unique_test_dir("delete_legacy");

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Legacy"));

    assert!(delete_imported_score_file_at(&test_dir.path, "local-1").unwrap());
    assert!(!test_dir.path.join("local-1.json").exists());
}

#[test]
fn delete_by_id_removes_canonical_files() {
    let test_dir = unique_test_dir("delete_canonical");

    write_score_file(
        &test_dir.path,
        "Canonical__local-1.json",
        &sample_song("Canonical"),
    );

    assert!(delete_imported_score_file_at(&test_dir.path, "local-1").unwrap());
    assert!(!test_dir.path.join("Canonical__local-1.json").exists());
}

#[test]
fn delete_by_id_removes_redundant_legacy_and_canonical_files() {
    let test_dir = unique_test_dir("delete_duplicates");

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Legacy"));
    write_score_file(
        &test_dir.path,
        "Canonical__local-1.json",
        &sample_song("Canonical"),
    );

    assert!(delete_imported_score_file_at(&test_dir.path, "local-1").unwrap());
    assert!(!test_dir.path.join("local-1.json").exists());
    assert!(!test_dir.path.join("Canonical__local-1.json").exists());
}

#[test]
fn unrelated_json_files_are_preserved() {
    let test_dir = unique_test_dir("preserve_unrelated");

    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(test_dir.path.join("notes.json"), "[]").unwrap();
    write_score_file(
        &test_dir.path,
        "Canonical__local-1.json",
        &sample_song("Canonical"),
    );

    clear_imported_score_files_at(&test_dir.path).unwrap();

    assert!(test_dir.path.join("notes.json").exists());
    assert!(!test_dir.path.join("Canonical__local-1.json").exists());
}

#[test]
fn reconciliation_creates_missing_file() {
    let test_dir = unique_test_dir("reconcile_create");

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Created"),
        }],
    )
    .unwrap();

    assert_eq!(report.created_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-1"]);
    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        sample_song("Created")
    );
    assert!(test_dir.path.join("Created__local-1.txt").exists());
}

#[test]
fn batch_reconciliation_scans_directory_once() {
    let test_dir = unique_test_dir("reconcile_one_scan");
    let scan_count = Cell::new(0);

    let report = reconcile_imported_score_files_at_with_scan(
        &test_dir.path,
        vec![
            ImportedScoreReconcileEntry {
                song_id: "local-1".to_string(),
                song: sample_song("One"),
            },
            ImportedScoreReconcileEntry {
                song_id: "local-2".to_string(),
                song: sample_song("Two"),
            },
        ],
        |directory| {
            scan_count.set(scan_count.get() + 1);
            scan_managed_score_files(directory)
        },
    )
    .unwrap();

    assert_eq!(scan_count.get(), 1);
    assert_eq!(report.created_count, 2);
}

#[test]
fn batch_reconciliation_creates_many_entries_without_duplicates() {
    let test_dir = unique_test_dir("reconcile_many_create");

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![
            ImportedScoreReconcileEntry {
                song_id: "local-1".to_string(),
                song: sample_song("One"),
            },
            ImportedScoreReconcileEntry {
                song_id: "local-2".to_string(),
                song: sample_song("Two"),
            },
            ImportedScoreReconcileEntry {
                song_id: "local-3".to_string(),
                song: sample_song("Three"),
            },
        ],
    )
    .unwrap();
    let files = scan_managed_score_files(&test_dir.path).unwrap();

    assert_eq!(report.created_count, 3);
    assert_eq!(files.len(), 3);
    assert!(test_dir.path.join("One__local-1.txt").exists());
    assert!(test_dir.path.join("Two__local-2.txt").exists());
    assert!(test_dir.path.join("Three__local-3.txt").exists());
}

#[test]
fn batch_reconciliation_updates_index_after_create_for_repeated_id() {
    let test_dir = unique_test_dir("reconcile_index_create");
    let entry = || ImportedScoreReconcileEntry {
        song_id: "local-1".to_string(),
        song: sample_song("Created"),
    };

    let report = reconcile_imported_score_files_at(&test_dir.path, vec![entry(), entry()]).unwrap();

    assert_eq!(report.created_count, 1);
    assert_eq!(report.unchanged_count, 1);
    assert_eq!(scan_managed_score_files(&test_dir.path).unwrap().len(), 1);
}

#[test]
fn reconciliation_renames_valid_legacy_file() {
    let test_dir = unique_test_dir("reconcile_rename_legacy");

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Current Name"));

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current Name"),
        }],
    )
    .unwrap();

    assert_eq!(report.renamed_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-1"]);
    assert!(!test_dir.path.join("local-1.json").exists());
    assert!(test_dir.path.join("Current Name__local-1.txt").exists());
}

#[test]
fn batch_reconciliation_updates_index_after_rename_for_repeated_id() {
    let test_dir = unique_test_dir("reconcile_index_rename");
    let entry = || ImportedScoreReconcileEntry {
        song_id: "local-1".to_string(),
        song: sample_song("Current Name"),
    };

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Current Name"));

    let report = reconcile_imported_score_files_at(&test_dir.path, vec![entry(), entry()]).unwrap();

    assert_eq!(report.renamed_count, 1);
    assert_eq!(report.unchanged_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-1"]);
    assert_eq!(scan_managed_score_files(&test_dir.path).unwrap().len(), 1);
    assert!(test_dir.path.join("Current Name__local-1.txt").exists());
}

#[test]
fn reconciliation_renames_outdated_canonical_file() {
    let test_dir = unique_test_dir("reconcile_rename_canonical");

    write_score_file(
        &test_dir.path,
        "Old Name__local-1.json",
        &sample_song("Current Name"),
    );

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current Name"),
        }],
    )
    .unwrap();

    assert_eq!(report.renamed_count, 1);
    assert!(!test_dir.path.join("Old Name__local-1.json").exists());
    assert!(test_dir.path.join("Current Name__local-1.txt").exists());
}

#[test]
fn reconciliation_leaves_existing_valid_canonical_file_unchanged() {
    let test_dir = unique_test_dir("reconcile_unchanged");

    write_score_file(
        &test_dir.path,
        "Current Name__local-1.json",
        &sample_song("Current Name"),
    );

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current Name"),
        }],
    )
    .unwrap();

    assert_eq!(report.renamed_count, 1);
    assert!(test_dir.path.join("Current Name__local-1.txt").exists());
}

#[test]
fn reconciliation_is_idempotent() {
    let test_dir = unique_test_dir("reconcile_idempotent");
    let entry = || ImportedScoreReconcileEntry {
        song_id: "local-1".to_string(),
        song: sample_song("Stable"),
    };

    let first_report = reconcile_imported_score_files_at(&test_dir.path, vec![entry()]).unwrap();
    let second_report = reconcile_imported_score_files_at(&test_dir.path, vec![entry()]).unwrap();

    assert_eq!(first_report.created_count, 1);
    assert_eq!(second_report.unchanged_count, 1);
    assert_eq!(scan_managed_score_files(&test_dir.path).unwrap().len(), 1);
}

#[test]
fn reconciliation_isolates_failure_and_continues() {
    let test_dir = unique_test_dir("reconcile_partial_failure");

    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(test_dir.path.join("Broken__local-1.json"), "{}").unwrap();

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![
            ImportedScoreReconcileEntry {
                song_id: "local-1".to_string(),
                song: sample_song("Broken"),
            },
            ImportedScoreReconcileEntry {
                song_id: "local-2".to_string(),
                song: sample_song("Created"),
            },
        ],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert_eq!(report.created_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-2"]);
    assert!(test_dir.path.join("Created__local-2.txt").exists());
}

#[test]
fn reconciliation_fails_invalid_canonical_with_valid_legacy_but_read_falls_back() {
    let test_dir = unique_test_dir("reconcile_invalid_canonical_valid_legacy");
    let legacy_song = sample_song("Legacy");

    write_raw_file(&test_dir.path, "Broken__local-1.json", "[{}]");
    write_score_file(&test_dir.path, "local-1.json", &legacy_song);

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Broken"),
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert!(test_dir.path.join("Broken__local-1.json").exists());
    assert!(test_dir.path.join("local-1.json").exists());
    assert_eq!(
        fs::read_to_string(test_dir.path.join("Broken__local-1.json")).unwrap(),
        "[{}]"
    );
    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        legacy_song
    );
}

#[test]
fn reconciliation_does_not_overwrite_invalid_existing_managed_file() {
    let test_dir = unique_test_dir("reconcile_preserve_invalid");
    let invalid_file_path = test_dir.path.join("Broken__local-1.json");

    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(&invalid_file_path, "{}").unwrap();

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Broken"),
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert_eq!(fs::read_to_string(&invalid_file_path).unwrap(), "{}");
}

#[test]
fn reconciliation_does_not_delete_invalid_redundant_managed_file() {
    let test_dir = unique_test_dir("reconcile_keep_invalid_redundant");
    let invalid_file_path = test_dir.path.join("Old Broken__local-1.json");

    fs::create_dir_all(&test_dir.path).unwrap();
    write_score_file(
        &test_dir.path,
        "Current__local-1.json",
        &sample_song("Current"),
    );
    fs::write(&invalid_file_path, "{}").unwrap();

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current"),
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert!(test_dir.path.join("Current__local-1.json").exists());
    assert_eq!(fs::read_to_string(&invalid_file_path).unwrap(), "{}");
}

#[test]
fn reconciliation_handles_legacy_and_canonical_for_one_id_safely() {
    let test_dir = unique_test_dir("reconcile_duplicate_formats");

    write_score_file(&test_dir.path, "local-1.json", &sample_song("Current"));
    write_score_file(
        &test_dir.path,
        "Current__local-1.json",
        &sample_song("Current"),
    );

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current"),
        }],
    )
    .unwrap();

    assert_eq!(report.renamed_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-1"]);
    assert!(test_dir.path.join("Current__local-1.txt").exists());
    assert!(!test_dir.path.join("local-1.json").exists());
}

#[test]
fn reconciliation_rejects_matching_canonical_with_mismatching_legacy() {
    let test_dir = unique_test_dir("reconcile_canonical_conflicting_legacy");
    let canonical_path = test_dir.path.join("Current__local-1.json");
    let legacy_path = test_dir.path.join("local-1.json");

    write_score_file(
        &test_dir.path,
        "Current__local-1.json",
        &sample_song("Current"),
    );
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Wrong"));

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current"),
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert!(report.failed[0].error.contains("local-1.json"));
    assert!(canonical_path.exists());
    assert!(legacy_path.exists());
}

#[test]
fn reconciliation_rejects_matching_canonical_with_mismatching_second_canonical() {
    let test_dir = unique_test_dir("reconcile_conflicting_canonicals");
    let expected_path = test_dir.path.join("Current__local-1.json");
    let conflicting_path = test_dir.path.join("Wrong__local-1.json");

    write_score_file(
        &test_dir.path,
        "Current__local-1.json",
        &sample_song("Current"),
    );
    write_score_file(&test_dir.path, "Wrong__local-1.json", &sample_song("Wrong"));

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Current"),
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert!(report.failed[0].error.contains("Wrong__local-1.json"));
    assert!(expected_path.exists());
    assert!(conflicting_path.exists());
}

#[test]
fn reconciliation_rejects_mismatching_canonical_with_matching_legacy() {
    let test_dir = unique_test_dir("reconcile_mismatching_canonical_matching_legacy");
    let expected = sample_song("Current");
    let mut conflicting = expected.clone();
    conflicting["songNotes"][0]["key"] = serde_json::json!("1Key9");

    write_score_file(&test_dir.path, "Current__local-1.json", &conflicting);
    write_score_file(&test_dir.path, "local-1.json", &expected);

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: expected,
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert!(test_dir.path.join("Current__local-1.json").exists());
    assert!(test_dir.path.join("local-1.json").exists());
}

#[test]
fn reconciliation_conflicting_song_does_not_prevent_later_verification() {
    let test_dir = unique_test_dir("reconcile_conflict_then_success");

    write_score_file(&test_dir.path, "One__local-1.json", &sample_song("One"));
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Wrong"));

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![
            ImportedScoreReconcileEntry {
                song_id: "local-1".to_string(),
                song: sample_song("One"),
            },
            ImportedScoreReconcileEntry {
                song_id: "local-2".to_string(),
                song: sample_song("Two"),
            },
        ],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert_eq!(report.created_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-2"]);
    assert!(test_dir.path.join("Two__local-2.txt").exists());
}

#[test]
fn reconciliation_ignores_unknown_fields_when_semantics_match() {
    let test_dir = unique_test_dir("reconcile_unknown_fields");
    let expected = sample_song("Expected");
    let mut actual = expected.clone();

    actual
        .as_object_mut()
        .unwrap()
        .insert("harmlessExtra".to_string(), serde_json::json!(true));
    write_score_file(&test_dir.path, "Expected__local-1.json", &actual);

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: expected,
        }],
    )
    .unwrap();

    assert_eq!(report.renamed_count, 1);
    assert_eq!(report.verified_song_ids, vec!["local-1"]);
}

#[test]
fn reconciliation_rejects_content_mismatched_canonical_without_modifying_it() {
    let test_dir = unique_test_dir("reconcile_mismatched_canonical");
    let expected = sample_song("Expected");
    let mut actual = expected.clone();
    actual["songNotes"][0]["key"] = serde_json::json!("1Key9");
    let file_path = test_dir.path.join("Expected__local-1.json");

    write_score_file(&test_dir.path, "Expected__local-1.json", &actual);
    let original_content = fs::read_to_string(&file_path).unwrap();

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: expected,
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
    assert_eq!(fs::read_to_string(&file_path).unwrap(), original_content);
    assert!(file_path.exists());
}

#[test]
fn reconciliation_rejects_different_note_order() {
    let test_dir = unique_test_dir("reconcile_note_order");
    let expected = serde_json::json!({
        "name": "Ordered",
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "songNotes": [
            { "time": 0, "key": "1Key0" },
            { "time": 500, "key": "1Key1" }
        ]
    });
    let actual = serde_json::json!({
        "name": "Ordered",
        "bpm": 120,
        "bitsPerPage": 16,
        "pitchLevel": 0,
        "isComposed": false,
        "songNotes": [
            { "time": 500, "key": "1Key1" },
            { "time": 0, "key": "1Key0" }
        ]
    });

    write_score_file(&test_dir.path, "Ordered__local-1.json", &actual);
    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: expected,
        }],
    )
    .unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.verified_song_ids.is_empty());
}

#[test]
fn reconciliation_preserves_unrelated_json_while_verifying_managed_file() {
    let test_dir = unique_test_dir("reconcile_preserve_unrelated");

    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(test_dir.path.join("notes.json"), "[]").unwrap();
    write_score_file(
        &test_dir.path,
        "Expected__local-1.json",
        &sample_song("Expected"),
    );

    let report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song: sample_song("Expected"),
        }],
    )
    .unwrap();

    assert_eq!(report.verified_song_ids, vec!["local-1"]);
    assert!(test_dir.path.join("notes.json").exists());
}

#[test]
fn clear_removes_only_recognized_managed_final_json_files() {
    let test_dir = unique_test_dir("clear_managed");

    fs::create_dir_all(&test_dir.path).expect("directory should be created");
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Legacy"));
    write_score_file(
        &test_dir.path,
        "Canonical__local-2.json",
        &sample_song("Canonical"),
    );
    fs::write(test_dir.path.join("bad name.json"), "[]")
        .expect("invalid ID file should be written");
    fs::write(test_dir.path.join("local-3.txt"), "[]").expect("non-json file should be written");
    fs::write(test_dir.path.join("local-4.json.tmp"), "stale")
        .expect("temporary file should be written");
    fs::create_dir(test_dir.path.join("local-5.json"))
        .expect("directory with json suffix should be created");

    assert_eq!(clear_imported_score_files_at(&test_dir.path).unwrap(), 3);
    assert!(!test_dir.path.join("local-1.json").exists());
    assert!(!test_dir.path.join("Canonical__local-2.json").exists());
    assert!(test_dir.path.join("bad name.json").exists());
    assert!(!test_dir.path.join("local-3.txt").exists());
    assert!(test_dir.path.join("local-4.json.tmp").exists());
    assert!(test_dir.path.join("local-5.json").exists());
}

#[test]
fn txt_and_json_candidates_use_required_preference_order() {
    let test_dir = unique_test_dir("candidate_preference");
    let song = sample_song("Preferred");
    write_score_file(&test_dir.path, "Preferred__local-1.json", &song);
    write_score_file(&test_dir.path, "local-1.json", &song);
    write_score_file(&test_dir.path, "local-1.txt", &song);
    write_score_file(&test_dir.path, "Preferred__local-1.txt", &song);

    let files = managed_score_files_for_id(&test_dir.path, "local-1").unwrap();
    let names = files
        .into_iter()
        .map(|file| file.file_name)
        .collect::<Vec<_>>();

    assert_eq!(
        names,
        vec![
            "Preferred__local-1.txt",
            "local-1.txt",
            "Preferred__local-1.json",
            "local-1.json",
        ]
    );
}

#[test]
fn invalid_txt_read_falls_back_to_valid_json() {
    let test_dir = unique_test_dir("read_txt_fallback_json");
    let song = sample_song("Fallback");
    write_raw_file(&test_dir.path, "Fallback__local-1.txt", "not json");
    write_score_file(&test_dir.path, "Fallback__local-1.json", &song);

    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );
}

#[test]
fn generic_storage_migration_is_idempotent_and_deduplicates_repeated_ids() {
    let test_dir = unique_test_dir("generic_migration_idempotent");
    let song = sample_song("Migrated");
    write_score_file(&test_dir.path, "local-1.json", &song);

    let first = migrate_imported_score_storage_at(
        &test_dir.path,
        vec!["local-1".to_string(), "local-1".to_string()],
    )
    .unwrap();
    let second =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();

    assert_eq!(first.renamed_count, 1);
    assert_eq!(second.unchanged_count, 1);
    assert!(test_dir.path.join("Migrated__local-1.txt").exists());
    assert_eq!(scan_managed_score_files(&test_dir.path).unwrap().len(), 1);
}

#[test]
fn generic_storage_migration_scans_directory_once() {
    let test_dir = unique_test_dir("generic_migration_scan_once");
    write_score_file(&test_dir.path, "local-1.json", &sample_song("One"));
    write_score_file(&test_dir.path, "local-2.json", &sample_song("Two"));
    let scan_count = Cell::new(0);

    migrate_imported_score_storage_at_with_scan(
        &test_dir.path,
        vec!["local-1".to_string(), "local-2".to_string()],
        |directory| {
            scan_count.set(scan_count.get() + 1);
            scan_managed_score_files(directory)
        },
    )
    .unwrap();

    assert_eq!(scan_count.get(), 1);
}

#[test]
fn generic_storage_migration_preserves_conflicting_candidates() {
    let test_dir = unique_test_dir("generic_migration_conflict");
    write_score_file(
        &test_dir.path,
        "Conflict__local-1.txt",
        &sample_song("Conflict"),
    );
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Different"));

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(test_dir.path.join("Conflict__local-1.txt").exists());
    assert!(test_dir.path.join("local-1.json").exists());
}

#[test]
fn canonical_directory_collision_is_never_replaced_or_backed_up() {
    let test_dir = unique_test_dir("canonical_directory_collision");
    let song = sample_song("Occupied");
    let target = test_dir.path.join("Occupied__local-1.txt");
    let marker = target.join("keep.txt");
    fs::create_dir_all(&target).unwrap();
    fs::write(&marker, "keep").unwrap();

    let save_error = save_imported_score_song_at(&test_dir.path, "local-1", &song).unwrap_err();
    let durable_write_error =
        write_imported_score_song_file(&target, "local-1", &song).unwrap_err();
    let reconcile_report = reconcile_imported_score_files_at(
        &test_dir.path,
        vec![ImportedScoreReconcileEntry {
            song_id: "local-1".to_string(),
            song,
        }],
    )
    .unwrap();

    assert!(save_error.contains("not a regular file"));
    assert!(durable_write_error.contains("non-regular"));
    assert_eq!(reconcile_report.failed.len(), 1);
    assert!(target.is_dir());
    assert_eq!(fs::read_to_string(marker).unwrap(), "keep");
    assert!(!test_dir.path.join("Occupied__local-1.txt.bak").exists());
    assert!(!test_dir.path.join("Occupied__local-1.txt.tmp").exists());
}

#[test]
fn non_regular_managed_candidate_with_regular_fallback_fails_migration_safely() {
    let test_dir = unique_test_dir("non_regular_with_fallback");
    let song = sample_song("Occupied");
    let non_regular = test_dir.path.join("Occupied__local-1.txt");
    let marker = non_regular.join("keep.txt");
    let fallback = test_dir.path.join("local-1.json");
    fs::create_dir_all(&non_regular).unwrap();
    fs::write(&marker, "keep").unwrap();
    write_score_file(&test_dir.path, "local-1.json", &song);

    assert!(imported_score_file_exists_at(&test_dir.path, "local-1").unwrap());
    assert_eq!(
        list_imported_score_files_at(&test_dir.path).unwrap().len(),
        1
    );
    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();

    assert_eq!(report.failed.len(), 1);
    assert!(report.failed[0].error.contains("not a regular file"));
    assert!(non_regular.is_dir());
    assert_eq!(fs::read_to_string(marker).unwrap(), "keep");
    assert!(fallback.is_file());
}

#[test]
fn post_rename_validation_failure_rolls_back_without_updating_index() {
    let test_dir = unique_test_dir("post_rename_rollback");
    let source = test_dir.path.join("local-1.json");
    let target = test_dir.path.join("Rollback__local-1.txt");
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Rollback"));
    let file_index =
        managed_score_file_index_from_files(scan_managed_score_files(&test_dir.path).unwrap());

    let error = rename_and_validate_managed_score_file(&source, &target, |_| {
        Err("injected metadata failure".to_string())
    })
    .err()
    .unwrap();

    assert!(error.contains("original source was restored"));
    assert!(source.is_file());
    assert!(!target.exists());
    assert_eq!(file_index["local-1"][0].path, source);
}

#[test]
fn post_rename_canonical_rewrite_failure_restores_original_source() {
    let test_dir = unique_test_dir("post_rename_rewrite_rollback");
    let source = test_dir.path.join("local-1.json");
    let target = test_dir.path.join("Rollback V2__local-1.txt");
    let temp_collision = test_dir.path.join("Rollback V2__local-1.txt.tmp");
    let song = unversioned_duration_song("Rollback V2");
    write_score_file(&test_dir.path, "local-1.json", &song);
    fs::create_dir_all(&temp_collision).unwrap();

    let error = rename_and_validate_managed_score_file(&source, &target, |target_path| {
        ensure_canonical_managed_song_content(target_path, "local-1", &song)?;
        managed_score_file_from_path(
            target_path.to_path_buf(),
            "local-1".to_string(),
            ManagedScoreFileNaming::Canonical,
            ManagedScoreFileExtension::Txt,
        )
    })
    .err()
    .unwrap();

    assert!(error.contains("original source was restored"));
    assert!(source.is_file());
    assert!(!target.exists());
    assert!(temp_collision.is_dir());
    assert!(read_raw_one_song_from_file(&source).unwrap()["formatVersion"].is_null());
}

#[test]
fn cleanup_revalidates_redundant_candidate_before_deleting() {
    let test_dir = unique_test_dir("cleanup_revalidate");
    let expected = sample_song("Expected");
    let target = test_dir.path.join("Expected__local-1.txt");
    let redundant = test_dir.path.join("local-1.json");
    write_score_file(&test_dir.path, "Expected__local-1.txt", &expected);
    write_score_file(&test_dir.path, "local-1.json", &expected);
    let files = scan_managed_score_files(&test_dir.path).unwrap();
    let mut file_index = managed_score_file_index_from_files(files.clone());
    write_score_file(&test_dir.path, "local-1.json", &sample_song("Changed"));

    let error = cleanup_verified_redundant_managed_files(
        &mut file_index,
        "local-1",
        &files,
        &target,
        &expected,
    )
    .unwrap_err();

    assert!(error.contains("fresh verification failed"));
    assert!(target.is_file());
    assert!(redundant.is_file());
    assert_eq!(
        read_one_song_from_file(&redundant).unwrap()["name"],
        "Changed"
    );
}

#[test]
fn managed_object_classification_distinguishes_regular_files_and_directories() {
    let test_dir = unique_test_dir("object_classification");
    let regular_path = test_dir.path.join("regular.txt");
    let directory_path = test_dir.path.join("directory.txt");
    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(&regular_path, "regular").unwrap();
    fs::create_dir(&directory_path).unwrap();

    assert!(matches!(
        classify_managed_score_object(&fs::symlink_metadata(regular_path).unwrap().file_type()),
        ManagedScoreObjectKind::RegularFile
    ));
    assert!(matches!(
        classify_managed_score_object(&fs::symlink_metadata(directory_path).unwrap().file_type()),
        ManagedScoreObjectKind::NonRegular
    ));
}

#[test]
fn recovery_scanner_recognizes_managed_names_and_prefers_canonical_file() {
    let test_dir = unique_test_dir("recovery_scanner_names");
    let song = sample_song("Canonical");
    write_score_file(&test_dir.path, "Canonical__local-1.txt", &song);
    write_score_file(&test_dir.path, "local-1.json", &song);
    fs::write(test_dir.path.join("notes.txt"), "ignore").unwrap();

    let listed = list_imported_score_files_at(&test_dir.path).unwrap();

    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, "local-1");
    assert_eq!(listed[0].file_name, "Canonical__local-1.txt");
    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );
}

#[test]
fn recovery_scanner_reports_recognized_corrupt_file_for_isolated_read_failure() {
    let test_dir = unique_test_dir("recovery_scanner_corrupt");
    fs::create_dir_all(&test_dir.path).unwrap();
    fs::write(test_dir.path.join("Broken__local-bad.txt"), "not json").unwrap();

    let listed = list_imported_score_files_at(&test_dir.path).unwrap();
    let error = read_imported_score_song_at(&test_dir.path, "local-bad").unwrap_err();

    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, "local-bad");
    assert!(error.contains("No valid imported score file found"));
    assert!(error.contains("Broken__local-bad.txt"));
}

#[cfg(unix)]
#[test]
fn managed_symlink_is_present_but_never_automatically_mutated() {
    use std::os::unix::fs::symlink;

    let test_dir = unique_test_dir("managed_symlink");
    let song = sample_song("Linked");
    let external_target = test_dir.path.join("external-score");
    let managed_link = test_dir.path.join("Linked__local-1.txt");
    let fallback = test_dir.path.join("local-1.json");
    fs::create_dir_all(&test_dir.path).unwrap();
    write_score_file(&test_dir.path, "external-score", &song);
    symlink(&external_target, &managed_link).unwrap();
    write_score_file(&test_dir.path, "local-1.json", &song);

    let files = managed_score_files_for_id(&test_dir.path, "local-1").unwrap();
    let linked_candidate = files.iter().find(|file| file.path == managed_link).unwrap();
    assert!(matches!(
        linked_candidate.object_kind,
        ManagedScoreObjectKind::NonRegular
    ));
    assert!(imported_score_file_exists_at(&test_dir.path, "local-1").unwrap());
    assert_eq!(
        list_imported_score_files_at(&test_dir.path).unwrap().len(),
        1
    );
    assert_eq!(
        read_imported_score_song_at(&test_dir.path, "local-1").unwrap(),
        song
    );

    let report =
        migrate_imported_score_storage_at(&test_dir.path, vec!["local-1".to_string()]).unwrap();
    assert_eq!(report.failed.len(), 1);
    assert!(fs::symlink_metadata(&managed_link)
        .unwrap()
        .file_type()
        .is_symlink());
    assert!(fallback.is_file());
    assert!(external_target.is_file());

    assert!(delete_imported_score_file_at(&test_dir.path, "local-1").unwrap());
    assert!(fs::symlink_metadata(&managed_link)
        .unwrap()
        .file_type()
        .is_symlink());
    assert!(!fallback.exists());
    assert_eq!(clear_imported_score_files_at(&test_dir.path).unwrap(), 0);
    assert!(fs::symlink_metadata(&managed_link)
        .unwrap()
        .file_type()
        .is_symlink());
}

#[cfg(unix)]
#[test]
fn durable_writer_refuses_exact_symlink_target_without_artifacts() {
    use std::os::unix::fs::symlink;

    let test_dir = unique_test_dir("writer_symlink_target");
    let target = test_dir.path.join("Linked__local-1.txt");
    let external_target = test_dir.path.join("external-score");
    fs::create_dir_all(&test_dir.path).unwrap();
    write_score_file(&test_dir.path, "external-score", &sample_song("External"));
    symlink(&external_target, &target).unwrap();

    let error =
        write_imported_score_song_file(&target, "local-1", &sample_song("Linked")).unwrap_err();

    assert!(error.contains("non-regular"));
    assert!(fs::symlink_metadata(&target)
        .unwrap()
        .file_type()
        .is_symlink());
    assert_eq!(
        read_one_song_from_file(&external_target).unwrap()["name"],
        "External"
    );
    assert!(!test_dir.path.join("Linked__local-1.txt.tmp").exists());
    assert!(!test_dir.path.join("Linked__local-1.txt.bak").exists());
}
