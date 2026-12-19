mod commands;
mod sessions;
#[cfg(test)]
mod tests;
mod timeline;
mod types;
mod worker;

pub use commands::{
    pause_automatic_playback_for_manual_handoff, pause_background_playback,
    pause_foreground_playback, prepare_background_playback_plan, resume_background_playback,
    resume_foreground_playback, seek_background_playback, seek_foreground_playback,
    start_background_playback, start_prepared_background_playback,
    start_prepared_foreground_playback, stop_background_playback,
    stop_current_background_playback_for_shutdown, stop_foreground_playback,
    update_background_playback_options, update_foreground_playback_options,
};
pub(crate) use sessions::{
    clear_current_session, install_manual_session, manual_command_sender_for_current_session,
    next_real_session_id, real_playback_lifecycle, stop_current_session,
    stop_manual_real_playback_session,
};
pub use types::{
    AutomaticPlaybackHandoffResponse, BackgroundPlaybackOptionsRequest,
    BackgroundPlaybackPreparePlanRequest, BackgroundPlaybackPreparePlanResponse,
    BackgroundPlaybackPreparedStartRequest, BackgroundPlaybackStartRequest,
    BackgroundPlaybackStartResponse, ForegroundPlaybackPreparedStartRequest,
};
#[allow(unused_imports)]
pub use types::{BackgroundPlaybackEvent, BackgroundPlaybackProgress};
