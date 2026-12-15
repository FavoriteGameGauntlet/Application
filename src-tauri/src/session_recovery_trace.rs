use std::time::Instant;

#[derive(Clone, Copy, Default)]
pub(crate) struct RecoveryTrace(Option<Instant>);

impl RecoveryTrace {
    pub(crate) fn new() -> Self {
        let enabled = cfg!(debug_assertions)
            && std::env::var_os("FGG_TRACE_SESSION_RECOVERY").is_some_and(|value| value == "1");
        Self(enabled.then(Instant::now))
    }

    pub(crate) fn mark(self, stage: &str) {
        if let Some(started) = self.0 {
            eprintln!(
                "[FGG Session Recovery] {} ms {stage}",
                started.elapsed().as_millis()
            );
        }
    }
}
