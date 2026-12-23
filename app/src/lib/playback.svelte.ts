// Sounds and videos of messages: only one plays at a time, the speed of voice messages is
// remembered, and so is how far each one was listened to. Sounds play here rather than in their
// bubble: scrolling away removes the bubble, and an iPhone lets a sound start by itself (the
// next voice message) only in a player the person already started once.
import { playableUrl } from "$lib/media";
import { asList, stored } from "$lib/stored";
import { SvelteMap } from "svelte/reactivity";

/** Whatever plays: a <video>, or the sound below (its `pause` also cancels a slow start). */
interface Player {
  pause: () => void;
}
let current: Player | null = null;

/** `player` was chosen: the one before it stops. */
export function claim(player: Player) {
  if (current !== player) current?.pause();
  current = player;
}
/** The microphone is about to listen: nothing plays meanwhile. */
export const quiet = () => current?.pause();

export const SPEEDS = [1, 1.5, 2];
const SPEED_KEY = "alwychat.voiceSpeed";

class VoiceSpeed {
  #value = $state(Math.max(0, SPEEDS.indexOf(stored(SPEED_KEY, 1))));

  /** The speed of every voice message (audio files keep their own). */
  get value() {
    return SPEEDS[this.#value];
  }
  next() {
    this.#value = (this.#value + 1) % SPEEDS.length;
    localStorage.setItem(SPEED_KEY, String(this.value));
  }
}
const voiceSpeed = new VoiceSpeed();

/** Voice messages already listened to on this device, oldest first. */
class Played {
  static #KEY = "alwychat.playedVoices";
  static #MAX = 1000;
  #ids = new Set<string>(asList<string>(stored<unknown>(Played.#KEY, [])));

  has(id: string) {
    return this.#ids.has(id);
  }
  add(id: string) {
    if (this.#ids.has(id)) return;
    this.#ids.add(id);
    const kept = [...this.#ids].slice(-Played.#MAX);
    this.#ids = new Set(kept);
    try {
      localStorage.setItem(Played.#KEY, JSON.stringify(kept));
    } catch {
      // Full storage: known until the app closes.
    }
  }
  /** Signed out: nothing of the account stays. */
  forget() {
    this.#ids.clear();
    localStorage.removeItem(Played.#KEY);
  }
}
export const played = new Played();

/** A voice message, an audio file, or a recording not sent yet. */
export interface Track {
  /** The message's ID. */
  key: string;
  source: string | Blob;
  durationMs: number | null;
  /** Who's talking, or the file's name. */
  title: string;
  voice: boolean;
  /** The chat (or thread) it's in: leaving it stops the sound. */
  place: string | null;
}

class Playback {
  track = $state.raw<Track | null>(null);
  paused = $state(true);
  /** Asked to play, not playing yet (downloading, buffering). */
  busy = $state(false);
  failed = $state(false);
  /** Seconds. */
  current = $state(0);
  #length = $state(0);
  /** Where to start (share of the length), chosen before the sound was loaded: a message without
   * its duration only learns it from the file. */
  #startAt = $state<number | null>(null);
  /** Seconds listened to, per message (this run): leaving the chat stops the sound, coming back
   * picks it up there. */
  positions = new SvelteMap<string, number>();
  #songSpeeds = new SvelteMap<string, number>();

  #audio: HTMLAudioElement | null = null;
  /** The address given to the player; null = nothing loaded. */
  #src: string | null = null;
  #loading = false;
  /** Each start: a slow one that isn't the latest any more gives up. */
  #asked = 0;
  /** The chats on screen, and what plays after a message there. */
  #hosts = new Map<string, (key: string) => Track | null>();

  // The duration sent with the message first: recorded files can carry a wrong one (WebKitGTK).
  total = $derived(this.track?.durationMs ? this.track.durationMs / 1000 : this.#length);
  progress = $derived(this.#startAt ?? (this.total ? Math.min(1, this.current / this.total) : 0));

  /** A chat on screen; `next` = what follows a message by itself. Returns the cleanup. */
  host(place: string, next: (key: string) => Track | null) {
    this.#hosts.set(place, next);
    return () => {
      if (this.#hosts.get(place) === next) this.#hosts.delete(place);
      if (this.track?.place === place) this.stop();
    };
  }
  /** A player of this sound left the screen: without its chat there, the sound stops too. */
  left(key: string) {
    const t = this.track;
    if (t?.key === key && (typeof t.source !== "string" || !t.place || !this.#hosts.has(t.place))) this.stop();
  }

  /** Play or pause; `from` = where to start (share of the length). */
  toggle(track: Track, from: number | null = null) {
    if (this.track?.key === track.key) {
      // Tapped again while it loads: never mind.
      if (this.busy || !this.paused) return this.pause();
    } else this.#take(track);
    if (from !== null) this.#startAt = from;
    void this.#play();
  }

  pause() {
    this.#asked++;
    this.busy = this.#loading = false;
    this.#audio?.pause();
  }

  /** Put away; it goes on from there next time. */
  stop() {
    const t = this.track;
    if (!t) return;
    if (this.current > 0.5) this.positions.set(t.key, this.current);
    else this.positions.delete(t.key);
    this.#close();
  }

  /** To a share of the sound (0–1). */
  seek(ratio: number) {
    const len = this.#seekable();
    if (this.#src && this.#audio?.readyState && len) {
      this.#startAt = null;
      this.current = ratio * len;
      this.#audio.currentTime = this.current;
    } else this.#startAt = ratio;
  }

  speed(track: Pick<Track, "key" | "voice">) {
    return track.voice ? voiceSpeed.value : (this.#songSpeeds.get(track.key) ?? 1);
  }
  nextSpeed(track: Pick<Track, "key" | "voice">) {
    // Voice messages share one speed, remembered; a song starts at its own.
    if (track.voice) voiceSpeed.next();
    else this.#songSpeeds.set(track.key, SPEEDS[(SPEEDS.indexOf(this.speed(track)) + 1) % SPEEDS.length]);
    if (this.track && this.#audio) this.#audio.playbackRate = this.speed(this.track);
  }

  /** A message just sent gets its real ID. */
  renamed(was: string, now: string) {
    if (this.track?.key === was) this.track = { ...this.track, key: now };
  }

  #close() {
    this.pause();
    if (this.#src && typeof this.track?.source !== "string") URL.revokeObjectURL(this.#src);
    this.#src = null;
    this.track = null;
    this.paused = true;
    this.failed = false;
    this.current = this.#length = 0;
    this.#startAt = null;
  }

  #take(track: Track) {
    this.stop();
    this.track = track;
    this.current = this.positions.get(track.key) ?? 0;
  }

  async #play() {
    const track = this.track!;
    claim(this);
    this.failed = false;
    this.busy = this.#loading = true;
    const mine = ++this.#asked;
    const audio = (this.#audio ??= this.#create());
    if (!this.#src) {
      const src = await (typeof track.source === "string" ? playableUrl(track.source) : Promise.resolve(URL.createObjectURL(track.source))).catch(() => null);
      // Cancelled, or another one was chosen meanwhile.
      if (mine !== this.#asked) return;
      if (!src) return this.#fail();
      this.#src = audio.src = src;
    }
    audio.playbackRate = this.speed(track);
    this.#loading = false;
    audio.play().catch((e) => {
      if (mine !== this.#asked) return;
      // Paused meanwhile: not a failure.
      if (e?.name === "AbortError") this.busy = false;
      else this.#fail();
    });
  }

  #fail() {
    this.failed = true;
    this.busy = this.#loading = false;
    this.paused = true;
    // The next tap starts over.
    this.#src = null;
  }

  /** The sound's length in seconds once loaded, even when the file doesn't state it (a
   * streamed WebM/Ogg says Infinity): then as far as it can be sought. 0 = unknown yet. */
  #seekable() {
    if (this.total && Number.isFinite(this.total)) return this.total;
    const s = this.#audio?.seekable;
    return s && s.length ? s.end(s.length - 1) : 0;
  }

  /** (Events come a moment late, maybe for the sound before: each checks what's true now.) */
  #create() {
    const audio = new Audio();
    audio.preload = "auto";
    const learnLength = () => {
      if (this.#src && Number.isFinite(audio.duration)) this.#length = audio.duration;
    };
    audio.onplaying = () => {
      if (audio.paused || !this.track) return;
      this.paused = this.busy = false;
      if (this.track.voice && typeof this.track.source === "string") played.add(this.track.key);
    };
    audio.onpause = () => {
      if (!audio.paused) return;
      this.paused = true;
      if (!this.#loading) this.busy = false;
    };
    audio.ontimeupdate = () => {
      if (this.#src && audio.readyState && !audio.ended) this.current = audio.currentTime;
    };
    audio.ondurationchange = learnLength;
    audio.onloadedmetadata = () => {
      if (!this.#src) return;
      learnLength();
      const len = this.#seekable();
      if (this.#startAt !== null) {
        if (len) this.current = this.#startAt * len;
        this.#startAt = null;
      }
      // Chosen on the waveform, or where it was left (not at the very end).
      if (this.current > 0 && (!len || this.current < len - 0.3)) audio.currentTime = this.current;
    };
    audio.onerror = () => {
      if (this.#src && audio.error) this.#fail();
    };
    audio.onended = () => {
      const done = this.track;
      if (!done || !audio.ended) return;
      this.current = 0;
      this.stop();
      const next = done.voice && done.place ? this.#hosts.get(done.place)?.(done.key) : null;
      if (!next) return;
      // From its start: it's one nobody listened to yet.
      this.positions.delete(next.key);
      this.toggle(next);
    };
    return audio;
  }
}
export const playback = new Playback();
