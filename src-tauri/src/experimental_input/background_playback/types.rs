use super::super::prepared_playback_plan::{BackgroundPlaybackPlanEvent, PlannedKey};
use serde::{Deserialize, Serialize};
use std::sync::mpsc::Sender;
use std::sync::Arc;

pub(super) const BACKGROUND_PLAYBACK_EVENT: &str = "background-playback-event";
pub(super) const FOREGROUND_PLAYBACK_EVENT: &str = "foreground-playback-event";
pub(super) const NOTE_HIGHLIGHT_MS: f64 = 300.0;
pub(super) const PROGRESS_EVENT_INTERVAL_MS: f64 = 150.0;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackStartRequest {
    pub hwnd: String,
    pub compatibility_profile: String,
    pub key_hold_ms: u64,
    pub note_interval_delay_ms: f64,
    pub playback_speed: f64,
    pub initial_progress_ms: Option<f64>,
    pub plan: Vec<BackgroundPlaybackPlanEvent>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackPreparePlanRequest {
    pub plan: Vec<BackgroundPlaybackPlanEvent>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackPreparedStartRequest {
    pub prepared_plan_id: u64,
    pub hwnd: String,
    pub compatibility_profile: String,
    pub key_hold_ms: u64,
    pub note_interval_delay_ms: f64,
    pub playback_speed: f64,
    pub initial_progress_ms: Option<f64>,
    pub initial_group_index: Option<usize>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForegroundPlaybackPreparedStartRequest {
    pub prepared_plan_id: u64,
    pub key_hold_ms: u64,
    pub note_interval_delay_ms: f64,
    pub playback_speed: f64,
    pub initial_progress_ms: Option<f64>,
    pub initial_group_index: Option<usize>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackOptionsRequest {
    pub session_id: u64,
    pub note_interval_delay_ms: f64,
    pub playback_speed: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackStartResponse {
    pub session_id: u64,
    pub total_ms: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AutomaticPlaybackHandoffResponse {
    pub session_id: u64,
    pub next_group_index: usize,
    pub group_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackPreparePlanResponse {
    pub prepared_plan_id: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackProgress {
    pub current_ms: f64,
    pub percent: f64,
    pub total_ms: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundPlaybackEvent {
    pub session_id: u64,
    #[serde(rename = "type")]
    pub event_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<BackgroundPlaybackProgress>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub state: Option<String>,
}

#[derive(Debug, Clone)]
pub(super) struct PlaybackOptions {
    pub(super) note_interval_delay_ms: f64,
    pub(super) playback_speed: f64,
}

#[derive(Debug, Clone)]
pub(super) struct TimelineGroup {
    pub(super) adjusted_start_ms: f64,
    pub(super) keys: Arc<[PlannedKey]>,
}

#[derive(Debug, Clone)]
pub(super) struct PlaybackTimeline {
    pub(super) finish_ms: f64,
    pub(super) groups: Vec<TimelineGroup>,
    pub(super) total_ms: f64,
}

#[derive(Debug, Clone)]
pub(super) struct OptionUpdateRemap {
    pub(super) next_group_index: usize,
    pub(super) segment_ratio: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum WorkerPlaybackState {
    Paused,
    Playing,
    Stopped,
}

pub(super) enum PlaybackCommand {
    Pause,
    PauseForManualHandoff {
        reply: Sender<Result<AutomaticPlaybackHandoffResponse, String>>,
    },
    Resume,
    Seek(f64),
    Stop,
    UpdateOptions(PlaybackOptions),
}
