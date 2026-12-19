use serde::Deserialize;
use serde_json::Value;
use std::path::Path;

pub(super) const MAX_EXPLICIT_NOTE_DURATION_MS: f64 = 60000.0;

#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub(super) struct SemanticSong {
    pub(super) bits_per_page: f64,
    pub(super) bpm: f64,
    pub(super) is_composed: bool,
    pub(super) name: String,
    pub(super) pitch_level: f64,
    #[serde(rename = "formatVersion", default = "default_format_version")]
    pub(super) format_version: u8,
    pub(super) song_notes: Vec<SemanticNote>,
}

#[derive(Debug, Deserialize, PartialEq)]
pub(super) struct SemanticNote {
    pub(super) key: String,
    pub(super) time: f64,
    pub(super) duration: Option<f64>,
}

pub(super) fn verify_managed_song_semantics(
    file_path: &Path,
    actual_song: &Value,
    expected_song: &Value,
) -> Result<(), String> {
    let expected_semantics = semantic_song_from_value(expected_song).map_err(|error| {
        format!(
            "Expected imported score for verification is invalid: {}",
            error
        )
    })?;
    let actual_semantics = semantic_song_from_value(actual_song).map_err(|error| {
        format!(
            "Imported score file at {} cannot be compared semantically: {}",
            file_path.display(),
            error
        )
    })?;

    if actual_semantics != expected_semantics {
        return Err(format!(
            "Imported score file at {} does not match the expected song content",
            file_path.display()
        ));
    }

    Ok(())
}

pub(super) fn semantic_song_from_value(song: &Value) -> Result<SemanticSong, String> {
    serde_json::from_value(canonicalize_managed_song(song)?)
        .map_err(|error| format!("Failed to normalize song semantics: {}", error))
}

pub(super) fn default_format_version() -> u8 {
    1
}

pub(super) fn canonicalize_managed_song(song: &Value) -> Result<Value, String> {
    let mut canonical_song = song.clone();
    let song_object = canonical_song
        .as_object_mut()
        .ok_or_else(|| "Managed score song must be an object.".to_string())?;
    let explicit_format_version = match song_object.get("formatVersion") {
        None => None,
        Some(value) if value.as_u64() == Some(1) => Some(1_u64),
        Some(value) if value.as_u64() == Some(2) => Some(2_u64),
        Some(_) => return Err("Managed score formatVersion must be the number 1 or 2.".to_string()),
    };
    let has_duration = song_object
        .get("songNotes")
        .and_then(Value::as_array)
        .is_some_and(|notes| notes.iter().any(|note| note.get("duration").is_some()));

    if explicit_format_version == Some(1) {
        if let Some(notes) = song_object
            .get_mut("songNotes")
            .and_then(Value::as_array_mut)
        {
            for note in notes {
                if let Some(note_object) = note.as_object_mut() {
                    note_object.remove("duration");
                }
            }
        }
    } else if explicit_format_version == Some(2)
        || (explicit_format_version.is_none() && has_duration)
    {
        song_object.insert("formatVersion".to_string(), Value::from(2));
    }

    Ok(canonical_song)
}

pub(super) fn validate_managed_song(file_path: &Path, song: &Value) -> Result<(), String> {
    let song_object = song.as_object().ok_or_else(|| {
        format!(
            "Imported score file at {} must contain one song object",
            file_path.display()
        )
    })?;

    require_string_field(file_path, song, "name")?;
    require_number_field(file_path, song, "bpm")?;
    require_number_field(file_path, song, "bitsPerPage")?;
    require_number_field(file_path, song, "pitchLevel")?;
    require_boolean_field(file_path, song, "isComposed")?;

    if let Some(format_version) = song_object.get("formatVersion") {
        if !matches!(format_version.as_u64(), Some(1 | 2)) {
            return Err(format!(
                "Imported score file at {} formatVersion must be the number 1 or 2",
                file_path.display()
            ));
        }
    }

    let song_notes = song_object
        .get("songNotes")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            format!(
                "Imported score file at {} songNotes must be an array",
                file_path.display()
            )
        })?;

    for (note_index, note) in song_notes.iter().enumerate() {
        let note_object = note.as_object().ok_or_else(|| {
            format!(
                "Imported score file at {} songNotes[{}] must be an object",
                file_path.display(),
                note_index
            )
        })?;
        let has_numeric_time = note_object.get("time").is_some_and(|time| time.is_number());

        if !has_numeric_time {
            return Err(format!(
                "Imported score file at {} songNotes[{}].time must be a number",
                file_path.display(),
                note_index
            ));
        }

        let has_non_empty_key = note_object
            .get("key")
            .and_then(Value::as_str)
            .is_some_and(|key| !key.is_empty());

        if !has_non_empty_key {
            return Err(format!(
                "Imported score file at {} songNotes[{}].key must be a non-empty string",
                file_path.display(),
                note_index
            ));
        }

        if let Some(duration) = note_object.get("duration") {
            let is_valid_duration = duration.as_f64().is_some_and(|value| {
                value.is_finite() && value > 0.0 && value <= MAX_EXPLICIT_NOTE_DURATION_MS
            });

            if !is_valid_duration {
                return Err(format!(
                    "Imported score file at {} songNotes[{}].duration must be a positive number no greater than {}",
                    file_path.display(),
                    note_index,
                    MAX_EXPLICIT_NOTE_DURATION_MS
                ));
            }
        }
    }

    Ok(())
}

pub(super) fn require_string_field(
    file_path: &Path,
    value: &Value,
    field_name: &str,
) -> Result<(), String> {
    if value.get(field_name).and_then(Value::as_str).is_some() {
        return Ok(());
    }

    Err(format!(
        "Imported score file at {} field {} must be a string",
        file_path.display(),
        field_name
    ))
}

pub(super) fn require_number_field(
    file_path: &Path,
    value: &Value,
    field_name: &str,
) -> Result<(), String> {
    if value.get(field_name).is_some_and(Value::is_number) {
        return Ok(());
    }

    Err(format!(
        "Imported score file at {} field {} must be a number",
        file_path.display(),
        field_name
    ))
}

pub(super) fn require_boolean_field(
    file_path: &Path,
    value: &Value,
    field_name: &str,
) -> Result<(), String> {
    if value.get(field_name).is_some_and(Value::is_boolean) {
        return Ok(());
    }

    Err(format!(
        "Imported score file at {} field {} must be a boolean",
        file_path.display(),
        field_name
    ))
}
