use serde::Serialize;

/// What went wrong, in words a person can read: no names of our modules in front. The UI puts the
/// fixed texts in its own language by recognising them (`app/src/lib/errors.ts`): change one
/// here and there together.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("couldn't reach the server: {0}")]
    Client(#[from] matrix_sdk::ClientBuildError),
    #[error(transparent)]
    Http(#[from] matrix_sdk::HttpError),
    #[error(transparent)]
    Matrix(#[from] matrix_sdk::Error),
    #[error("{0}")]
    OAuth(String),
    #[error("this server doesn't support browser sign-in")]
    OAuthUnsupported,
    #[error("the server didn't answer in time, check the connection and try again ({0})")]
    ServerSlow(&'static str),
    #[error("couldn't open the browser: {0}")]
    Browser(String),
    #[error("sign-in was not completed in time")]
    LoginTimedOut,
    #[error("sign-in was cancelled")]
    LoginCancelled,
    #[error("{0}")]
    Sync(String),
    #[error("invalid media URI: {0}")]
    InvalidMedia(String),
    #[error("this chat isn't available")]
    UnknownRoom,
    #[error("this message isn't available")]
    UnknownEvent,
    #[error("this person isn't in the chat")]
    UnknownUser,
    #[error("{0}")]
    Call(String),
    #[error("couldn't download it: {0}")]
    Download(String),
    #[error("{0}")]
    Push(String),
    #[error("{0}")]
    Poll(String),
    #[error("{0}")]
    AppLock(String),
    #[error("the system keychain didn't answer: {0}")]
    Keychain(String),
    #[error("{0}")]
    Search(String),
    #[error("this chat isn't open")]
    ChatNotOpen,
    #[error("{0}")]
    Timeline(String),
    #[error("{0}")]
    Encryption(String),
    #[error("this isn't the right recovery key")]
    WrongRecoveryKey,
    #[error("this account has no recovery key")]
    NoRecoveryKey,
    #[error("no verification in progress")]
    NoVerification,
    #[error("couldn't send the file: {0}")]
    Upload(String),
    #[error("too big for your server: {} (its limit is {})", crate::upload::megabytes(*size), crate::upload::megabytes(*max))]
    TooLarge { size: u64, max: u64 },
    #[error("view-once photos and videos can't be saved or forwarded")]
    ViewOnce,
    #[error("not logged in")]
    NotLoggedIn,
    #[error("no connection")]
    Offline,
    #[error("couldn't use this device's storage: {0}")]
    Io(#[from] std::io::Error),
    #[error("unexpected data: {0}")]
    Json(#[from] serde_json::Error),
}

pub type Result<T, E = Error> = std::result::Result<T, E>;

// Errors cross the IPC bridge as plain messages; the UI never branches on Rust internals.
impl Serialize for Error {
    fn serialize<S: serde::Serializer>(&self, s: S) -> std::result::Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::Error;

    /// The UI recognises these (`app/src/lib/errors.ts`).
    #[test]
    fn texts_the_ui_translates() {
        for (error, text) in [
            (Error::WrongRecoveryKey, "this isn't the right recovery key"),
            (Error::NoRecoveryKey, "this account has no recovery key"),
            (
                Error::ViewOnce,
                "view-once photos and videos can't be saved or forwarded",
            ),
            (Error::Offline, "no connection"),
            (Error::NotLoggedIn, "not logged in"),
            (Error::Call("not in a call".into()), "not in a call"),
        ] {
            assert_eq!(error.to_string(), text);
        }
    }
}
