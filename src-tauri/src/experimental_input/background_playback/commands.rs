use super::super::key_lifecycle::KeyLifecycle;
use super::super::playback_engine::PlaybackOutput;
use super::super::prepared_playback_plan::{
    build_prepared_plan, get_prepared_plan, insert_prepared_plan, PreparedPlaybackPlan,
};
use super::sessions::{
    command_sender_for_current_session, next_real_session_id, real_playback_lifecycle,
    real_playback_manager, send_command_to_session, stop_current_session,
    take_automatic_session_if_current_from, AutomaticPlaybackSession, PlaybackOutputMode,
    RealPlaybackSession,
};
use super::timeline::{
    build_timeline_from_groups, debug_timing, normalize_playback_speed,
    resolve_initial_playback_cursor, validate_start_request,
};
use super::types::{
    AutomaticPlaybackHandoffResponse, BackgroundPlaybackOptionsRequest,
    BackgroundPlaybackPreparePlanRequest, BackgroundPlaybackPreparePlanResponse,
    BackgroundPlaybackPreparedStartRequest, BackgroundPlaybackStartRequest,
    BackgroundPlaybackStartResponse, ForegroundPlaybackPreparedStartRequest, PlaybackCommand,
    PlaybackOptions, WorkerPlaybackState, PROGRESS_EVENT_INTERVAL_MS,
};
use super::worker::BackgroundPlaybackWorker;
use std::sync::mpsc;
use std::sync::Arc;
use std::thread;
use std::time::Instant;
use tauri::AppHandle;

pub fn prepare_background_playback_plan(
    request: BackgroundPlaybackPreparePlanRequest,
) -> Result<BackgroundPlaybackPreparePlanResponse, String> {
    let started_at = Instant::now();
    let prepared_plan_id = insert_prepared_plan(build_prepared_plan(&request.plan)?);

    debug_timing(
        "prepare_background_playback_plan",
        started_at,
        &[("source timeline cached", started_at.elapsed())],
    );

    Ok(BackgroundPlaybackPreparePlanResponse { prepared_plan_id })
}

pub fn start_background_playback(
    app_handle: AppHandle,
    request: BackgroundPlaybackStartRequest,
) -> Result<BackgroundPlaybackStartResponse, String> {
    let command_started_at = Instant::now();
    let prepared_plan = Arc::new(build_prepared_plan(&request.plan)?);
    let prepared_plan_ready_at = Instant::now();

    start_background_playback_from_groups(
        app_handle,
        BackgroundPlaybackPreparedStartRequest {
            compatibility_profile: request.compatibility_profile,
            hwnd: request.hwnd,
            initial_progress_ms: request.initial_progress_ms,
            initial_group_index: None,
            key_hold_ms: request.key_hold_ms,
            note_interval_delay_ms: request.note_interval_delay_ms,
            playback_speed: request.playback_speed,
            prepared_plan_id: 0,
        },
        prepared_plan,
        command_started_at,
        prepared_plan_ready_at,
    )
}

pub fn start_prepared_background_playback(
    app_handle: AppHandle,
    request: BackgroundPlaybackPreparedStartRequest,
) -> Result<BackgroundPlaybackStartResponse, String> {
    let command_started_at = Instant::now();
    let prepared_plan = get_prepared_plan(request.prepared_plan_id)?;
    let prepared_plan_ready_at = Instant::now();

    start_background_playback_from_groups(
        app_handle,
        request,
        prepared_plan,
        command_started_at,
        prepared_plan_ready_at,
    )
}

fn start_background_playback_from_groups(
    app_handle: AppHandle,
    request: BackgroundPlaybackPreparedStartRequest,
    prepared_plan: Arc<PreparedPlaybackPlan>,
    command_started_at: Instant,
    prepared_plan_ready_at: Instant,
) -> Result<BackgroundPlaybackStartResponse, String> {
    let hwnd = request.hwnd.clone();
    let compatibility_profile = request.compatibility_profile.clone();

    start_playback_from_prepared(
        app_handle,
        PlaybackStartOptions {
            initial_progress_ms: request.initial_progress_ms,
            initial_group_index: request.initial_group_index,
            key_hold_ms: request.key_hold_ms,
            note_interval_delay_ms: request.note_interval_delay_ms,
            playback_speed: request.playback_speed,
        },
        prepared_plan,
        command_started_at,
        prepared_plan_ready_at,
        PlaybackOutputMode::Background,
        move |keys| PlaybackOutput::prepare_target_window(&hwnd, keys, &compatibility_profile),
    )
}

pub fn start_prepared_foreground_playback(
    app_handle: AppHandle,
    request: ForegroundPlaybackPreparedStartRequest,
) -> Result<BackgroundPlaybackStartResponse, String> {
    let command_started_at = Instant::now();
    let prepared_plan = get_prepared_plan(request.prepared_plan_id)?;
    let prepared_plan_ready_at = Instant::now();

    start_playback_from_prepared(
        app_handle,
        PlaybackStartOptions {
            initial_progress_ms: request.initial_progress_ms,
            initial_group_index: request.initial_group_index,
            key_hold_ms: request.key_hold_ms,
            note_interval_delay_ms: request.note_interval_delay_ms,
            playback_speed: request.playback_speed,
        },
        prepared_plan,
        command_started_at,
        prepared_plan_ready_at,
        PlaybackOutputMode::Foreground,
        PlaybackOutput::prepare_foreground,
    )
}

#[derive(Debug, Clone)]
struct PlaybackStartOptions {
    initial_progress_ms: Option<f64>,
    initial_group_index: Option<usize>,
    key_hold_ms: u64,
    note_interval_delay_ms: f64,
    playback_speed: f64,
}

fn start_playback_from_prepared<F>(
    app_handle: AppHandle,
    request: PlaybackStartOptions,
    prepared_plan: Arc<PreparedPlaybackPlan>,
    command_started_at: Instant,
    prepared_plan_ready_at: Instant,
    output_mode: PlaybackOutputMode,
    prepare_output: F,
) -> Result<BackgroundPlaybackStartResponse, String>
where
    F: FnOnce(&[String]) -> Result<PlaybackOutput, String>,
{
    let options = PlaybackOptions {
        note_interval_delay_ms: request.note_interval_delay_ms,
        playback_speed: normalize_playback_speed(request.playback_speed)?,
    };
    validate_start_request(request.key_hold_ms, &prepared_plan.groups)?;
    let output = prepare_output(&prepared_plan.unique_keys)?;
    let output_preparation_completed_at = Instant::now();
    let timeline = build_timeline_from_groups(&prepared_plan.groups, &options)?;
    let timeline_completed_at = Instant::now();

    let (initial_progress_ms, initial_group_index) = resolve_initial_playback_cursor(
        &timeline,
        request.initial_progress_ms,
        request.initial_group_index,
    )?;
    let _lifecycle_guard = real_playback_lifecycle()
        .lock()
        .expect("real playback lifecycle poisoned");

    stop_current_session();
    let previous_session_stopped_at = Instant::now();

    let session_id = next_real_session_id();
    let (command_tx, command_rx) = mpsc::channel();
    let (start_tx, start_rx) = mpsc::channel();
    let total_ms = timeline.total_ms;
    let worker_timeline = timeline;
    let worker = BackgroundPlaybackWorker {
        app_handle: Some(app_handle),
        command_rx,
        key_lifecycle: KeyLifecycle::new(),
        key_hold_ms: request.key_hold_ms as f64,
        logged_first_key_down: false,
        next_group_index: initial_group_index,
        next_progress_event_ms: initial_progress_ms + PROGRESS_EVENT_INTERVAL_MS,
        options,
        position_ms: initial_progress_ms,
        prepared_plan,
        session_id,
        start_rx,
        started_at: Instant::now(),
        state: WorkerPlaybackState::Playing,
        output_mode,
        output,
        timeline: worker_timeline,
    };
    let worker_handle = thread::spawn(move || worker.run());
    let worker_created_at = Instant::now();

    {
        let mut manager = output_mode
            .shared_manager()
            .lock()
            .expect("real playback manager poisoned");
        manager.current = Some(RealPlaybackSession::Automatic(AutomaticPlaybackSession {
            session_id,
            command_tx,
            worker: Some(worker_handle),
        }));
    }
    let session_registered_at = Instant::now();

    let _ = start_tx.send(());
    let start_gate_released_at = Instant::now();

    debug_timing(
        output_mode.timing_label(),
        command_started_at,
        &[
            (
                "prepared-plan lookup",
                prepared_plan_ready_at.duration_since(command_started_at),
            ),
            (
                "output preparation",
                output_preparation_completed_at.duration_since(prepared_plan_ready_at),
            ),
            (
                "timeline calculation",
                timeline_completed_at.duration_since(output_preparation_completed_at),
            ),
            (
                "previous session stop/join",
                previous_session_stopped_at.duration_since(timeline_completed_at),
            ),
            (
                "worker creation",
                worker_created_at.duration_since(previous_session_stopped_at),
            ),
            (
                "session registration",
                session_registered_at.duration_since(worker_created_at),
            ),
            (
                "start gate released",
                start_gate_released_at.duration_since(session_registered_at),
            ),
        ],
    );

    Ok(BackgroundPlaybackStartResponse {
        session_id,
        total_ms,
    })
}

pub fn pause_background_playback(session_id: u64) -> Result<(), String> {
    send_command_to_session(session_id, PlaybackCommand::Pause)
}

pub fn pause_automatic_playback_for_manual_handoff(
    session_id: u64,
) -> Result<AutomaticPlaybackHandoffResponse, String> {
    let command_tx = {
        let manager = real_playback_manager()
            .lock()
            .expect("real playback manager poisoned");
        command_sender_for_current_session(&manager, session_id)
            .ok_or_else(|| "Automatic playback session is no longer available.".to_string())?
    };
    let (reply_tx, reply_rx) = mpsc::channel();
    command_tx
        .send(PlaybackCommand::PauseForManualHandoff { reply: reply_tx })
        .map_err(|_| "Automatic playback worker is no longer available.".to_string())?;
    reply_rx
        .recv()
        .map_err(|_| "Automatic playback worker did not return a handoff cursor.".to_string())?
}

pub fn resume_background_playback(session_id: u64) -> Result<(), String> {
    send_command_to_session(session_id, PlaybackCommand::Resume)
}

pub fn seek_background_playback(session_id: u64, time_ms: f64) -> Result<(), String> {
    send_command_to_session(session_id, PlaybackCommand::Seek(time_ms))
}

pub fn update_background_playback_options(
    request: BackgroundPlaybackOptionsRequest,
) -> Result<(), String> {
    let options = PlaybackOptions {
        note_interval_delay_ms: request.note_interval_delay_ms,
        playback_speed: normalize_playback_speed(request.playback_speed)?,
    };

    send_command_to_session(request.session_id, PlaybackCommand::UpdateOptions(options))
}

pub fn stop_background_playback(session_id: u64) -> Result<(), String> {
    let session = take_automatic_session_if_current_from(real_playback_manager(), session_id);

    if let Some(session) = session {
        session.stop_and_join();
    }

    Ok(())
}

pub fn stop_current_background_playback_for_shutdown() {
    let _lifecycle_guard = real_playback_lifecycle()
        .lock()
        .expect("real playback lifecycle poisoned");

    stop_current_session();
}

pub fn pause_foreground_playback(session_id: u64) -> Result<(), String> {
    pause_background_playback(session_id)
}

pub fn resume_foreground_playback(session_id: u64) -> Result<(), String> {
    resume_background_playback(session_id)
}

pub fn seek_foreground_playback(session_id: u64, time_ms: f64) -> Result<(), String> {
    seek_background_playback(session_id, time_ms)
}

pub fn stop_foreground_playback(session_id: u64) -> Result<(), String> {
    stop_background_playback(session_id)
}

pub fn update_foreground_playback_options(
    request: BackgroundPlaybackOptionsRequest,
) -> Result<(), String> {
    update_background_playback_options(request)
}
