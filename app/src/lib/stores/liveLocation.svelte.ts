// Our live location shares: follow the position while AlwyChat runs and send it to each chat
// (Element-compatible beacons), until the chosen time is up or "Stop".
import { isAndroid, locationNotification, onCallAction, startLiveLocation, stopLiveLocation, updateLiveLocation } from "$lib/backend";
import { chatList } from "./chatList.svelte";
import { locale, tr } from "$lib/i18n/index.svelte";
import { asList, stored } from "$lib/stored";
import { clockTime } from "$lib/format";

/** Don't send more often than this, unless we moved a lot. */
const MIN_INTERVAL_MS = 15_000;
const MIN_MOVE_M = 25;
const KEY = "alwychat.liveLocation";
/** A stop that failed is tried again this often. */
const RETRY_STOP_MS = 30_000;

/** "14:30", "tomorrow 14:30" or a date: when a share ends. */
export function untilTime(at: number) {
  const time = clockTime(at);
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(new Date(at)) - day(new Date())) / 86_400_000);
  return days === 0 ? time : days === 1 ? tr("tomorrow {time}", { time }) : `${new Date(at).toLocaleDateString(locale)} ${time}`;
}

type Share = {
  roomId: string;
  shareId: string;
  endsAt: number;
  /** "Stop" was tapped but the server hasn't confirmed: others still see it as live. */
  stopping?: boolean;
};

export const geoUri = (lat: number, lon: number, accuracy?: number | null) =>
  `geo:${lat.toFixed(6)},${lon.toFixed(6)}${accuracy ? `;u=${Math.round(accuracy)}` : ""}`;

function distance(a: GeolocationCoordinates, b: GeolocationCoordinates) {
  const r = 6_371_000;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.latitude * Math.PI) / 180) * Math.cos((b.latitude * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

class LiveLocation {
  shares = $state<Share[]>(asList<Share>(stored<unknown>(KEY, [])).filter((s) => s?.shareId && s.endsAt > Date.now()));
  /** The system no longer gives us the position: nothing new is sent. */
  denied = $state(false);
  /** Chats whose last "Stop" failed (tried again by itself). */
  stopFailed = $state<string[]>([]);
  #watch: number | null = null;
  #last: { at: number; coords: GeolocationCoordinates } | null = null;
  #ticker: ReturnType<typeof setInterval> | undefined;
  #stops = new Map<string, Promise<void>>();
  #lastRetry = 0;

  #listening = false;

  /** Resume shares still running from before a restart. */
  start() {
    if (!this.#listening) {
      this.#listening = true;
      // "Stop sharing" on the Android notification.
      if (isAndroid)
        void onCallAction((action) => {
          if (action === "stop_location") for (const s of this.shares) void this.stop(s.roomId);
        });
      // Back from the system's settings, where the location may have been allowed again.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.denied) this.resume();
      });
      window.addEventListener("online", () => this.#retryStops());
    }
    if (this.#active.length) this.#follow();
    this.#tick();
    this.#retryStops();
    this.#notify();
  }

  /** Shares we send positions to. */
  get #active() {
    return this.shares.filter((s) => !s.stopping);
  }

  /** Android: the ongoing notification says where we share and until when (it also keeps the
   * app following the position in the background); gone once nothing is shared. */
  #notify() {
    if (!isAndroid) return;
    const now = Date.now();
    const shares = this.#active.filter((s) => s.endsAt > now);
    if (!shares.length) return void locationNotification(false).catch(() => {});
    const names = shares.map((s) => chatList.rooms.find((r) => r.id === s.roomId)?.name ?? tr("a chat"));
    const endsAt = Math.max(...shares.map((s) => s.endsAt));
    const texts = {
      title: tr("Sharing your live location"),
      text: tr("With {names} · until {time}", { names: names.join(", "), time: untilTime(endsAt) }),
      stop: tr("Stop sharing"),
      channel: tr("Live location"),
    };
    locationNotification(true, texts, shares.length === 1 ? shares[0].roomId : null, endsAt).catch((e) => console.warn("location notification", e));
  }

  sharing(roomId: string) {
    return this.shares.find((s) => s.roomId === roomId) ?? null;
  }

  async share(roomId: string, durationMs: number, first: GeolocationCoordinates) {
    // A stop still on its way would end the new share: both write the same state.
    await this.#stops.get(roomId);
    const shareId = await startLiveLocation(roomId, durationMs, geoUri(first.latitude, first.longitude, first.accuracy));
    this.shares = [...this.shares.filter((s) => s.roomId !== roomId), { roomId, shareId, endsAt: Date.now() + durationMs }];
    this.stopFailed = this.stopFailed.filter((id) => id !== roomId);
    this.denied = false;
    this.#last = { at: Date.now(), coords: first };
    this.#save();
    this.#follow();
    this.#tick();
    this.#notify();
  }

  /** No more positions are sent at once; the share stays listed ("Stopping…") until the
   * server has ended it, as others see it live until then. */
  stop(roomId: string): Promise<void> {
    const running = this.#stops.get(roomId);
    if (running) return running;
    this.shares = this.shares.map((s) => (s.roomId === roomId ? { ...s, stopping: true } : s));
    this.#save();
    if (!this.#active.length) this.#unfollow();
    this.#notify();
    const done = stopLiveLocation(roomId)
      .then(() => {
        this.shares = this.shares.filter((s) => s.roomId !== roomId);
        this.stopFailed = this.stopFailed.filter((id) => id !== roomId);
        this.#save();
      })
      .catch((e) => {
        console.warn("stop live location", e);
        if (!this.stopFailed.includes(roomId)) this.stopFailed = [...this.stopFailed, roomId];
      })
      .finally(() => this.#stops.delete(roomId));
    this.#stops.set(roomId, done);
    return done;
  }

  #retryStops() {
    this.#lastRetry = Date.now();
    for (const s of this.shares) if (s.stopping) void this.stop(s.roomId);
  }

  /** Follow the position again (after access was refused). */
  resume() {
    this.#unfollow();
    this.denied = false;
    if (this.#active.length) this.#follow();
  }

  #save() {
    localStorage.setItem(KEY, JSON.stringify(this.shares));
  }

  /** While anything is listed: shares end on time, failed stops are tried again. */
  #tick() {
    clearInterval(this.#ticker);
    if (!this.shares.length) return;
    this.#ticker = setInterval(() => {
      const now = Date.now();
      // Over, and everyone sees it's over (its end time is part of the share).
      const over = this.shares.filter((s) => s.endsAt <= now);
      if (over.length) {
        for (const s of over) void this.stop(s.roomId);
        this.shares = this.shares.filter((s) => s.endsAt > now);
        this.#save();
        if (!this.#active.length) this.#unfollow();
        this.#notify();
      }
      if (now - this.#lastRetry > RETRY_STOP_MS) this.#retryStops();
      if (!this.shares.length) clearInterval(this.#ticker);
    }, 10_000);
  }

  #follow() {
    if (this.#watch !== null || !navigator.geolocation) return;
    this.#watch = navigator.geolocation.watchPosition(
      (pos) => void this.#moved(pos.coords),
      // Others ("unavailable", a timeout) come and go by themselves.
      (e) => (e.code === e.PERMISSION_DENIED ? (this.denied = true) : console.warn("live location", e.message)),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
  }

  #unfollow() {
    if (this.#watch !== null) navigator.geolocation.clearWatch(this.#watch);
    this.#watch = null;
  }

  async #moved(coords: GeolocationCoordinates) {
    this.denied = false;
    const now = Date.now();
    const last = this.#last;
    if (last && now - last.at < MIN_INTERVAL_MS && distance(last.coords, coords) < MIN_MOVE_M) return;
    this.#last = { at: now, coords };
    const uri = geoUri(coords.latitude, coords.longitude, coords.accuracy);
    for (const s of this.#active) {
      if (s.endsAt > now) await updateLiveLocation(s.roomId, s.shareId, uri).catch((e) => console.warn("live location", e));
    }
  }
}

export const liveLocation = new LiveLocation();
