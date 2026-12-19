use super::super::key_lifecycle::KeyLifecycle;
use super::super::playback_engine::PlaybackOutput;
use super::super::prepared_playback_plan::PreparedPlaybackPlan;
use super::sessions::{clear_current_session, PlaybackOutputMode};
use super::timeline::{
    automatic_handoff_response, build_timeline_from_groups, capture_option_update_remap,
    clamp_progress, debug_timing, effective_hold_ms, find_next_group_index,
    next_playback_deadline_ms, remap_position_after_options_update, should_finish_playback,
};
use super::types::{
    BackgroundPlaybackEvent, BackgroundPlaybackProgress, PlaybackCommand, PlaybackOptions,
    PlaybackTimeline, TimelineGroup, WorkerPlaybackState, PROGRESS_EVENT_INTERVAL_MS,
};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub(super) struct BackgroundPlaybackWorker {
    pub(super) app_handle: Option<AppHandle>,
    pub(super) command_rx: mpsc::Receiver<PlaybackCommand>,
    pub(super) key_lifecycle: KeyLifecycle,
    pub(super) key_hold_ms: f64,
    pub(super) logged_first_key_down: bool,
    pub(super) next_group_index: usize,
    pub(super) next_progress_event_ms: f64,
    pub(super) options: PlaybackOptions,
    pub(super) position_ms: f64,
    pub(super) prepared_plan: Arc<PreparedPlaybackPlan>,
    pub(super) session_id: u64,
    pub(super) start_rx: Receiver<()>,
    pub(super) started_at: Instant,
    pub(super) state: WorkerPlaybackState,
    pub(super) output_mode: PlaybackOutputMode,
    pub(super) output: PlaybackOutput,
    pub(super) timeline: PlaybackTimeline,
}

impl BackgroundPlaybackWorker {
    pub(super) fn run(mut self) {
        if self.start_rx.recv().is_err() {
            self.stop_without_event();
            return;
        }

        self.started_at = Instant::now();
        self.emit_state("playing");
        self.emit_progress();

        loop {
            if self.state == WorkerPlaybackState::Stopped {
                return;
            }

            if self.state == WorkerPlaybackState::Paused {
                match self.command_rx.recv() {
                    Ok(command) => {
                        if !self.handle_command(command) {
                            return;
                        }
                    }
                    Err(_) => {
                        self.stop_without_event();
                        return;
                    }
                }
                continue;
            }

            self.update_position_from_clock();

            if let Err(error) = self.process_due_events() {
                self.handle_error(error);
                return;
            }

            if self.state == WorkerPlaybackState::Stopped {
                return;
            }

            let wait_duration = self.next_wait_duration();

            match self.command_rx.recv_timeout(wait_duration) {
                Ok(command) => {
                    if !self.handle_command(command) {
                        return;
                    }
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => {
                    self.stop_without_event();
                    return;
                }
            }
        }
    }

    fn current_position_from_clock(&self) -> f64 {
        if self.state != WorkerPlaybackState::Playing {
            return self.position_ms;
        }

        self.position_ms + self.started_at.elapsed().as_secs_f64() * 1000.0
    }

    fn update_position_from_clock(&mut self) {
        if self.state == WorkerPlaybackState::Playing {
            self.position_ms = self.current_position_from_clock();
            self.started_at = Instant::now();
        }
    }

    pub(super) fn handle_command(&mut self, command: PlaybackCommand) -> bool {
        match command {
            PlaybackCommand::Pause => {
                if self.state == WorkerPlaybackState::Playing {
                    self.update_position_from_clock();
                    self.release_all_active_keys();
                    self.state = WorkerPlaybackState::Paused;
                    self.emit_state("paused");
                    self.emit_progress();
                }
                true
            }
            PlaybackCommand::PauseForManualHandoff { reply } => {
                if self.state == WorkerPlaybackState::Playing {
                    self.update_position_from_clock();
                    if let Err(error) = self.process_due_events() {
                        let _ = reply.send(Err(error.clone()));
                        self.handle_error(error);
                        return false;
                    }
                    if self.state == WorkerPlaybackState::Stopped {
                        let _ =
                            reply
                                .send(Err("Automatic playback finished before handoff completed."
                                    .to_string()));
                        return false;
                    }
                    self.release_all_active_keys();
                    self.state = WorkerPlaybackState::Paused;
                    self.emit_state("paused");
                    self.emit_progress();
                }
                let _ = reply.send(Ok(automatic_handoff_response(
                    self.session_id,
                    self.next_group_index,
                    self.timeline.groups.len(),
                )));
                true
            }
            PlaybackCommand::Resume => {
                if self.state == WorkerPlaybackState::Paused {
                    self.next_group_index = find_next_group_index(&self.timeline, self.position_ms);
                    self.started_at = Instant::now();
                    self.state = WorkerPlaybackState::Playing;
                    self.emit_state("playing");
                    self.emit_progress();
                }
                true
            }
            PlaybackCommand::Seek(time_ms) => {
                self.update_position_from_clock();
                self.release_all_active_keys();
                self.position_ms = clamp_progress(time_ms, self.timeline.total_ms);
                self.next_group_index = find_next_group_index(&self.timeline, self.position_ms);
                self.next_progress_event_ms = self.position_ms + PROGRESS_EVENT_INTERVAL_MS;

                if self.state == WorkerPlaybackState::Playing {
                    self.started_at = Instant::now();
                }

                self.emit_progress();

                if self.position_ms >= self.timeline.finish_ms {
                    self.finish();
                    return false;
                }

                true
            }
            PlaybackCommand::Stop => {
                self.stop_without_event();
                false
            }
            PlaybackCommand::UpdateOptions(options) => {
                self.update_position_from_clock();
                let remap = capture_option_update_remap(
                    &self.timeline,
                    self.position_ms,
                    self.next_group_index,
                );
                self.options = options;
                match build_timeline_from_groups(&self.prepared_plan.groups, &self.options) {
                    Ok(timeline) => {
                        let (next_position_ms, next_group_index) =
                            remap_position_after_options_update(&remap, &timeline);
                        self.timeline = timeline;
                        self.position_ms = next_position_ms;
                        self.next_group_index = next_group_index;
                        self.next_progress_event_ms = self.position_ms + PROGRESS_EVENT_INTERVAL_MS;

                        if self.state == WorkerPlaybackState::Playing {
                            self.started_at = Instant::now();
                        }

                        self.emit_progress();
                    }
                    Err(error) => {
                        self.handle_error(error);
                        return false;
                    }
                }
                true
            }
        }
    }

    fn process_due_events(&mut self) -> Result<(), String> {
        let due_position = self.position_ms;
        let now = Instant::now();

        self.release_due_key_ups(now)?;

        while self.next_group_index < self.timeline.groups.len()
            && self.timeline.groups[self.next_group_index].adjusted_start_ms <= due_position
        {
            let group = self.timeline.groups[self.next_group_index].clone();
            self.play_group(&group)?;
            self.next_group_index += 1;
            self.release_due_key_ups(Instant::now())?;
        }

        if due_position >= self.next_progress_event_ms {
            self.emit_progress();
            self.next_progress_event_ms = due_position + PROGRESS_EVENT_INTERVAL_MS;
        }

        if should_finish_playback(
            due_position,
            self.timeline.finish_ms,
            &self.key_lifecycle,
            Instant::now(),
        ) {
            self.finish();
        }

        Ok(())
    }

    fn play_group(&mut self, group: &TimelineGroup) -> Result<(), String> {
        let keys_with_holds = group
            .keys
            .iter()
            .map(|key| {
                (
                    key.key.clone(),
                    effective_hold_ms(key.hold_ms, self.options.playback_speed, self.key_hold_ms),
                )
            })
            .collect::<Vec<_>>();
        let should_log_first_key_down = !self.logged_first_key_down;
        let output_mode = self.output_mode;
        let started_at = self.started_at;
        self.key_lifecycle
            .trigger_group(&keys_with_holds, &self.output, || {
                if should_log_first_key_down {
                    debug_timing(
                        output_mode.first_key_down_timing_label(),
                        started_at,
                        &[("first key-down dispatch", started_at.elapsed())],
                    );
                }
            })?;
        if should_log_first_key_down {
            self.logged_first_key_down = true;
        }

        Ok(())
    }

    fn release_due_key_ups(&mut self, now: Instant) -> Result<(), String> {
        self.key_lifecycle.release_due_key_ups(now, &self.output)
    }

    fn release_all_active_keys(&mut self) {
        self.key_lifecycle.release_all_active_keys(&self.output);
    }

    fn finish(&mut self) {
        self.release_all_active_keys();
        self.position_ms = self.timeline.total_ms;
        self.state = WorkerPlaybackState::Stopped;
        self.emit_progress();
        self.emit_event("finished", None, None, None);
        clear_current_session(self.session_id);
    }

    fn stop_without_event(&mut self) {
        self.release_all_active_keys();
        self.state = WorkerPlaybackState::Stopped;
        clear_current_session(self.session_id);
    }

    fn handle_error(&mut self, error: String) {
        self.release_all_active_keys();
        self.state = WorkerPlaybackState::Stopped;
        self.emit_event("error", Some(error), None, None);
        clear_current_session(self.session_id);
    }

    fn next_wait_duration(&self) -> Duration {
        let current_position = self.position_ms;
        let next_deadline = self.next_deadline_ms().unwrap_or(current_position);
        let wait_ms = (next_deadline - current_position).max(0.0);

        Duration::from_secs_f64(wait_ms / 1000.0)
    }

    fn next_deadline_ms(&self) -> Option<f64> {
        next_playback_deadline_ms(
            self.position_ms,
            self.timeline.finish_ms,
            self.next_progress_event_ms,
            self.timeline
                .groups
                .get(self.next_group_index)
                .map(|group| group.adjusted_start_ms),
            &self.key_lifecycle,
            Instant::now(),
        )
    }

    fn emit_state(&self, state: &str) {
        self.emit_event("state", None, None, Some(state.to_string()));
    }

    fn emit_progress(&self) {
        let current_ms = clamp_progress(self.current_position_from_clock(), self.timeline.total_ms);
        let percent = if self.timeline.total_ms > 0.0 {
            current_ms / self.timeline.total_ms * 100.0
        } else {
            0.0
        };

        self.emit_event(
            "progress",
            None,
            Some(BackgroundPlaybackProgress {
                current_ms,
                percent,
                total_ms: self.timeline.total_ms,
            }),
            None,
        );
    }

    fn emit_event(
        &self,
        event_type: &str,
        error: Option<String>,
        progress: Option<BackgroundPlaybackProgress>,
        state: Option<String>,
    ) {
        if let Some(app_handle) = &self.app_handle {
            let _ = app_handle.emit(
                self.output_mode.event_name(),
                BackgroundPlaybackEvent {
                    session_id: self.session_id,
                    event_type: event_type.to_string(),
                    error,
                    progress,
                    state,
                },
            );
        }
    }
}
