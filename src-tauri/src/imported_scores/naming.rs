use serde_json::Value;
use std::path::{Path, PathBuf};

pub(super) const CANONICAL_IMPORTED_SCORE_FILE_EXTENSION: &str = "txt";
pub(super) const CANONICAL_FILE_NAME_SEPARATOR: &str = "__";
pub(super) const FALLBACK_SCORE_TITLE_SEGMENT: &str = "untitled-score";
pub(super) const MAX_SCORE_ID_LENGTH: usize = 128;
pub(super) const MAX_SCORE_TITLE_SEGMENT_CHARS: usize = 64;

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ManagedScoreFileNaming {
    Canonical,
    Legacy,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ManagedScoreFileExtension {
    Txt,
    Json,
}

pub(super) struct ParsedManagedScoreFileName {
    pub(super) id: String,
    pub(super) naming: ManagedScoreFileNaming,
    pub(super) extension: ManagedScoreFileExtension,
}

pub(super) fn canonical_imported_score_file_path(
    directory: &Path,
    song_id: &str,
    song: &Value,
) -> Result<PathBuf, String> {
    validate_imported_score_id(song_id)?;

    Ok(directory.join(canonical_imported_score_file_name(song_id, song)?))
}

pub(super) fn canonical_imported_score_file_name(
    song_id: &str,
    song: &Value,
) -> Result<String, String> {
    validate_imported_score_id(song_id)?;

    Ok(format!(
        "{}{}{}.{}",
        sanitize_score_title_segment(song_name_from_value(song)),
        CANONICAL_FILE_NAME_SEPARATOR,
        song_id,
        CANONICAL_IMPORTED_SCORE_FILE_EXTENSION
    ))
}

pub(super) fn song_name_from_value(song: &Value) -> &str {
    song.get("name")
        .and_then(Value::as_str)
        .unwrap_or(FALLBACK_SCORE_TITLE_SEGMENT)
}

pub(super) fn parse_managed_score_file_name(file_name: &str) -> Option<ParsedManagedScoreFileName> {
    let (stem, extension) = if let Some(stem) = file_name.strip_suffix(".txt") {
        (stem, ManagedScoreFileExtension::Txt)
    } else if let Some(stem) = file_name.strip_suffix(".json") {
        (stem, ManagedScoreFileExtension::Json)
    } else {
        return None;
    };

    if let Some((title_segment, score_id)) = stem.rsplit_once(CANONICAL_FILE_NAME_SEPARATOR) {
        if !is_valid_sanitized_title_segment(title_segment) {
            return None;
        }

        validate_imported_score_id(score_id).ok()?;

        return Some(ParsedManagedScoreFileName {
            id: score_id.to_string(),
            naming: ManagedScoreFileNaming::Canonical,
            extension,
        });
    }

    validate_imported_score_id(stem).ok()?;

    Some(ParsedManagedScoreFileName {
        id: stem.to_string(),
        naming: ManagedScoreFileNaming::Legacy,
        extension,
    })
}

pub(super) fn sanitize_score_title_segment(title: &str) -> String {
    let replaced_invalid: String = title
        .chars()
        .filter_map(|character| {
            if character.is_ascii_control() {
                None
            } else if is_windows_invalid_file_name_character(character) {
                Some(' ')
            } else {
                Some(character)
            }
        })
        .collect();
    let collapsed_whitespace = replaced_invalid
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let trimmed = trim_score_title_segment(&collapsed_whitespace);
    let truncated = trimmed
        .chars()
        .take(MAX_SCORE_TITLE_SEGMENT_CHARS)
        .collect::<String>();
    let final_title = trim_score_title_segment(&truncated);

    if final_title.is_empty() {
        FALLBACK_SCORE_TITLE_SEGMENT.to_string()
    } else {
        final_title
    }
}

pub(super) fn sanitize_exported_score_title(title: &str) -> String {
    let sanitized = sanitize_score_title_segment(title)
        .trim_matches([' ', '.'])
        .to_string();
    let sanitized = if sanitized.is_empty() {
        FALLBACK_SCORE_TITLE_SEGMENT.to_string()
    } else {
        sanitized
    };
    let device_stem = sanitized
        .split('.')
        .next()
        .unwrap_or(&sanitized)
        .trim()
        .to_ascii_uppercase();
    let is_reserved = matches!(device_stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || device_stem.strip_prefix("COM").is_some_and(|suffix| {
            matches!(suffix, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9")
        })
        || device_stem.strip_prefix("LPT").is_some_and(|suffix| {
            matches!(suffix, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9")
        });

    if is_reserved {
        format!("_{}", sanitized)
    } else {
        sanitized
    }
}

pub(super) fn trim_score_title_segment(value: &str) -> String {
    value.trim().trim_end_matches([' ', '.']).to_string()
}

pub(super) fn is_valid_sanitized_title_segment(title_segment: &str) -> bool {
    !title_segment.is_empty() && sanitize_score_title_segment(title_segment) == title_segment
}

pub(super) fn is_windows_invalid_file_name_character(character: char) -> bool {
    matches!(
        character,
        '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'
    )
}

pub(super) fn validate_imported_score_id(song_id: &str) -> Result<(), String> {
    if song_id.is_empty() {
        return Err("Imported score ID must not be empty.".to_string());
    }

    if song_id.len() > MAX_SCORE_ID_LENGTH {
        return Err(format!(
            "Imported score ID is too long: {} bytes, maximum {}.",
            song_id.len(),
            MAX_SCORE_ID_LENGTH
        ));
    }

    if !song_id
        .bytes()
        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    {
        return Err(format!(
            "Imported score ID contains unsupported characters: {}",
            song_id
        ));
    }

    if !(song_id.starts_with("local-") || song_id.starts_with("legacy-")) {
        return Err(format!(
            "Imported score ID must start with local- or legacy-: {}",
            song_id
        ));
    }

    Ok(())
}
