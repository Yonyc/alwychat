//! iPhone: saving photos and videos straight into the Photos library, like Messenger (the app's
//! sandbox can't write there itself). Asks iOS's "Add to Photos" permission the first time
//! (`NSPhotoLibraryAddUsageDescription` in the app's Info.ios.plist). Also the iPhone side of
//! "Share" → AlwyChat (`take_share`, `donate_chat`; the extension is app/src-tauri/ios-share),
//! and which way the phone may turn (`viewer_rotation`), the status bar's text (`set_bars`).
//! Other systems: no-op.

use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_photos);

#[cfg(target_os = "ios")]
struct Handle<R: Runtime>(tauri::plugin::PluginHandle<R>);

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("photos")
        .setup(|_app, _api| {
            #[cfg(target_os = "ios")]
            {
                use tauri::Manager;
                let handle = _api.register_ios_plugin(init_plugin_photos)?;
                _app.manage(Handle(handle));
            }
            Ok(())
        })
        .build()
}

/// The system's photo picker (`kind` = "media") or the Files app (anything else); the chosen
/// files are copied into `dir`. Answers `{files: [{path, name, mime, size}]}`.
#[cfg(target_os = "ios")]
pub async fn pick<R: Runtime, T: serde::de::DeserializeOwned>(
    app: &tauri::AppHandle<R>,
    kind: &str,
    dir: &std::path::Path,
) -> Result<T, String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        kind: String,
        dir: String,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<T>(
            "pick",
            Args {
                kind: kind.to_owned(),
                dir: dir.display().to_string(),
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// The system camera: `kind` = "photo" or "video"; the shot is written into `dir`. Answers
/// `{files: [...]}` like [`pick`] (empty when cancelled).
#[cfg(target_os = "ios")]
pub async fn capture<R: Runtime, T: serde::de::DeserializeOwned>(
    app: &tauri::AppHandle<R>,
    kind: &str,
    dir: &std::path::Path,
) -> Result<T, String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        kind: String,
        dir: String,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<T>(
            "capture",
            Args {
                kind: kind.to_owned(),
                dir: dir.display().to_string(),
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// Moves the file at `path` into Photos (as a video when `video`).
#[cfg(target_os = "ios")]
pub async fn save<R: Runtime>(
    app: &tauri::AppHandle<R>,
    path: &std::path::Path,
    video: bool,
) -> Result<(), String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        path: String,
        video: bool,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<()>(
            "save",
            Args {
                path: path.display().to_string(),
                video,
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// What the share extension left for the app (`{text?, files, room?}`), files moved into `dir`;
/// taken once.
#[cfg(target_os = "ios")]
pub async fn take_share<R: Runtime, T: serde::de::DeserializeOwned>(
    app: &tauri::AppHandle<R>,
    dir: &std::path::Path,
) -> Result<T, String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        dir: String,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<T>(
            "takeShare",
            Args {
                dir: dir.display().to_string(),
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// Tells iOS we wrote in this chat, so the share sheet suggests it (name, photo as base64).
#[cfg(target_os = "ios")]
pub async fn donate_chat<R: Runtime>(
    app: &tauri::AppHandle<R>,
    room: &str,
    name: &str,
    avatar: Option<String>,
) -> Result<(), String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        room: String,
        name: String,
        avatar: Option<String>,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<()>(
            "donateChat",
            Args {
                room: room.to_owned(),
                name: name.to_owned(),
                avatar,
            },
        )
        .await
        .map_err(|e| e.to_string())
}

/// iPhones stay upright, except while `on` (a photo, a video or a call fills the screen).
#[cfg(target_os = "ios")]
pub async fn viewer_rotation<R: Runtime>(
    app: &tauri::AppHandle<R>,
    on: bool,
) -> Result<(), String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        on: bool,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<()>("viewerRotation", Args { on })
        .await
        .map_err(|e| e.to_string())
}

/// The status bar's text: dark when `light` (a light screen under it), else light.
#[cfg(target_os = "ios")]
pub async fn set_bars<R: Runtime>(app: &tauri::AppHandle<R>, light: bool) -> Result<(), String> {
    use tauri::Manager;
    #[derive(serde::Serialize)]
    struct Args {
        light: bool,
    }
    app.state::<Handle<R>>()
        .0
        .run_mobile_plugin_async::<()>("setBars", Args { light })
        .await
        .map_err(|e| e.to_string())
}
