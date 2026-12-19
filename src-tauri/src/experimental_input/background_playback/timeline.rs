use super::super::key_lifecycle::KeyLifecycle;
use super::super::prepared_playback_plan::PreparedPlaybackGroup;
#[cfg(test)]
use super::super::prepared_playback_plan::{build_source_groups, BackgroundPlaybackPlanEvent};
use super::types::{
    AutomaticPlaybackHandoffResponse, OptionUpdateRemap, PlaybackOptions, PlaybackTimeline,
    TimelineGroup, NOTE_HIGHLIGHT_MS,
};
use std::time::{Duration, Instant};

pub(super) fn validate_start_request(
    key_hold_ms: u64,
    groups: &[PreparedPlaybackGroup],
) -> Result<(), String> {
    if groups.is_empty() {
        return Err("Background playback plan must contain at least one event.".to_string());
    }

    if key_hold_ms == 0 {
        return Err("Background playback key hold duration must be greater than zero.".to_string());
    }

    Ok(())
}

pub(super) fn normalize_playback_speed(playback_speed: f64) -> Result<f64, String> {
    if !playback_speed.is_finite() || playback_speed <= 0.0 {
        return Err(format!(
            "Background playback speed must be a positive finite number. value: {playback_speed}"
        ));
    }

    Ok(playback_speed)
}

#[cfg(test)]
pub(super) fn build_timeline(
    plan: &[BackgroundPlaybackPlanEvent],
    options: &PlaybackOptions,
) -> Result<PlaybackTimeline, String> {
    let groups = build_source_groups(plan)?;

    build_timeline_from_groups(&groups, options)
}

pub(super) fn build_timeline_from_groups(
    groups: &[PreparedPlaybackGroup],
    options: &PlaybackOptions,
) -> Result<PlaybackTimeline, String> {
    normalize_playback_speed(options.playback_speed)?;

    if !options.note_interval_delay_ms.is_finite() {
        return Err("Background playback note interval delay must be finite.".to_string());
    }

    if groups.is_empty() {
        return Err("Background playback timeline must contain at least one group.".to_string());
    }

    let mut adjusted_groups = Vec::with_capacity(groups.len());
    let mut adjusted_start_ms = 0.0;
    let mut previous_source_time_ms = 0.0;
    let mut max_explicit_hold_end_ms = 0.0_f64;

    for (index, group) in groups.iter().enumerate() {
        if index == 0 {
            adjusted_start_ms = group.source_time_ms.max(0.0) / options.playback_speed;
        } else {
            let original_gap_ms = group.source_time_ms - previous_source_time_ms;
            adjusted_start_ms += (original_gap_ms / options.playback_speed
                + options.note_interval_delay_ms)
                .max(0.0);
        }

        previous_source_time_ms = group.source_time_ms;

        let group_max_hold_ms = group
            .keys
            .iter()
            .filter_map(|key| key.hold_ms)
            .fold(0.0_f64, f64::max);
        let explicit_hold_end_ms = adjusted_start_ms + group_max_hold_ms / options.playback_speed;

        if !adjusted_start_ms.is_finite() || !explicit_hold_end_ms.is_finite() {
            return Err("Background playback adjusted timing is not representable.".to_string());
        }

        max_explicit_hold_end_ms = max_explicit_hold_end_ms.max(explicit_hold_end_ms);

        adjusted_groups.push(TimelineGroup {
            adjusted_start_ms,
            keys: group.keys.clone(),
        });
    }

    let last_adjusted_start_ms = adjusted_groups
        .last()
        .map(|group| group.adjusted_start_ms)
        .unwrap_or(0.0);
    let total_ms = last_adjusted_start_ms.max(max_explicit_hold_end_ms);
    let finish_ms =
        total_ms.max(last_adjusted_start_ms + NOTE_HIGHLIGHT_MS / options.playback_speed);

    if !total_ms.is_finite() || !finish_ms.is_finite() {
        return Err("Background playback total timing is not representable.".to_string());
    }
    Duration::try_from_secs_f64(finish_ms / 1000.0).map_err(|_| {
        "Background playback finish timing is not representable as a duration.".to_string()
    })?;

    Ok(PlaybackTimeline {
        finish_ms,
        groups: adjusted_groups,
        total_ms,
    })
}

pub(super) fn find_next_group_index(timeline: &PlaybackTimeline, progress_ms: f64) -> usize {
    let clamped_progress_ms = clamp_progress(progress_ms, timeline.total_ms);

    timeline
        .groups
        .iter()
        .position(|group| {
            if clamped_progress_ms <= 0.0 {
                group.adjusted_start_ms >= clamped_progress_ms
            } else {
                group.adjusted_start_ms > clamped_progress_ms
            }
        })
        .unwrap_or(timeline.groups.len())
}

pub(super) fn resolve_initial_playback_cursor(
    timeline: &PlaybackTimeline,
    initial_progress_ms: Option<f64>,
    initial_group_index: Option<usize>,
) -> Result<(f64, usize), String> {
    if initial_progress_ms.is_some() && initial_group_index.is_some() {
        return Err("Automatic playback start cannot use both time and group cursors.".to_string());
    }

    if let Some(group_index) = initial_group_index {
        if group_index >= timeline.groups.len() {
            return Err(format!(
                "Automatic playback start group index is out of range. index: {group_index}, group count: {}",
                timeline.groups.len()
            ));
        }
        let position_ms = if group_index == 0 {
            0.0
        } else {
            timeline.groups[group_index - 1].adjusted_start_ms
        };
        return Ok((position_ms, group_index));
    }

    let position_ms = clamp_progress(initial_progress_ms.unwrap_or(0.0), timeline.total_ms);
    Ok((position_ms, find_next_group_index(timeline, position_ms)))
}

pub(super) fn automatic_handoff_response(
    session_id: u64,
    next_group_index: usize,
    group_count: usize,
) -> AutomaticPlaybackHandoffResponse {
    AutomaticPlaybackHandoffResponse {
        session_id,
        next_group_index: next_group_index.min(group_count),
        group_count,
    }
}

pub(super) fn capture_option_update_remap(
    timeline: &PlaybackTimeline,
    position_ms: f64,
    next_group_index: usize,
) -> OptionUpdateRemap {
    let segment_start_ms = segment_start_ms(timeline, next_group_index);
    let segment_end_ms = segment_end_ms(timeline, next_group_index);
    let segment_duration_ms = segment_end_ms - segment_start_ms;
    let segment_ratio = if segment_duration_ms <= 0.0 {
        1.0
    } else {
        ((position_ms - segment_start_ms) / segment_duration_ms).clamp(0.0, 1.0)
    };

    OptionUpdateRemap {
        next_group_index: next_group_index.min(timeline.groups.len()),
        segment_ratio,
    }
}

pub(super) fn remap_position_after_options_update(
    remap: &OptionUpdateRemap,
    timeline: &PlaybackTimeline,
) -> (f64, usize) {
    let next_group_index = remap.next_group_index.min(timeline.groups.len());
    let segment_start_ms = segment_start_ms(timeline, next_group_index);
    let segment_end_ms = segment_end_ms(timeline, next_group_index);
    let position_ms = segment_start_ms + (segment_end_ms - segment_start_ms) * remap.segment_ratio;

    (
        clamp_playback_position(position_ms, timeline.finish_ms),
        next_group_index,
    )
}

fn segment_start_ms(timeline: &PlaybackTimeline, next_group_index: usize) -> f64 {
    if next_group_index == 0 {
        0.0
    } else if next_group_index <= timeline.groups.len() {
        timeline.groups[next_group_index - 1].adjusted_start_ms
    } else {
        timeline.total_ms
    }
}

fn segment_end_ms(timeline: &PlaybackTimeline, next_group_index: usize) -> f64 {
    if let Some(group) = timeline.groups.get(next_group_index) {
        group.adjusted_start_ms
    } else {
        timeline.finish_ms
    }
}

pub(super) fn clamp_progress(progress_ms: f64, total_ms: f64) -> f64 {
    if !progress_ms.is_finite() {
        return 0.0;
    }

    progress_ms.max(0.0).min(total_ms.max(0.0))
}

fn clamp_playback_position(position_ms: f64, finish_ms: f64) -> f64 {
    if !position_ms.is_finite() {
        return 0.0;
    }

    position_ms.max(0.0).min(finish_ms.max(0.0))
}

pub(super) fn effective_hold_ms(
    hold_ms: Option<f64>,
    playback_speed: f64,
    key_hold_ms: f64,
) -> f64 {
    match hold_ms {
        Some(hold) => hold / playback_speed,
        None => key_hold_ms,
    }
}

pub(super) fn should_finish_playback(
    position_ms: f64,
    finish_ms: f64,
    key_lifecycle: &KeyLifecycle,
    now: Instant,
) -> bool {
    position_ms >= finish_ms && !key_lifecycle.has_live_future_key_ups(now)
}

pub(super) fn next_playback_deadline_ms(
    position_ms: f64,
    finish_ms: f64,
    next_progress_event_ms: f64,
    next_group_start_ms: Option<f64>,
    key_lifecycle: &KeyLifecycle,
    now: Instant,
) -> Option<f64> {
    let live_key_up_deadline = key_lifecycle.next_live_key_up_deadline(now);
    let mut deadlines = Vec::new();

    if position_ms < finish_ms {
        deadlines.push(finish_ms);
        deadlines.push(next_progress_event_ms);
        if let Some(group_start_ms) = next_group_start_ms {
            deadlines.push(group_start_ms);
        }
    } else if live_key_up_deadline.is_none() {
        deadlines.push(position_ms);
    }

    if let Some(key_up_deadline) = live_key_up_deadline {
        deadlines.push(
            key_up_deadline
                .checked_duration_since(now)
                .unwrap_or(Duration::ZERO)
                .as_secs_f64()
                * 1000.0
                + position_ms,
        );
    }

    deadlines
        .into_iter()
        .min_by(|left, right| left.total_cmp(right))
}

pub(super) fn debug_timing(label: &str, started_at: Instant, phases: &[(&str, Duration)]) {
    #[cfg(debug_assertions)]
    {
        let phase_text = phases
            .iter()
            .map(|(phase, duration)| format!("{phase}={:.2}ms", duration.as_secs_f64() * 1000.0))
            .collect::<Vec<_>>()
            .join(", ");

        eprintln!(
            "[background-playback timing] {label}: total={:.2}ms; {phase_text}",
            started_at.elapsed().as_secs_f64() * 1000.0
        );
    }

    #[cfg(not(debug_assertions))]
    {
        let _ = (label, started_at, phases);
    }
}
