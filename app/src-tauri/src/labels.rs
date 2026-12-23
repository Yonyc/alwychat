//! The app's own words outside its window (notifications, tray menu) in the app's language: the
//! UI has the translations and hands them over (`notification_labels`). Kept on disk, so the
//! tray and the first notifications of the next start already have them. (Android keeps its own
//! copy for notifications shown while the app is closed: PushService.kt `label`.)

use std::{collections::HashMap, path::PathBuf, sync::Mutex};

use tauri::Manager;

pub type Labels = HashMap<String, String>;

static LABELS: Mutex<Option<Labels>> = Mutex::new(None);

fn file(app: &tauri::AppHandle) -> Option<PathBuf> {
    Some(app.path().app_data_dir().ok()?.join("labels.json"))
}

/// The ones saved last time.
pub fn load(app: &tauri::AppHandle) {
    let saved = file(app)
        .and_then(|path| std::fs::read(path).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok());
    *LABELS.lock().unwrap() = saved;
}

/// From the UI; true if they changed.
pub fn set(app: &tauri::AppHandle, labels: Labels) -> bool {
    let mut current = LABELS.lock().unwrap();
    if current.as_ref() == Some(&labels) {
        return false;
    }
    if let Some(path) = file(app)
        && let Ok(bytes) = serde_json::to_vec(&labels)
        && let Err(e) = std::fs::write(path, bytes)
    {
        tracing::warn!("couldn't keep the translated texts: {e}");
    }
    *current = Some(labels);
    true
}

/// The text called `key`, or `english` without a translation.
pub fn label(key: &str, english: &str) -> String {
    find(LABELS.lock().unwrap().as_ref(), key, english)
}

/// A text made by the core ("📷 Photo"): translated if it's one of its fixed ones.
pub fn text(english: &str) -> String {
    label(&format!("text:{english}"), english)
}

fn find(labels: Option<&Labels>, key: &str, english: &str) -> String {
    labels
        .and_then(|l| l.get(key))
        .filter(|text| !text.is_empty())
        .cloned()
        .unwrap_or_else(|| english.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn english_without_a_translation() {
        let labels = Labels::from([
            ("tray_quit".to_owned(), "Quitter".to_owned()),
            ("tray_show".to_owned(), String::new()),
        ]);
        assert_eq!(find(Some(&labels), "tray_quit", "Quit"), "Quitter");
        assert_eq!(find(Some(&labels), "tray_show", "Open"), "Open");
        assert_eq!(find(Some(&labels), "text:hello", "hello"), "hello");
        assert_eq!(find(None, "tray_quit", "Quit"), "Quit");
    }
}
