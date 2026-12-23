//! The web version while the browser says there's no network: the sync waits instead of asking
//! for the server ten times a second (what the SDK's offline mode comes down to in a browser,
//! where a failed request answers at once). Only the web app calls this; the apps never pause.
//!
//! The browser's word isn't enough on its own (some report "offline" wrongly, for good): the
//! server is asked first, and again every [`LOOK_AGAIN`]. If it answers, the sync runs.

use std::{
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    time::Duration,
};

use futures_util::future::{Either, select};
use matrix_sdk::Client;
use matrix_sdk_ui::sync_service::SyncService;
use tracing::info;

use crate::Result;

const LOOK_AGAIN: Duration = Duration::from_secs(30);
/// How long the server has to answer before it counts as out of reach.
const ANSWER_WAIT: Duration = Duration::from_secs(10);

/// What the browser says, and whether the sync is paused because of it.
#[derive(Default)]
pub(crate) struct BrowserNetwork {
    offline: AtomicBool,
    paused: AtomicBool,
    /// Something changed, or it's worth asking the server again now.
    changed: tokio::sync::Notify,
}

impl BrowserNetwork {
    pub(crate) fn paused(&self) -> bool {
        self.paused.load(Ordering::SeqCst)
    }

    /// Look again now, rather than at the next turn.
    pub(crate) fn look_again(&self) {
        self.changed.notify_one();
    }
}

/// Pauses and resumes the sync, one step at a time (a stop cut short would leave the sync in
/// neither state). Runs until the session ends.
async fn run(net: Arc<BrowserNetwork>, client: Client, sync: Arc<SyncService>) {
    loop {
        let offline = net.offline.load(Ordering::SeqCst);
        let mut away = false;
        if offline {
            let asked = std::pin::pin!(server_answers(&client));
            match select(asked, std::pin::pin!(net.changed.notified())).await {
                Either::Left((answers, _)) => away = !answers,
                // Back online while asking: no need for the answer.
                Either::Right(_) => continue,
            }
        }
        if away != net.paused() {
            info!(away, "browser offline: sync paused / resumed");
            // Before stopping: the connection's status then says "offline", not "connecting".
            net.paused.store(away, Ordering::SeqCst);
            if away {
                sync.stop().await;
            } else {
                sync.start().await;
            }
        }
        let changed = std::pin::pin!(net.changed.notified());
        if offline {
            select(changed, std::pin::pin!(crate::rt::sleep(LOOK_AGAIN))).await;
        } else {
            changed.await;
        }
    }
}

async fn server_answers(client: &Client) -> bool {
    let answer = std::pin::pin!(client.fetch_server_versions(None));
    let late = std::pin::pin!(crate::rt::sleep(ANSWER_WAIT));
    matches!(select(answer, late).await, Either::Left((Ok(_), _)))
}

impl crate::Core {
    /// The browser went offline, or is back (its `offline` / `online` events). Web only.
    pub fn set_browser_offline(&self, offline: bool) -> Result<()> {
        self.with_active(|a| {
            a.browser.offline.store(offline, Ordering::SeqCst);
            a.browser.look_again();
            if offline && a.browser_task.is_none() {
                let task = run(a.browser.clone(), a.client.clone(), a.sync.clone());
                a.browser_task = Some(crate::rt::spawn(task).abort_handle());
            }
        })
    }
}
