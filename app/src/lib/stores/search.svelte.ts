import { timers } from "./timers.svelte";
import { searchMessages, searchStatus, type KindFilter, type SearchHit, type SearchStatus } from "$lib/backend";

/** Results come this long after the last keystroke. */
const DEBOUNCE_MS = 180;
/** While older history is being indexed, results are refreshed this often. */
const REFRESH_MS = 4_000;
const PAGE = 40;

/** One message search (all chats, or one): typing, filters, paging. */
export class MessageSearch {
  query = $state("");
  kind = $state<KindFilter | null>(null);
  #found = $state<SearchHit[]>([]);
  /** Results, without a message that disappears while they're on screen. */
  hits = $derived(this.#found.filter((h) => !timers.gone(h.room_id, h.timestamp)));
  loading = $state(false);
  /** No more results to page through. */
  done = $state(false);
  status = $state<SearchStatus | null>(null);
  error = $state<string | null>(null);

  #roomId: string | null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #refresh: ReturnType<typeof setInterval> | undefined;
  #generation = 0;

  constructor(roomId: string | null = null) {
    this.#roomId = roomId;
  }

  get active() {
    return this.query.trim().length >= 2;
  }

  /** Call when `query` or `kind` changed. */
  changed() {
    clearTimeout(this.#timer);
    // Said from the first letter on: "No messages found" flashed before the search had started.
    this.loading = this.active;
    this.#timer = setTimeout(() => this.#run(), DEBOUNCE_MS);
  }

  async #run() {
    const generation = ++this.#generation;
    this.error = null;
    if (!this.active) {
      this.#found = [];
      this.done = true;
      this.loading = false;
      return;
    }
    this.loading = true;
    try {
      const hits = await searchMessages(this.query, { roomId: this.#roomId, kind: this.kind });
      if (generation !== this.#generation) return;
      this.#found = hits;
      this.done = hits.length < PAGE;
    } catch (e) {
      // Results of what was typed before would look like this search's.
      if (generation === this.#generation) (this.error = String(e)), (this.#found = []);
    } finally {
      if (generation === this.#generation) this.loading = false;
    }
    void this.#updateStatus();
  }

  /** The next page (older results). */
  async more() {
    if (this.done || this.loading || !this.#found.length) return;
    const generation = this.#generation;
    this.loading = true;
    try {
      const before = this.#found[this.#found.length - 1].timestamp;
      const hits = await searchMessages(this.query, { roomId: this.#roomId, kind: this.kind, before });
      if (generation !== this.#generation) return;
      const seen = new Set(this.#found.map((h) => h.event_id));
      this.#found.push(...hits.filter((h) => !seen.has(h.event_id)));
      this.done = hits.length < PAGE;
    } catch (e) {
      this.error = String(e);
    } finally {
      this.loading = false;
    }
  }

  async #updateStatus() {
    try {
      this.status = await searchStatus(this.#roomId);
    } catch {
      this.status = null;
    }
  }

  /** Keep the index status fresh, and results too while history is still arriving. */
  start() {
    // Started again after signing back in: one refresh loop, not one more each time.
    clearInterval(this.#refresh);
    void this.#updateStatus();
    this.#refresh = setInterval(async () => {
      if (document.hidden) return;
      const before = this.status?.messages ?? 0;
      await this.#updateStatus();
      const grew = (this.status?.messages ?? 0) > before;
      // Only the first page is refreshed: don't reshuffle what the user scrolled through.
      if (grew && this.active && this.#found.length <= PAGE && !this.loading) void this.#run();
    }, REFRESH_MS);
  }

  stop() {
    clearTimeout(this.#timer);
    clearInterval(this.#refresh);
  }
}
