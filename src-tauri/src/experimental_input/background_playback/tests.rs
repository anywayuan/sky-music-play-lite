use super::super::key_lifecycle::KeyLifecycle;
use super::super::manual_playback::ManualPlaybackCommand;
use super::super::playback_engine::{PlaybackOutput, TestPlaybackOutputState};
use super::super::prepared_playback_plan::{
    build_prepared_plan, build_source_groups, BackgroundPlaybackPlanEvent, PlannedKey,
};
use super::sessions::*;
use super::timeline::*;
use super::types::*;
use super::worker::BackgroundPlaybackWorker;
use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

fn options(note_interval_delay_ms: f64, playback_speed: f64) -> PlaybackOptions {
    PlaybackOptions {
        note_interval_delay_ms,
        playback_speed,
    }
}

fn planned_key(key: &str) -> PlannedKey {
    PlannedKey {
        key: key.to_string(),
        hold_ms: None,
    }
}

fn held_key(key: &str, hold_ms: f64) -> PlannedKey {
    PlannedKey {
        key: key.to_string(),
        hold_ms: Some(hold_ms),
    }
}

fn group_key_names(group: &TimelineGroup) -> Vec<String> {
    group.keys.iter().map(|key| key.key.clone()).collect()
}

fn plan() -> Vec<BackgroundPlaybackPlanEvent> {
    vec![
        BackgroundPlaybackPlanEvent {
            time_ms: 1000.0,
            keys: vec![planned_key("Key3")],
        },
        BackgroundPlaybackPlanEvent {
            time_ms: 0.0,
            keys: vec![planned_key("Key0")],
        },
        BackgroundPlaybackPlanEvent {
            time_ms: 500.0,
            keys: vec![planned_key("Key1")],
        },
        BackgroundPlaybackPlanEvent {
            time_ms: 500.0,
            keys: vec![planned_key("Key2")],
        },
    ]
}

fn test_session(session_id: u64) -> RealPlaybackSession {
    let (command_tx, _command_rx) = mpsc::channel();

    RealPlaybackSession::Automatic(AutomaticPlaybackSession {
        command_tx,
        session_id,
        worker: None,
    })
}

fn test_session_with_receiver(session_id: u64) -> (RealPlaybackSession, Receiver<PlaybackCommand>) {
    let (command_tx, command_rx) = mpsc::channel();

    (
        RealPlaybackSession::Automatic(AutomaticPlaybackSession {
            command_tx,
            session_id,
            worker: None,
        }),
        command_rx,
    )
}

fn test_manual_session_with_receiver(
    session_id: u64,
) -> (RealPlaybackSession, Receiver<ManualPlaybackCommand>) {
    let (command_tx, command_rx) = mpsc::channel();

    (
        RealPlaybackSession::Manual(ManualPlaybackSession {
            command_tx,
            session_id,
            worker: None,
        }),
        command_rx,
    )
}

#[test]
fn timeline_groups_and_orders_events() {
    let timeline = build_timeline(&plan(), &options(0.0, 1.0)).unwrap();

    assert_eq!(timeline.groups.len(), 3);
    assert_eq!(group_key_names(&timeline.groups[0]), ["Key0"]);
    assert_eq!(group_key_names(&timeline.groups[1]), ["Key1", "Key2"]);
    assert_eq!(group_key_names(&timeline.groups[2]), ["Key3"]);
}

#[test]
fn timeline_matches_typescript_duration_semantics() {
    let timeline = build_timeline(&plan(), &options(50.0, 2.0)).unwrap();

    assert_eq!(timeline.groups[0].adjusted_start_ms, 0.0);
    assert_eq!(timeline.groups[1].adjusted_start_ms, 300.0);
    assert_eq!(timeline.groups[2].adjusted_start_ms, 600.0);
    assert_eq!(timeline.total_ms, 600.0);
    assert_eq!(timeline.finish_ms, 750.0);
}

#[test]
fn negative_interval_delay_does_not_create_negative_gaps() {
    let timeline = build_timeline(&plan(), &options(-1000.0, 1.0)).unwrap();

    assert_eq!(timeline.groups[1].adjusted_start_ms, 0.0);
    assert_eq!(timeline.groups[2].adjusted_start_ms, 0.0);
}

#[test]
fn seek_skips_groups_at_or_before_positive_position() {
    let timeline = build_timeline(&plan(), &options(0.0, 1.0)).unwrap();

    assert_eq!(find_next_group_index(&timeline, 0.0), 0);
    assert_eq!(find_next_group_index(&timeline, 500.0), 2);
    assert_eq!(find_next_group_index(&timeline, 750.0), 2);
    assert_eq!(find_next_group_index(&timeline, 1000.0), 3);
}

#[test]
fn group_cursor_preserves_the_adjusted_gap_without_replaying_previous_groups() {
    let timeline = build_timeline(&plan(), &options(50.0, 2.0)).unwrap();

    assert_eq!(
        resolve_initial_playback_cursor(&timeline, None, Some(0)).unwrap(),
        (0.0, 0)
    );
    assert_eq!(
        resolve_initial_playback_cursor(&timeline, None, Some(1)).unwrap(),
        (0.0, 1)
    );
    assert_eq!(
        resolve_initial_playback_cursor(&timeline, None, Some(2)).unwrap(),
        (300.0, 2)
    );
    assert_eq!(timeline.groups[2].adjusted_start_ms, 600.0);
}

#[test]
fn group_cursor_rejects_ambiguous_and_out_of_range_starts() {
    let timeline = build_timeline(&plan(), &options(0.0, 1.0)).unwrap();

    assert!(resolve_initial_playback_cursor(&timeline, Some(500.0), Some(1)).is_err());
    assert!(resolve_initial_playback_cursor(&timeline, None, Some(3)).is_err());
    assert_eq!(
        resolve_initial_playback_cursor(&timeline, Some(500.0), None).unwrap(),
        (500.0, 2)
    );
}

#[test]
fn automatic_handoff_cursor_is_group_based_and_bounded() {
    assert_eq!(
        automatic_handoff_response(9, 2, 3),
        AutomaticPlaybackHandoffResponse {
            session_id: 9,
            next_group_index: 2,
            group_count: 3,
        }
    );
    assert_eq!(automatic_handoff_response(9, 8, 3).next_group_index, 3);
}

#[test]
fn playing_and_paused_handoffs_keep_the_same_next_group_and_release_keys() {
    let prepared_plan = Arc::new(build_prepared_plan(&plan()).unwrap());
    let playback_options = options(0.0, 1.0);
    let timeline = build_timeline_from_groups(&prepared_plan.groups, &playback_options).unwrap();
    let output_state = Arc::new(Mutex::new(TestPlaybackOutputState::default()));
    let output = PlaybackOutput::Test(output_state.clone());
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle
        .trigger_group(&[("Key0".to_string(), 1_000.0)], &output, || {})
        .unwrap();
    let (_command_tx, command_rx) = mpsc::channel();
    let (_start_tx, start_rx) = mpsc::channel();
    let mut worker = BackgroundPlaybackWorker {
        app_handle: None,
        command_rx,
        key_lifecycle,
        key_hold_ms: 30.0,
        logged_first_key_down: true,
        next_group_index: 1,
        next_progress_event_ms: 400.0,
        options: playback_options,
        position_ms: 250.0,
        prepared_plan,
        session_id: 9,
        start_rx,
        started_at: Instant::now(),
        state: WorkerPlaybackState::Playing,
        output_mode: PlaybackOutputMode::Background,
        output,
        timeline,
    };

    let (playing_reply_tx, playing_reply_rx) = mpsc::channel();
    assert!(
        worker.handle_command(PlaybackCommand::PauseForManualHandoff {
            reply: playing_reply_tx,
        })
    );
    let playing_cursor = playing_reply_rx.recv().unwrap().unwrap();
    assert_eq!(playing_cursor.next_group_index, 1);
    assert_eq!(worker.state, WorkerPlaybackState::Paused);
    assert!(!worker.key_lifecycle.has_active_keys());
    assert_eq!(output_state.lock().unwrap().key_up_groups.len(), 1);

    let (paused_reply_tx, paused_reply_rx) = mpsc::channel();
    assert!(
        worker.handle_command(PlaybackCommand::PauseForManualHandoff {
            reply: paused_reply_tx,
        })
    );
    let paused_cursor = paused_reply_rx.recv().unwrap().unwrap();
    assert_eq!(paused_cursor, playing_cursor);
    assert_eq!(worker.next_group_index, 1);
}

#[test]
fn option_update_can_preserve_logical_position() {
    let source_groups = build_source_groups(&plan()).unwrap();
    let first = build_timeline_from_groups(&source_groups, &options(0.0, 1.0)).unwrap();
    let remap = capture_option_update_remap(&first, 250.0, 1);
    let second = build_timeline_from_groups(&source_groups, &options(50.0, 2.0)).unwrap();
    let (position_ms, next_group_index) = remap_position_after_options_update(&remap, &second);

    assert_eq!(second.total_ms, 600.0);
    assert_eq!(next_group_index, 1);
    assert_eq!(position_ms, 150.0);
}

#[test]
fn speeding_up_mid_gap_does_not_skip_next_group() {
    let source_groups = build_source_groups(&plan()).unwrap();
    let first = build_timeline_from_groups(&source_groups, &options(0.0, 1.0)).unwrap();
    let remap = capture_option_update_remap(&first, 250.0, 1);
    let second = build_timeline_from_groups(&source_groups, &options(0.0, 2.0)).unwrap();
    let (position_ms, next_group_index) = remap_position_after_options_update(&remap, &second);

    assert_eq!(next_group_index, 1);
    assert!(position_ms < second.groups[1].adjusted_start_ms);
    assert_eq!(position_ms, 125.0);
}

#[test]
fn slowing_down_mid_gap_does_not_replay_completed_group() {
    let source_groups = build_source_groups(&plan()).unwrap();
    let first = build_timeline_from_groups(&source_groups, &options(0.0, 1.0)).unwrap();
    let remap = capture_option_update_remap(&first, 750.0, 2);
    let second = build_timeline_from_groups(&source_groups, &options(0.0, 0.5)).unwrap();
    let (position_ms, next_group_index) = remap_position_after_options_update(&remap, &second);

    assert_eq!(next_group_index, 2);
    assert!(position_ms > second.groups[1].adjusted_start_ms);
    assert!(position_ms < second.groups[2].adjusted_start_ms);
    assert_eq!(position_ms, 1500.0);
}

#[test]
fn interval_change_mid_gap_preserves_pending_group() {
    let source_groups = build_source_groups(&plan()).unwrap();
    let first = build_timeline_from_groups(&source_groups, &options(0.0, 1.0)).unwrap();
    let remap = capture_option_update_remap(&first, 750.0, 2);
    let second = build_timeline_from_groups(&source_groups, &options(100.0, 1.0)).unwrap();
    let (position_ms, next_group_index) = remap_position_after_options_update(&remap, &second);

    assert_eq!(next_group_index, 2);
    assert_eq!(position_ms, 900.0);
}

#[test]
fn option_update_preserves_tail_segment_ratio() {
    let source_groups = build_source_groups(&plan()).unwrap();
    let first = build_timeline_from_groups(&source_groups, &options(0.0, 1.0)).unwrap();
    let remap = capture_option_update_remap(&first, 1150.0, first.groups.len());
    let second = build_timeline_from_groups(&source_groups, &options(0.0, 2.0)).unwrap();
    let (position_ms, next_group_index) = remap_position_after_options_update(&remap, &second);

    assert_eq!(next_group_index, second.groups.len());
    assert_eq!(position_ms, 575.0);
    assert!(position_ms > second.total_ms);
    assert!(position_ms < second.finish_ms);
}

#[test]
fn negative_interval_keeps_early_long_hold_end() {
    let timeline = build_timeline(
        &[
            BackgroundPlaybackPlanEvent {
                time_ms: 0.0,
                keys: vec![held_key("y", 1000.0)],
            },
            BackgroundPlaybackPlanEvent {
                time_ms: 500.0,
                keys: vec![planned_key("u")],
            },
        ],
        &options(-200.0, 1.0),
    )
    .unwrap();

    assert_eq!(timeline.groups[1].adjusted_start_ms, 300.0);
    assert_eq!(timeline.total_ms, 1000.0);
    assert_eq!(timeline.finish_ms, 1000.0);
}

#[test]
fn positive_interval_and_speed_use_adjusted_group_hold_ends() {
    for (speed, expected_total) in [(0.5, 2000.0), (1.0, 1000.0), (2.0, 500.0)] {
        let timeline = build_timeline(
            &[
                BackgroundPlaybackPlanEvent {
                    time_ms: 0.0,
                    keys: vec![held_key("y", 1000.0)],
                },
                BackgroundPlaybackPlanEvent {
                    time_ms: 500.0,
                    keys: vec![planned_key("u")],
                },
            ],
            &options(200.0, speed),
        )
        .unwrap();

        assert_eq!(timeline.total_ms, expected_total);
        assert!(timeline.finish_ms >= timeline.total_ms);
    }
}

#[test]
fn timeline_total_includes_scaled_sustain_tail() {
    let timeline = build_timeline(
        &[
            BackgroundPlaybackPlanEvent {
                time_ms: 0.0,
                keys: vec![held_key("y", 5000.0)],
            },
            BackgroundPlaybackPlanEvent {
                time_ms: 1000.0,
                keys: vec![planned_key("u")],
            },
        ],
        &options(0.0, 2.0),
    )
    .unwrap();

    assert_eq!(timeline.total_ms, 2500.0);
    assert_eq!(timeline.finish_ms, 2500.0);
}

#[test]
fn timeline_without_holds_keeps_note_highlight_finish() {
    let timeline = build_timeline(
        &[BackgroundPlaybackPlanEvent {
            time_ms: 0.0,
            keys: vec![planned_key("y")],
        }],
        &options(0.0, 1.0),
    )
    .unwrap();

    assert_eq!(timeline.total_ms, 0.0);
    assert_eq!(timeline.finish_ms, NOTE_HIGHLIGHT_MS);
}

#[test]
fn effective_hold_scales_with_playback_speed() {
    assert_eq!(effective_hold_ms(Some(1000.0), 2.0, 40.0), 500.0);
    assert_eq!(effective_hold_ms(Some(1000.0), 0.5, 40.0), 2000.0);
    assert_eq!(effective_hold_ms(None, 2.0, 40.0), 40.0);
}

#[test]
fn live_future_key_up_prevents_finish_after_timeline_end() {
    let now = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle.seed_scheduled_key_up_for_test("A", 2, 2, now + Duration::from_millis(1000));

    assert!(key_lifecycle.has_live_future_key_ups(now));
    assert!(!should_finish_playback(500.0, 500.0, &key_lifecycle, now));
}

#[test]
fn stale_generation_key_up_does_not_delay_finish() {
    let now = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle.seed_scheduled_key_up_for_test("A", 2, 1, now + Duration::from_millis(1000));

    assert!(!key_lifecycle.has_live_future_key_ups(now));
    assert!(should_finish_playback(500.0, 500.0, &key_lifecycle, now));
}

#[test]
fn playback_finishes_immediately_after_final_live_key_up() {
    let deadline = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle.seed_scheduled_key_up_for_test("A", 2, 2, deadline);

    assert!(should_finish_playback(
        500.0,
        500.0,
        &key_lifecycle,
        deadline
    ));
}

#[test]
fn expired_finish_waits_at_live_key_up_without_busy_loop() {
    let now = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle.seed_scheduled_key_up_for_test("A", 2, 2, now + Duration::from_millis(750));

    assert_eq!(
        next_playback_deadline_ms(500.0, 500.0, 650.0, None, &key_lifecycle, now,),
        Some(1250.0),
    );
}

#[test]
fn option_timeline_updates_do_not_reschedule_existing_key_up() {
    let now = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    let key_up_deadline = now + Duration::from_millis(2000);
    key_lifecycle.seed_scheduled_key_up_for_test("A", 1, 1, key_up_deadline);
    let source = build_source_groups(&[BackgroundPlaybackPlanEvent {
        time_ms: 0.0,
        keys: vec![held_key("A", 1000.0)],
    }])
    .unwrap();

    let faster = build_timeline_from_groups(&source, &options(0.0, 2.0)).unwrap();
    let slower = build_timeline_from_groups(&source, &options(0.0, 0.5)).unwrap();

    assert_eq!(faster.finish_ms, 500.0);
    assert_eq!(slower.finish_ms, 2000.0);
    assert_eq!(
        key_lifecycle.next_live_key_up_deadline(now),
        Some(key_up_deadline)
    );
    assert!(!should_finish_playback(
        faster.finish_ms,
        faster.finish_ms,
        &key_lifecycle,
        now,
    ));
}

#[test]
fn point_note_finish_is_not_delayed_by_expired_key_up() {
    let now = Instant::now();
    let mut key_lifecycle = KeyLifecycle::new();
    key_lifecycle.seed_scheduled_key_up_for_test("A", 1, 1, now - Duration::from_millis(1));

    assert!(should_finish_playback(
        NOTE_HIGHLIGHT_MS,
        NOTE_HIGHLIGHT_MS,
        &key_lifecycle,
        now,
    ));
}

#[test]
fn old_session_cannot_clear_newer_current_session() {
    assert!(!should_clear_current_session(Some(2), 1));
    assert!(should_clear_current_session(Some(2), 2));
    assert!(!should_clear_current_session(None, 2));
}

#[test]
fn shutdown_takes_current_session_from_manager() {
    let mut manager = RealPlaybackManager {
        current: Some(test_session(7)),
        next_session_id: 8,
    };
    let session = take_current_session(&mut manager);

    assert_eq!(session.map(|session| session.session_id()), Some(7));
    assert!(manager.current.is_none());
}

#[test]
fn targeted_stop_takes_only_matching_current_session() {
    let mut manager = RealPlaybackManager {
        current: Some(test_session(7)),
        next_session_id: 8,
    };

    assert!(take_automatic_session_if_current(&mut manager, 6).is_none());
    assert_eq!(
        manager
            .current
            .as_ref()
            .map(RealPlaybackSession::session_id),
        Some(7)
    );

    let session = take_automatic_session_if_current(&mut manager, 7);
    assert_eq!(session.map(|session| session.session_id()), Some(7));
    assert!(manager.current.is_none());
}

#[test]
fn replacement_takes_the_old_session_before_installing_the_new_one() {
    let manager = Mutex::new(RealPlaybackManager {
        current: Some(test_session(7)),
        next_session_id: 8,
    });

    let old_session = take_current_session_from(&manager);

    assert_eq!(old_session.map(|session| session.session_id()), Some(7));
    assert!(manager.lock().unwrap().current.is_none());

    manager.lock().unwrap().current = Some(test_session(8));
    assert_eq!(
        manager
            .lock()
            .unwrap()
            .current
            .as_ref()
            .map(RealPlaybackSession::session_id),
        Some(8)
    );
}

#[test]
fn taking_a_session_releases_the_manager_lock_before_joining() {
    let manager = Mutex::new(RealPlaybackManager {
        current: Some(test_session(7)),
        next_session_id: 8,
    });

    let old_session = take_current_session_from(&manager);

    assert!(old_session.is_some());
    assert!(manager.try_lock().is_ok());
}

#[test]
fn stale_session_commands_do_not_reach_the_current_session() {
    let (current_session, current_receiver) = test_session_with_receiver(8);
    let manager = RealPlaybackManager {
        current: Some(current_session),
        next_session_id: 9,
    };

    assert!(command_sender_for_current_session(&manager, 7).is_none());

    command_sender_for_current_session(&manager, 8)
        .unwrap()
        .send(PlaybackCommand::Pause)
        .unwrap();

    assert!(matches!(
        current_receiver.try_recv(),
        Ok(PlaybackCommand::Pause)
    ));
}

#[test]
fn automatic_and_manual_commands_are_variant_isolated() {
    let (manual_session, manual_receiver) = test_manual_session_with_receiver(7);
    let manual_manager = RealPlaybackManager {
        current: Some(manual_session),
        next_session_id: 8,
    };

    assert!(command_sender_for_current_session(&manual_manager, 7).is_none());
    manual_command_sender_for_current(&manual_manager, 7)
        .unwrap()
        .send(ManualPlaybackCommand::Stop)
        .unwrap();
    assert!(matches!(
        manual_receiver.try_recv(),
        Ok(ManualPlaybackCommand::Stop)
    ));

    let (automatic_session, automatic_receiver) = test_session_with_receiver(8);
    let automatic_manager = RealPlaybackManager {
        current: Some(automatic_session),
        next_session_id: 9,
    };

    assert!(manual_command_sender_for_current(&automatic_manager, 8).is_none());
    command_sender_for_current_session(&automatic_manager, 8)
        .unwrap()
        .send(PlaybackCommand::Pause)
        .unwrap();
    assert!(matches!(
        automatic_receiver.try_recv(),
        Ok(PlaybackCommand::Pause)
    ));
}

#[test]
fn typed_stop_cannot_take_the_other_session_variant() {
    let (manual_session, _) = test_manual_session_with_receiver(7);
    let mut manual_manager = RealPlaybackManager {
        current: Some(manual_session),
        next_session_id: 8,
    };
    assert!(take_automatic_session_if_current(&mut manual_manager, 7).is_none());
    assert!(manual_manager.current.is_some());

    let mut automatic_manager = RealPlaybackManager {
        current: Some(test_session(8)),
        next_session_id: 9,
    };
    assert!(take_manual_session_if_current(&mut automatic_manager, 8).is_none());
    assert!(automatic_manager.current.is_some());
}

#[test]
fn automatic_and_manual_replacement_stop_before_installing_new_session() {
    let (automatic_session, automatic_receiver) = test_session_with_receiver(7);
    let manager = Mutex::new(RealPlaybackManager {
        current: Some(automatic_session),
        next_session_id: 8,
    });

    let old_automatic = take_current_session_from(&manager).unwrap();
    assert!(manager.try_lock().is_ok());
    old_automatic.stop_and_join();
    assert!(matches!(
        automatic_receiver.try_recv(),
        Ok(PlaybackCommand::Stop)
    ));

    let (manual_session, manual_receiver) = test_manual_session_with_receiver(8);
    manager.lock().unwrap().current = Some(manual_session);
    let old_manual = take_current_session_from(&manager).unwrap();
    assert!(manager.try_lock().is_ok());
    old_manual.stop_and_join();
    assert!(matches!(
        manual_receiver.try_recv(),
        Ok(ManualPlaybackCommand::Stop)
    ));

    manager.lock().unwrap().current = Some(test_session(9));
    assert_eq!(
        manager
            .lock()
            .unwrap()
            .current
            .as_ref()
            .map(RealPlaybackSession::session_id),
        Some(9)
    );
}

#[test]
fn foreground_and_background_modes_use_distinct_events_with_the_shared_lifecycle() {
    assert_eq!(
        PlaybackOutputMode::Background.event_name(),
        BACKGROUND_PLAYBACK_EVENT
    );
    assert_eq!(
        PlaybackOutputMode::Foreground.event_name(),
        FOREGROUND_PLAYBACK_EVENT
    );
    assert!(std::ptr::eq(
        PlaybackOutputMode::Background.shared_manager(),
        PlaybackOutputMode::Foreground.shared_manager(),
    ));

    let manager = Mutex::new(RealPlaybackManager {
        current: Some(test_session(7)),
        next_session_id: 8,
    });

    let previous_session = take_current_session_from(&manager);
    assert_eq!(
        previous_session.map(|session| session.session_id()),
        Some(7)
    );
    manager.lock().unwrap().current = Some(test_session(8));
    assert_eq!(
        manager
            .lock()
            .unwrap()
            .current
            .as_ref()
            .map(RealPlaybackSession::session_id),
        Some(8)
    );
}

#[test]
fn clamp_progress_handles_invalid_values() {
    assert_eq!(clamp_progress(f64::NAN, 100.0), 0.0);
    assert_eq!(clamp_progress(-1.0, 100.0), 0.0);
    assert_eq!(clamp_progress(150.0, 100.0), 100.0);
}

#[test]
fn adjusted_timelines_share_prepared_source_key_arrays() {
    let prepared_plan = build_prepared_plan(&plan()).unwrap();
    let first = build_timeline_from_groups(&prepared_plan.groups, &options(0.0, 1.0)).unwrap();
    let second = build_timeline_from_groups(&prepared_plan.groups, &options(50.0, 2.0)).unwrap();

    assert!(Arc::ptr_eq(
        &first.groups[1].keys,
        &prepared_plan.groups[1].keys
    ));
    assert!(Arc::ptr_eq(
        &second.groups[1].keys,
        &prepared_plan.groups[1].keys
    ));
    assert_eq!(group_key_names(&first.groups[1]), ["Key1", "Key2"]);
    assert_eq!(group_key_names(&second.groups[1]), ["Key1", "Key2"]);
    assert_eq!(first.groups[1].adjusted_start_ms, 500.0);
    assert_eq!(second.groups[1].adjusted_start_ms, 300.0);
}
