// What waits in each chat's message bar besides the text: photos and files, a recording, the
// message being answered, an unfinished poll. Kept here (in memory, one per chat and per
// thread) rather than in the view, which goes away or shows another chat meanwhile: nothing is
// lost by leaving a chat, and a failed send comes back to the chat it was written in.
import { discardPicked, isAndroid, saveBlob, type MentionInput, type MessageEntry, type Picked } from "$lib/backend";
import { tr } from "$lib/i18n/index.svelte";
import { friendlyError } from "$lib/errors";
import { pickedMediaUrl } from "$lib/media";
import { probeVideo, type VideoMeta } from "$lib/videoMeta";
import type { Recording } from "$lib/recorder.svelte";
import { drafts } from "./drafts.svelte";

/** An attachment waiting for Send: a browser File (computers) or a picked file (phones). */
export interface Pending {
  name: string;
  mime: string;
  /** The photo, to show it (null: not a photo). */
  url: string | null;
  file?: File;
  picked?: Picked;
  viewOnce?: boolean;
  /** Came from another app's Share. */
  shared?: boolean;
  /** Videos: their details, read once in the background and used again when sending. */
  probe?: Promise<VideoMeta | null>;
  /** Videos: a frame to show, and the length. */
  preview?: string;
  durationMs?: number | null;
  /** Android: a photo made here (camera, editor) being written where the core can read it. It
   *  already shows, and can be sent: sending waits for it. */
  saving?: Promise<unknown>;
  /** Taken out of the message bar for good. */
  gone?: boolean;
}
export type NewPending = Omit<Pending, "url" | "probe" | "preview" | "durationMs" | "saving" | "gone">;

export interface PollDraft {
  question: string;
  answers: string[];
  disclosed: boolean;
  multiple: boolean;
}

const revoke = (url: string | null | undefined) => url?.startsWith("blob:") && URL.revokeObjectURL(url);

function show(item: NewPending): Pending {
  const url = !item.mime.startsWith("image/") ? null : item.picked ? pickedMediaUrl(item.picked.path) : item.file ? URL.createObjectURL(item.file) : null;
  return { ...item, url };
}

/** The message bar of one chat (or thread). */
export class Composer {
  pending = $state<Pending[]>([]);
  replyTo = $state.raw<MessageEntry | null>(null);
  /** Recordings not sent yet (left halfway, or sending failed). */
  voices = $state.raw<Recording[]>([]);
  poll = $state<PollDraft | null>(null);
  /** Why something couldn't be sent. */
  error = $state<string | null>(null);
  /** How many sends are under way. */
  sending = $state(0);
  /** A video being made smaller: which one, how far (0–1), and how to stop it. */
  shrinking = $state<{ item: Pending; progress: number; abort: AbortController } | null>(null);
  shrinkError = $state<string | null>(null);
  /** Text and files put here by another app's Share: `before` is the draft without them. */
  shared = $state.raw<{ text: string; before: string } | null>(null);
  /** Text to put back in the field by the view showing this chat. */
  returned = $state<string | null>(null);
  /** A thread's draft (a chat's lives in `drafts`). */
  text = "";
  /** Mentions picked from the list for the draft. */
  picked: MentionInput[] = [];
  /** The view showing this chat now, if any. */
  view: object | null = null;

  constructor(
    /** What the send commands take: the chat's ID, or the thread's first message. */
    readonly id: string,
    readonly roomId: string,
  ) {}

  add(item: NewPending) {
    this.pending.push(show(item));
    this.#prepare(this.pending[this.pending.length - 1]);
  }

  #prepare(p: Pending) {
    void this.#look(p);
    // (A failure is said here; sending tries once more.)
    if (isAndroid && p.file && !p.picked)
      this.save(p).catch((e) => {
        if (this.pending.includes(p))
          this.error = tr("This couldn't be saved on the phone yet. Sending it tries again. ({e})", { e: friendlyError(e) });
      });
  }

  /** Android: `p`'s file, as the picked file the core sends (written once, waited for if under way). */
  async save(p: Pending): Promise<Picked> {
    if (p.saving) await p.saving.catch(() => {});
    if (p.picked) return p.picked;
    const writing = saveBlob(p.name, p.file!).then((picked) => {
      p.picked = { ...picked, name: p.name };
      // Removed meanwhile: nobody wants it.
      if (p.gone) void discardPicked(p.picked);
    });
    p.saving = writing;
    try {
      await writing;
    } finally {
      p.saving = undefined;
    }
    return p.picked!;
  }

  /** `old` changed (edited, made smaller). False if it's gone meanwhile. */
  replace(old: Pending, item: NewPending): boolean {
    const i = this.pending.indexOf(old);
    if (i < 0) {
      if (item.picked) void discardPicked(item.picked);
      return false;
    }
    this.pending[i] = show(item);
    this.#drop(old);
    this.#prepare(this.pending[i]);
    return true;
  }

  remove(p: Pending) {
    const i = this.pending.indexOf(p);
    if (i < 0) return;
    this.pending.splice(i, 1);
    if (this.shrinking?.item === p) this.shrinking.abort.abort();
    this.shrinkError = null;
    this.#drop(p);
  }

  /** Sent: its previews can go (its file is the core's to clean up). */
  release(p: Pending) {
    revoke(p.url);
    revoke(p.preview);
  }

  #drop(p: Pending) {
    p.gone = true;
    this.release(p);
    if (p.picked) void discardPicked(p.picked);
  }

  /** A video shows one of its frames, like a photo. */
  async #look(p: Pending) {
    if (!p.mime.startsWith("video/")) return;
    const src = p.picked ? pickedMediaUrl(p.picked.path) : URL.createObjectURL(p.file!);
    p.probe = probeVideo(src).finally(() => revoke(src));
    const meta = await p.probe;
    if (!meta || !this.pending.includes(p)) return;
    p.durationMs = meta.duration_ms;
    if (meta.thumbnail) p.preview = URL.createObjectURL(meta.thumbnail);
  }

  /** Sending failed: the text and what it answered go back in this chat, wherever we are now
   * (before anything typed since). */
  putBack(text: string, reply: MessageEntry | null, picked: MentionInput[] = []) {
    this.replyTo ??= reply;
    if (!text) return;
    this.picked = [...picked, ...this.picked];
    const join = (now: string) => (now.trim() ? `${text}\n${now}` : text);
    if (this.view) this.returned = this.returned ? join(this.returned) : text;
    else if (this.id === this.roomId) drafts.set(this.roomId, join(drafts.get(this.roomId)?.text ?? ""), this.replyTo?.item_id ?? null);
    else this.text = join(this.text);
  }

  /** The draft, taken out to be sent while the chat may not be on screen. */
  takeText(): string {
    const text = this.id === this.roomId ? (drafts.get(this.roomId)?.text ?? "") : this.text;
    if (this.id === this.roomId) drafts.set(this.roomId, "", null);
    else this.text = "";
    return text.trim();
  }

  clear() {
    this.shrinking?.abort.abort();
    for (const p of this.pending) this.#drop(p);
    this.pending = [];
  }
}

class Composers {
  #all = new Map<string, Composer>();

  /** `id`: the chat, or the first message of a thread in `roomId`. */
  of(id: string, roomId: string): Composer {
    let c = this.#all.get(id);
    if (!c) this.#all.set(id, (c = new Composer(id, roomId)));
    return c;
  }

  #user: string | null = null;
  /** Whose chats these are. A session the server ended keeps what was waiting for the same
   * person signing in again; someone else never gets it. */
  belongTo(userId: string) {
    if (this.#user && this.#user !== userId) this.forget();
    this.#user = userId;
  }

  /** Signed out: nothing of the account stays. */
  forget() {
    for (const c of this.#all.values()) c.clear();
    this.#all.clear();
  }
}

export const composers = new Composers();
