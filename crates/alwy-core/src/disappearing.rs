//! Disappearing messages: a chat-wide timer (room state `com.alwy.chat.room.disappearing`,
//! `{timer_ms, since, past?}`) after which each message sent from then on is deleted (redacted).
//!
//! - A message keeps the timer it was sent under: changing the timer, or turning it off
//!   (`timer_ms` 0), keeps the earlier ones in `past`, `[{timer_ms, since, until}]` oldest first.
//!   Without it, messages that had vanished came back. (Older AlwyChat versions ignore it.)
//! - The sender's device deletes its own messages. In room version 11+ the deletion is handed to
//!   the server right away as a delayed redaction (MSC4140), so it happens even if every phone
//!   is off (Synapse caps delays, often at 24 h). Older rooms reject a delayed redaction (its
//!   target must sit outside the content there), and longer timers exceed the cap: those wait in
//!   a queue that this app works through while it runs (kept across restarts).
//! - Every AlwyChat hides an expired message at once, deleted or not yet (other apps' messages
//!   never are): the UI in the chat, its list, pins and previews (`subscribe_timers`), the
//!   search index by forgetting its text ([`Timers::periods`]). They go by the timers remembered
//!   from the server ([`known`]), learned once per chat ([`learn`]).

use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};

use matrix_sdk::{
    Client, Room,
    ruma::{
        MilliSecondsSinceUnixEpoch, OwnedEventId, OwnedRoomId, TransactionId,
        api::client::delayed_events::{DelayParameters, delayed_message_event},
        events::{AnyMessageLikeEventContent, AnySyncTimelineEvent, MessageLikeEventType},
        serde::Raw,
    },
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tracing::{info, warn};

use crate::{Result, names::DISAPPEARING};

/// Longest delay we ask the server for (Synapse's `max_delay`, often 24 h).
const SERVER_MAX_DELAY: Duration = Duration::from_secs(24 * 3600);
const REASON: &str = "Disappearing message";

/// A chat's timer: messages sent since `since` (ms) disappear `timer_ms` after being sent.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Disappearing {
    pub timer_ms: u64,
    pub since: u64,
}

/// An earlier timer: messages sent from `since` until `until` (ms, not included) keep it.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct PastTimer {
    pub timer_ms: u64,
    pub since: u64,
    pub until: u64,
}

/// Earlier timers remembered; the oldest go first.
const MAX_PAST: usize = 50;

/// A chat's timers, now and before.
#[derive(Debug, Clone, Default, PartialEq)]
pub(crate) struct Timers {
    pub current: Option<Disappearing>,
    pub past: Vec<PastTimer>,
}

impl Timers {
    /// From the room state event. Read piece by piece: anyone's app may have written it, and an
    /// odd entry mustn't bring the others' messages back.
    fn read(content: &serde_json::Value) -> Self {
        let current = serde_json::from_value::<Disappearing>(content.clone())
            .ok()
            .filter(|d| d.timer_ms > 0);
        let past = content
            .get("past")
            .and_then(|p| p.as_array())
            .into_iter()
            .flatten()
            .filter_map(|p| serde_json::from_value(p.clone()).ok())
            .collect();
        Self {
            current,
            past: tidy(past),
        }
    }

    /// The timer changed (or turned off) at `now`: the one in force becomes a past one.
    fn change(&self, timer_ms: Option<u64>, now: u64) -> Self {
        let mut past = self.past.clone();
        if let Some(d) = self.current {
            past.push(PastTimer {
                timer_ms: d.timer_ms,
                since: d.since,
                until: now,
            });
        }
        Self {
            current: timer_ms.filter(|t| *t > 0).map(|timer_ms| Disappearing {
                timer_ms,
                since: now,
            }),
            past: tidy(past),
        }
    }

    fn content(&self) -> serde_json::Value {
        let mut content = match self.current {
            Some(d) => json!({ "timer_ms": d.timer_ms, "since": d.since }),
            None if self.past.is_empty() => return json!({}),
            None => json!({ "timer_ms": 0 }),
        };
        if !self.past.is_empty() {
            content["past"] = json!(self.past);
        }
        content
    }

    /// When a message sent at `sent` (ms) disappears; None: it stays. (The same rule as the UI's
    /// `vanishesAt` in lib/disappearing.ts.)
    pub(crate) fn vanishes_at(&self, sent: u64) -> Option<u64> {
        self.periods()
            .find(|p| sent >= p.since && sent < p.until)
            .map(|p| sent.saturating_add(p.timer_ms))
    }

    pub(crate) fn expired(&self, sent: u64, now: u64) -> bool {
        self.vanishes_at(sent).is_some_and(|at| at <= now)
    }

    /// Every timer with the time it covers, newest first, without overlaps (the current one has
    /// no end).
    pub(crate) fn periods(&self) -> impl Iterator<Item = PastTimer> {
        let current = self.current.map(|d| PastTimer {
            timer_ms: d.timer_ms,
            since: d.since,
            until: u64::MAX,
        });
        let end = current.map_or(u64::MAX, |c| c.since);
        let past = self.past.iter().rev().map(move |p| PastTimer {
            until: p.until.min(end),
            ..*p
        });
        current.into_iter().chain(past)
    }

    fn is_empty(&self) -> bool {
        self.current.is_none() && self.past.is_empty()
    }
}

/// The timers of `room_id` as last heard from the server, without asking it. None: never asked.
pub(crate) fn known(room_id: &str) -> Option<Timers> {
    crate::offline::known_state(room_id, DISAPPEARING).map(|content| Timers::read(&content))
}

/// The chats known to have timers.
pub(crate) fn all_known() -> HashMap<String, Timers> {
    crate::offline::known_states(DISAPPEARING)
        .into_iter()
        .map(|(room, content)| (room, Timers::read(&content)))
        .filter(|(_, timers)| !timers.is_empty())
        .collect()
}

/// Whether a message sent at `sent` (ms) in `room_id` has disappeared.
pub(crate) fn gone(room_id: &str, sent: u64) -> bool {
    known(room_id).is_some_and(|t| t.expired(sent, now_ms()))
}

/// Bumped when a chat's remembered timers change.
static CHANGES: std::sync::LazyLock<tokio::sync::watch::Sender<u64>> =
    std::sync::LazyLock::new(|| tokio::sync::watch::channel(0).0);

/// Called by `offline` when what it remembers of a chat's timers changes.
pub(crate) fn note_change() {
    CHANGES.send_modify(|n| *n += 1);
}

/// Resolves when some chat's timers changed, or after `at_most`.
pub(crate) async fn changed_or(changes: &mut tokio::sync::watch::Receiver<u64>, at_most: Duration) {
    let changed = std::pin::pin!(changes.changed());
    let late = std::pin::pin!(crate::rt::sleep(at_most));
    futures_util::future::select(changed, late).await;
}

pub(crate) fn changes() -> tokio::sync::watch::Receiver<u64> {
    CHANGES.subscribe()
}

/// Between two chats asked about their timer.
const LEARN_PAUSE: Duration = Duration::from_millis(400);

/// Ask the server once for the timer of each chat never opened on this device: the sync doesn't
/// send this kind of state on its own, so its messages couldn't be hidden from the list or the
/// search. The answer is kept (also "none"), and changes come with the sync: one small request
/// per chat, ever, most recent chats first.
pub(crate) async fn learn(client: Client) {
    let mut asked = HashSet::new();
    crate::rt::sleep(Duration::from_secs(4)).await;
    loop {
        let mut rooms = client.joined_rooms();
        rooms.retain(|r| {
            !r.is_space() && !asked.contains(r.room_id()) && known(r.room_id().as_str()).is_none()
        });
        rooms.sort_by_key(|r| std::cmp::Reverse(r.recency_stamp().map(u64::from)));
        for room in rooms {
            if !crate::offline::online() || crate::offline::slowed_down() {
                break;
            }
            // Refused (left meanwhile…): not again in this run.
            match read(&room).await {
                Err(e) if crate::offline::is_network(&e) => break,
                _ => asked.insert(room.room_id().to_owned()),
            };
            crate::rt::sleep(LEARN_PAUSE).await;
        }
        // Chats joined meanwhile, or what the connection interrupted.
        crate::rt::sleep(Duration::from_secs(120)).await;
    }
}

/// A chat's timers for the UI (the same fields as in its style).
#[derive(Debug, Clone, Serialize)]
pub struct ChatTimers {
    pub disappearing: Option<Disappearing>,
    pub disappearing_past: Vec<PastTimer>,
}

/// Past timers oldest first, without overlaps (devices' clocks differ: the later one counts),
/// the same timer set again straight away as one, and not more than [`MAX_PAST`].
fn tidy(mut past: Vec<PastTimer>) -> Vec<PastTimer> {
    past.sort_by_key(|p| p.since);
    let mut out: Vec<PastTimer> = Vec::new();
    for p in past {
        if p.timer_ms == 0 || p.until <= p.since {
            continue;
        }
        if let Some(last) = out.last_mut()
            && last.until >= p.since
        {
            if last.timer_ms == p.timer_ms {
                last.until = last.until.max(p.until);
                continue;
            }
            last.until = p.since;
            if last.until <= last.since {
                out.pop();
            }
        }
        out.push(p);
    }
    let extra = out.len().saturating_sub(MAX_PAST);
    out.drain(..extra);
    out
}

fn now_ms() -> u64 {
    MilliSecondsSinceUnixEpoch::now().get().into()
}

/// The chat's timer, if one is on, and the earlier ones. Kept nowhere here: `offline::read_state` remembers it and
/// follows our own changes and everyone else's (a copy kept for a minute missed the messages
/// sent right after turning the timer on, and went on deleting right after turning it off).
pub(crate) async fn read(room: &Room) -> Result<Timers> {
    Ok(crate::offline::read_state(room, DISAPPEARING, "")
        .await?
        .map(|content| Timers::read(&content))
        .unwrap_or_default())
}

/// Room version 11 or later: a delayed redaction works there.
fn takes_delayed_redactions(room: &Room) -> bool {
    room.version()
        .and_then(|v| v.as_str().parse::<u32>().ok())
        .is_some_and(|v| v >= 11)
}

/// One of our messages to delete at `at` (ms).
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Pending {
    room: OwnedRoomId,
    event: OwnedEventId,
    at: u64,
}

struct Queue {
    path: PathBuf,
    items: Mutex<Vec<Pending>>,
    /// Woken when something earlier than the current wait is added.
    changed: tokio::sync::Notify,
}

impl Queue {
    fn save(&self) {
        let items = self.items.lock().unwrap().clone();
        let path = self.path.clone();
        crate::rt::spawn(async move {
            match serde_json::to_vec(&items) {
                Ok(bytes) => {
                    if let Err(e) = crate::files::write(&path, bytes).await {
                        warn!("disappearing queue: {e}");
                    }
                }
                Err(e) => warn!("disappearing queue: {e}"),
            }
        });
    }
}

/// Watch our own new messages in chats with a timer, and work through the deletion queue
/// (`path`: where it's kept). Called once per signed-in client.
pub(crate) fn install(client: &Client, path: PathBuf) -> crate::rt::AbortHandle {
    let items: Vec<Pending> = crate::files::read_now(&path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default();
    let queue = Arc::new(Queue {
        path,
        items: Mutex::new(items),
        changed: tokio::sync::Notify::new(),
    });

    let watched = queue.clone();
    client.add_event_handler(move |event: Raw<AnySyncTimelineEvent>, room: Room| {
        let queue = watched.clone();
        async move { schedule(&queue, &event, &room).await }
    });

    let worker = queue.clone();
    let client = client.clone();
    crate::rt::spawn(async move { work(worker, client).await }).abort_handle()
}

/// Message types that disappear (not reactions, edits' targets stay with their message).
pub(crate) fn disappears(kind: &str) -> bool {
    matches!(
        kind,
        "m.room.message" | "m.sticker" | "org.matrix.msc3381.poll.start" | "m.poll.start"
    )
}

async fn schedule(queue: &Queue, event: &Raw<AnySyncTimelineEvent>, room: &Room) {
    // Only messages sent by this device (the server tells only the sender their transaction
    // ID): our other devices handle their own.
    let mine = event
        .get_field::<String>("sender")
        .ok()
        .flatten()
        .is_some_and(|s| s == room.own_user_id().as_str());
    let sent_here = event
        .get_field::<serde_json::Value>("unsigned")
        .ok()
        .flatten()
        .is_some_and(|u| u.get("transaction_id").is_some());
    let kind = event
        .get_field::<String>("type")
        .ok()
        .flatten()
        .unwrap_or_default();
    if !mine || !sent_here || !disappears(&kind) {
        return;
    }
    let timers = match read(room).await {
        Ok(timers) => timers,
        Err(e) => return warn!("disappearing timer unknown, {:?} kept: {e}", room.room_id()),
    };
    let (Some(id), Some(ts)) = (
        event.get_field::<OwnedEventId>("event_id").ok().flatten(),
        event.get_field::<u64>("origin_server_ts").ok().flatten(),
    ) else {
        return;
    };
    // (The timer it was sent under, even if it was changed right after.)
    let Some(at) = timers.vanishes_at(ts) else {
        return;
    };
    let wait = at.saturating_sub(now_ms());
    if takes_delayed_redactions(room) && wait <= SERVER_MAX_DELAY.as_millis() as u64 {
        match delayed_redaction(room, &id, Duration::from_millis(wait)).await {
            Ok(()) => return,
            Err(e) => warn!("server won't delete {id} later, this app will: {e}"),
        }
    }
    queue.items.lock().unwrap().push(Pending {
        room: room.room_id().to_owned(),
        event: id,
        at,
    });
    queue.save();
    queue.changed.notify_one();
}

async fn delayed_redaction(room: &Room, event: &OwnedEventId, after: Duration) -> Result<()> {
    let content = json!({ "redacts": event, "reason": REASON });
    let request = delayed_message_event::unstable::Request::new_raw(
        room.room_id().to_owned(),
        TransactionId::new(),
        MessageLikeEventType::from("m.room.redaction"),
        DelayParameters::Timeout { timeout: after },
        Raw::new(&content)?.cast_unchecked::<AnyMessageLikeEventContent>(),
    );
    room.client().send(request).await?;
    Ok(())
}

/// Delete what's due, then sleep until the next one (or a new one arrives).
async fn work(queue: Arc<Queue>, client: Client) {
    loop {
        let now = now_ms();
        let due: Vec<Pending> = {
            let mut items = queue.items.lock().unwrap();
            let (due, later): (Vec<_>, Vec<_>) = items.drain(..).partition(|p| p.at <= now);
            *items = later;
            due
        };
        if !due.is_empty() {
            let mut retry = Vec::new();
            for p in due {
                let Some(room) = client.get_room(&p.room) else {
                    continue;
                };
                match room.redact(&p.event, Some(REASON), None).await {
                    Ok(_) => info!("disappeared: {}", p.event),
                    // Offline: try again later; gone or not allowed: drop it.
                    Err(e) if is_network(&e) => retry.push(Pending {
                        at: now + 60_000,
                        ..p
                    }),
                    Err(e) => warn!("couldn't delete {}: {e}", p.event),
                }
            }
            queue.items.lock().unwrap().extend(retry);
            queue.save();
        }
        let next = queue.items.lock().unwrap().iter().map(|p| p.at).min();
        let wait = next
            .map(|at| at.saturating_sub(now_ms()).min(60_000))
            .unwrap_or(60_000);
        let sleep = crate::rt::sleep(Duration::from_millis(wait.max(500)));
        let woken = queue.changed.notified();
        futures_util::pin_mut!(sleep, woken);
        futures_util::future::select(sleep, woken).await;
    }
}

fn is_network(e: &matrix_sdk::HttpError) -> bool {
    e.client_api_error_kind().is_none()
}

impl crate::Core {
    /// Turn the chat's timer on (`timer_ms`) or off (`None`), for everyone in it, from now on:
    /// messages already sent keep the timer they had.
    pub async fn set_disappearing(&self, room_id: &str, timer_ms: Option<u64>) -> Result<()> {
        let room = self.room(room_id)?;
        let timer_ms = timer_ms.filter(|t| *t > 0);
        // Not guessed if it can't be read: that would forget the earlier timers.
        let timers = read(&room).await?;
        if timers.current.map(|d| d.timer_ms) == timer_ms {
            return Ok(());
        }
        let content = timers.change(timer_ms, now_ms()).content();
        crate::offline::write_state(&room, DISAPPEARING, "", content).await?;
        Ok(())
    }

    /// Every chat's timers (only chats that have or had one), now and whenever they change: the
    /// UI hides expired messages outside their chat with them. Replaces the previous
    /// subscription.
    pub fn subscribe_timers(
        &self,
        sink: impl Fn(HashMap<String, ChatTimers>) + Send + Sync + 'static,
    ) -> Result<()> {
        let mut changes = changes();
        let task = crate::rt::spawn(async move {
            loop {
                sink(
                    all_known()
                        .into_iter()
                        .map(|(room, t)| {
                            let timers = ChatTimers {
                                disappearing: t.current,
                                disappearing_past: t.past,
                            };
                            (room, timers)
                        })
                        .collect(),
                );
                if changes.changed().await.is_err() {
                    return;
                }
            }
        });
        self.with_active(|a| {
            if let Some(old) = a.timers_task.replace(task.abort_handle()) {
                old.abort();
            }
        })
    }

    /// Whether the server deletes this chat's messages on time (room version 11+), or this app.
    pub fn disappearing_by_server(&self, room_id: &str) -> Result<bool> {
        Ok(takes_delayed_redactions(&self.room(room_id)?))
    }
}

#[cfg(test)]
mod tests {
    use super::{Disappearing, MAX_PAST, PastTimer, Timers, tidy};
    use serde_json::json;

    const MIN: u64 = 60_000;

    fn past(timer_ms: u64, since: u64, until: u64) -> PastTimer {
        PastTimer {
            timer_ms,
            since,
            until,
        }
    }

    /// The bug this is for: five minutes, then a week, then off. What vanished stays gone.
    #[test]
    fn a_message_keeps_the_timer_it_was_sent_under() {
        let t = 1_800_000_000_000;
        let five = Timers::default().change(Some(5 * MIN), t);
        assert_eq!(five.vanishes_at(t - 1), None);
        assert_eq!(five.vanishes_at(t + 10), Some(t + 10 + 5 * MIN));

        let week = 7 * 24 * 60 * MIN;
        let longer = five.change(Some(week), t + 60 * MIN);
        assert_eq!(longer.vanishes_at(t - 1), None);
        assert_eq!(longer.vanishes_at(t + 10), Some(t + 10 + 5 * MIN));
        let later = t + 60 * MIN;
        assert_eq!(longer.vanishes_at(later), Some(later + week));

        let off = longer.change(None, t + 120 * MIN);
        assert_eq!(off.current, None);
        assert_eq!(off.vanishes_at(t + 10), Some(t + 10 + 5 * MIN));
        assert_eq!(off.vanishes_at(later), Some(later + week));
        assert_eq!(off.vanishes_at(t + 120 * MIN), None);

        // On again: the time in between stays without a timer.
        let on = off.change(Some(MIN), t + 200 * MIN);
        assert_eq!(on.vanishes_at(t + 150 * MIN), None);
        assert_eq!(on.vanishes_at(t + 10), Some(t + 10 + 5 * MIN));

        // Through the room state and back.
        for timers in [&five, &longer, &off, &on] {
            assert_eq!(Timers::read(&timers.content()), *timers);
        }
    }

    /// AlwyChat before `past` existed reads `{timer_ms, since}`, with both or nothing.
    #[test]
    fn older_versions_still_read_the_event() {
        let on = Timers::default()
            .change(Some(MIN), 1)
            .change(Some(2 * MIN), 5);
        let old: Disappearing = serde_json::from_value(on.content()).unwrap();
        assert_eq!((old.timer_ms, old.since), (2 * MIN, 5));
        // Off: not a timer to them.
        let off = on.change(None, 9).content();
        assert!(serde_json::from_value::<Disappearing>(off).is_err());
        // Never used: nothing to keep.
        assert_eq!(Timers::default().content(), json!({}));
        // And we read what they write.
        assert_eq!(
            Timers::read(&json!({ "timer_ms": MIN, "since": 3 })).vanishes_at(4),
            Some(4 + MIN)
        );
        assert_eq!(Timers::read(&json!({})), Timers::default());
    }

    /// What the search index and the list go by.
    #[test]
    fn periods_cover_each_moment_once() {
        let timers = Timers::read(&json!({ "timer_ms": 5, "since": 200, "past": [
            { "timer_ms": 7, "since": 50, "until": 90 },
            { "timer_ms": 9, "since": 100, "until": 250 }
        ] }));
        let periods: Vec<_> = timers.periods().collect();
        assert_eq!(
            periods,
            [past(5, 200, u64::MAX), past(9, 100, 200), past(7, 50, 90)]
        );
        assert!(timers.expired(60, 67) && !timers.expired(60, 66));
        // No timer then.
        assert!(!timers.expired(95, u64::MAX) && !timers.expired(10, u64::MAX));
    }

    #[test]
    fn past_timers_are_tidied() {
        // Overlaps: same timer joined, else the later one counts. Empty ones go.
        assert_eq!(
            tidy(vec![
                past(5, 100, 200),
                past(5, 0, 100),
                past(9, 150, 300),
                past(7, 400, 400),
                past(0, 500, 600),
            ]),
            [past(5, 0, 150), past(9, 150, 300)]
        );
        let many = (0..80).map(|i| past(5, i * 10, i * 10 + 5)).collect();
        let kept = tidy(many);
        assert_eq!(kept.len(), MAX_PAST);
        assert_eq!(kept.last(), Some(&past(5, 790, 795)));
        // One odd entry doesn't lose the others.
        let read = Timers::read(&json!({ "past": [
            { "timer_ms": "x" }, 3, { "timer_ms": 5, "since": 1, "until": 9 }
        ] }));
        assert_eq!(read.past, [past(5, 1, 9)]);
    }

    #[test]
    fn what_disappears() {
        assert!(super::disappears("m.room.message"));
        assert!(super::disappears("m.sticker"));
        assert!(!super::disappears("m.reaction"));
        assert!(!super::disappears("m.room.redaction"));
    }
}
