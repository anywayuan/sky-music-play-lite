use super::super::manual_playback::ManualPlaybackCommand;
use super::types::{PlaybackCommand, BACKGROUND_PLAYBACK_EVENT, FOREGROUND_PLAYBACK_EVENT};
use std::sync::mpsc::Sender;
use std::sync::{Mutex, OnceLock};
use std::thread::JoinHandle;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum PlaybackOutputMode {
    Background,
    Foreground,
}

impl PlaybackOutputMode {
    pub(super) fn event_name(self) -> &'static str {
        match self {
            Self::Background => BACKGROUND_PLAYBACK_EVENT,
            Self::Foreground => FOREGROUND_PLAYBACK_EVENT,
        }
    }

    pub(super) fn timing_label(self) -> &'static str {
        match self {
            Self::Background => "start_background_playback",
            Self::Foreground => "start_prepared_foreground_playback",
        }
    }

    pub(super) fn first_key_down_timing_label(self) -> &'static str {
        match self {
            Self::Background => "background worker first key-down",
            Self::Foreground => "foreground worker first key-down",
        }
    }

    pub(super) fn shared_manager(self) -> &'static Mutex<RealPlaybackManager> {
        let _ = self;
        real_playback_manager()
    }
}

pub(super) struct RealPlaybackManager {
    pub(super) current: Option<RealPlaybackSession>,
    pub(super) next_session_id: u64,
}

pub(super) struct AutomaticPlaybackSession {
    pub(super) session_id: u64,
    pub(super) command_tx: Sender<PlaybackCommand>,
    pub(super) worker: Option<JoinHandle<()>>,
}

pub(super) struct ManualPlaybackSession {
    pub(super) session_id: u64,
    pub(super) command_tx: Sender<ManualPlaybackCommand>,
    pub(super) worker: Option<JoinHandle<()>>,
}

pub(super) enum RealPlaybackSession {
    Automatic(AutomaticPlaybackSession),
    Manual(ManualPlaybackSession),
}

static REAL_PLAYBACK_MANAGER: OnceLock<Mutex<RealPlaybackManager>> = OnceLock::new();
static REAL_PLAYBACK_LIFECYCLE: OnceLock<Mutex<()>> = OnceLock::new();

pub(super) fn real_playback_manager() -> &'static Mutex<RealPlaybackManager> {
    REAL_PLAYBACK_MANAGER.get_or_init(|| {
        Mutex::new(RealPlaybackManager {
            current: None,
            next_session_id: 1,
        })
    })
}

pub(crate) fn real_playback_lifecycle() -> &'static Mutex<()> {
    REAL_PLAYBACK_LIFECYCLE.get_or_init(|| Mutex::new(()))
}

pub(crate) fn next_real_session_id() -> u64 {
    let mut manager = real_playback_manager()
        .lock()
        .expect("real playback manager poisoned");
    let session_id = manager.next_session_id;
    manager.next_session_id = manager.next_session_id.saturating_add(1).max(1);
    session_id
}

pub(crate) fn stop_current_session() {
    // Taking the session drops the manager lock before its worker can be joined.
    let session = take_current_session_from(real_playback_manager());

    if let Some(session) = session {
        session.stop_and_join();
    }
}

pub(super) fn take_current_session_from(
    manager: &Mutex<RealPlaybackManager>,
) -> Option<RealPlaybackSession> {
    let mut manager = manager.lock().expect("real playback manager poisoned");

    take_current_session(&mut manager)
}

pub(super) fn take_automatic_session_if_current_from(
    manager: &Mutex<RealPlaybackManager>,
    session_id: u64,
) -> Option<RealPlaybackSession> {
    let mut manager = manager.lock().expect("real playback manager poisoned");

    take_automatic_session_if_current(&mut manager, session_id)
}

pub(super) fn take_current_session(
    manager: &mut RealPlaybackManager,
) -> Option<RealPlaybackSession> {
    manager.current.take()
}

pub(super) fn take_automatic_session_if_current(
    manager: &mut RealPlaybackManager,
    session_id: u64,
) -> Option<RealPlaybackSession> {
    if matches!(
        manager.current.as_ref(),
        Some(RealPlaybackSession::Automatic(current)) if current.session_id == session_id
    ) {
        return manager.current.take();
    }

    None
}

pub(super) fn take_manual_session_if_current(
    manager: &mut RealPlaybackManager,
    session_id: u64,
) -> Option<RealPlaybackSession> {
    if matches!(
        manager.current.as_ref(),
        Some(RealPlaybackSession::Manual(current)) if current.session_id == session_id
    ) {
        return manager.current.take();
    }

    None
}

pub(crate) fn install_manual_session(
    session_id: u64,
    command_tx: Sender<ManualPlaybackCommand>,
    worker: JoinHandle<()>,
) {
    let mut manager = real_playback_manager()
        .lock()
        .expect("real playback manager poisoned");
    manager.current = Some(RealPlaybackSession::Manual(ManualPlaybackSession {
        session_id,
        command_tx,
        worker: Some(worker),
    }));
}

pub(crate) fn manual_command_sender_for_current_session(
    session_id: u64,
) -> Option<Sender<ManualPlaybackCommand>> {
    let manager = real_playback_manager()
        .lock()
        .expect("real playback manager poisoned");

    manual_command_sender_for_current(&manager, session_id)
}

pub(super) fn manual_command_sender_for_current(
    manager: &RealPlaybackManager,
    session_id: u64,
) -> Option<Sender<ManualPlaybackCommand>> {
    match manager.current.as_ref() {
        Some(RealPlaybackSession::Manual(session)) if session.session_id == session_id => {
            Some(session.command_tx.clone())
        }
        _ => None,
    }
}

pub(crate) fn stop_manual_real_playback_session(session_id: u64) {
    let session = {
        let mut manager = real_playback_manager()
            .lock()
            .expect("real playback manager poisoned");
        take_manual_session_if_current(&mut manager, session_id)
    };

    if let Some(session) = session {
        session.stop_and_join();
    }
}

pub(super) fn send_command_to_session(
    session_id: u64,
    command: PlaybackCommand,
) -> Result<(), String> {
    let command_tx = {
        let manager = real_playback_manager()
            .lock()
            .expect("real playback manager poisoned");

        match command_sender_for_current_session(&manager, session_id) {
            Some(command_tx) => command_tx,
            None => return Ok(()),
        }
    };

    command_tx
        .send(command)
        .map_err(|_| "Background playback worker is no longer available.".to_string())
}

pub(super) fn command_sender_for_current_session(
    manager: &RealPlaybackManager,
    session_id: u64,
) -> Option<Sender<PlaybackCommand>> {
    match manager.current.as_ref() {
        Some(RealPlaybackSession::Automatic(session)) if session.session_id == session_id => {
            Some(session.command_tx.clone())
        }
        _ => None,
    }
}

impl RealPlaybackSession {
    pub(super) fn session_id(&self) -> u64 {
        match self {
            Self::Automatic(session) => session.session_id,
            Self::Manual(session) => session.session_id,
        }
    }

    pub(super) fn stop_and_join(self) {
        match self {
            Self::Automatic(session) => session.stop_and_join(),
            Self::Manual(session) => session.stop_and_join(),
        }
    }
}

impl AutomaticPlaybackSession {
    fn stop_and_join(mut self) {
        let _ = self.command_tx.send(PlaybackCommand::Stop);

        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}

impl ManualPlaybackSession {
    fn stop_and_join(mut self) {
        let _ = self.command_tx.send(ManualPlaybackCommand::Stop);

        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}

pub(crate) fn clear_current_session(session_id: u64) {
    let mut manager = real_playback_manager()
        .lock()
        .expect("real playback manager poisoned");

    if should_clear_current_session(
        manager
            .current
            .as_ref()
            .map(RealPlaybackSession::session_id),
        session_id,
    ) {
        manager.current = None;
    }
}

pub(super) fn should_clear_current_session(
    current_session_id: Option<u64>,
    finishing_session_id: u64,
) -> bool {
    current_session_id.is_some_and(|session_id| session_id == finishing_session_id)
}
