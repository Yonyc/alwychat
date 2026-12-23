// Disappearing messages outside their chat: the list's previews, search results, shared media,
// pins, thread previews and what's kept for the next start. An expired one shows nothing of what
// it said there either, even if it's still on the server (other apps' messages are never deleted).
import { subscribeTimers, type ChatTimers } from "$lib/backend";
import { vanishesAt } from "$lib/disappearing";
import { stored } from "$lib/stored";

// Kept, so last time's list is already right before the core answers.
const KEY = "alwychat.timers";
/** How often the time is looked at (as in the open chat). */
const TICK_MS = 15_000;

class DisappearingTimers {
  rooms = $state.raw<Record<string, ChatTimers>>(stored(KEY, {}));
  /** Goes on only while a chat has (or had) a timer. */
  now = $state(Date.now());
  #tick: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.#run();
  }

  start() {
    void subscribeTimers((rooms) => {
      this.rooms = rooms;
      this.#run();
      try {
        localStorage.setItem(KEY, JSON.stringify(rooms));
      } catch {
        // Full or blocked storage: the next start waits for the core.
      }
    }).catch((e) => console.warn("timers", e));
  }

  #run() {
    this.now = Date.now();
    clearInterval(this.#tick);
    if (Object.keys(this.rooms).length) this.#tick = setInterval(() => (this.now = Date.now()), TICK_MS);
  }

  /** A message sent at `sentAt` in this chat has disappeared. */
  gone(roomId: string, sentAt: number | null | undefined): boolean {
    const timers = this.rooms[roomId];
    if (!timers || !sentAt) return false;
    const at = vanishesAt(timers, sentAt);
    return at !== null && at <= this.now;
  }

  /** Signed out: nothing of the account stays. */
  forget() {
    this.rooms = {};
    this.#run();
    localStorage.removeItem(KEY);
  }
}

export const timers = new DisappearingTimers();
