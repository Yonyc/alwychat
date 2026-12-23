<script lang="ts">
  import { hasTimer, vanishesAt } from "$lib/disappearing";
  import { inBody } from "$lib/layout";
  import { prefetch } from "$lib/cache";
  import { tr, trc, trn } from "$lib/i18n/index.svelte";
  import CallDock from "./CallDock.svelte";
  import FileSheet from "./FileSheet.svelte";
  import MessageActions, { type Actions } from "./MessageActions.svelte";
  import ChartBar from "@lucide/svelte/icons/chart-bar";
  import { lazy } from "$lib/lazy.svelte";
  import Pin from "@lucide/svelte/icons/pin";
  import PinOff from "@lucide/svelte/icons/pin-off";
  import List from "@lucide/svelte/icons/list";
  import Page from "./Page.svelte";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { nav } from "$lib/stores/nav.svelte";
  import Lock from "@lucide/svelte/icons/lock";
  import Phone from "@lucide/svelte/icons/phone";
  import Video from "@lucide/svelte/icons/video";
  import Maximize2 from "@lucide/svelte/icons/maximize-2";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import SendHorizontal from "@lucide/svelte/icons/send-horizontal";
  import Image from "@lucide/svelte/icons/image";
  import Paperclip from "@lucide/svelte/icons/paperclip";
  import Check from "@lucide/svelte/icons/check";
  import Mic from "@lucide/svelte/icons/mic";
  import Bold from "@lucide/svelte/icons/bold";
  import Camera from "@lucide/svelte/icons/camera";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import CirclePlus from "@lucide/svelte/icons/circle-plus";
  import Code from "@lucide/svelte/icons/code";
  import Italic from "@lucide/svelte/icons/italic";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListOrdered from "@lucide/svelte/icons/list-ordered";
  import MapPin from "@lucide/svelte/icons/map-pin";
  import SmilePlus from "@lucide/svelte/icons/smile-plus";
  import SquareCode from "@lucide/svelte/icons/square-code";
  import Strikethrough from "@lucide/svelte/icons/strikethrough";
  import TextQuote from "@lucide/svelte/icons/text-quote";
  import Type from "@lucide/svelte/icons/type";
  import X from "@lucide/svelte/icons/x";
  import TriangleAlert from "@lucide/svelte/icons/triangle-alert";
  import Reply from "@lucide/svelte/icons/reply";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import ForwardIcon from "@lucide/svelte/icons/forward";
  import Download from "@lucide/svelte/icons/download";
  import { SvelteSet } from "svelte/reactivity";
  import { viewOnce } from "$lib/stores/viewOnce.svelte";
  import Timer from "@lucide/svelte/icons/timer";
  import CountdownStrip from "./CountdownStrip.svelte";
  import CallBanner from "./CallBanner.svelte";
  import { emotes } from "$lib/stores/emotes.svelte";
  import Pencil from "@lucide/svelte/icons/pencil";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { personMenu } from "$lib/menus";
  import Eye from "@lucide/svelte/icons/eye";
  import FileIcon from "@lucide/svelte/icons/file";
  import Film from "@lucide/svelte/icons/film";
  import Play from "@lucide/svelte/icons/play";
  import Share2 from "@lucide/svelte/icons/share-2";
  import EmojiPicker from "./EmojiPicker.svelte";
  import { reactionChoices } from "$lib/stores/reactions.svelte";
  import { geoUri, liveLocation, untilTime } from "$lib/stores/liveLocation.svelte";
  import { tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { fade, fly } from "svelte/transition";
  import {
    chatMediaHd,
    roomDetails,
    deleteMessage,
    discardPicked,
    maxUploadSize,
    saveBlob,
    sendSticker,
    type Emote,
    editHistory,
    isAndroid,
    isBubble,
    isIOS,
    isTauri,
    keyboardShown,
    leaveBubble,
    touchKeyboard,
    setSecureScreen,
    takeKeyboardContent,
    editMessage,
    markRead,
    hasTitlebar,
    pickFiles,
    capture,
    sendLocation,
    sendFile,
    pinMessage,
    sendMessage,
    type MentionInput,
    sendPicked,
    sendVoice,
    setChatMediaHd,
    setTyping,
    systemStatus,
    toggleReaction,
    type MessageEntry,
    type Notice,
    type Reader,
    type Picked,
    type Revision,
    type RoomSummary,
    joinRoom,
  } from "$lib/backend";
  import { dayLabel, formatSize, messageStamp } from "$lib/format";
  import { chat } from "$lib/stores/chat.svelte";
  import { layouts } from "$lib/stores/layout.svelte";
  import { deletedPrefs } from "$lib/stores/deleted.svelte";
  import { friendlyError } from "$lib/errors";
  import { coreText } from "$lib/coreText";
  import { pullToClose } from "$lib/pullToClose";
  import { noticeText } from "$lib/notices";
  import { MessageSearch } from "$lib/stores/search.svelte";
  import { drafts } from "$lib/stores/drafts.svelte";
  import { prefs } from "$lib/stores/prefs.svelte";
  import { share } from "$lib/stores/share.svelte";
  import { composers, type Composer, type Pending } from "$lib/stores/composer.svelte";
  import { connection } from "$lib/stores/connection.svelte";
  import { sidePanels } from "$lib/stores/panel.svelte";
  import { appLock } from "$lib/stores/applock.svelte";
  import { playOnce, stopEffects } from "$lib/effects";
  import { encryption } from "$lib/stores/encryption.svelte";
  import Avatar from "./Avatar.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { blocked } from "$lib/stores/blocked.svelte";
  import MentionSuggestions from "./MentionSuggestions.svelte";
  import { MentionAutocomplete } from "$lib/mentions.svelte";
  import { eventMediaUrl, pickedMediaUrl } from "$lib/media";
  import { canShrinkVideo, shrinkVideo, ShrinkError } from "$lib/videoShrink";
  import { VoiceRecorder, type Recording } from "$lib/recorder.svelte";
  import { presence } from "$lib/stores/presence.svelte";
  import { profiles } from "$lib/stores/profiles.svelte";
  import { call } from "$lib/stores/call.svelte";
  import { DEFAULT_QUICK_REACTION } from "$lib/themes";
  import VoicePlayer from "./VoicePlayer.svelte";
  import Pause from "@lucide/svelte/icons/pause";
  import Square from "@lucide/svelte/icons/square";
  import { playback, played, quiet } from "$lib/playback.svelte";
  import TimelineStrip from "./TimelineStrip.svelte";
  import { runFileAction, saveToGallery } from "$lib/save";
  import { onBack as closeOnBack } from "$lib/back.svelte";
  import MessageBubble from "./MessageBubble.svelte";
  import ReadersSheet from "./ReadersSheet.svelte";
  import ChatView from "./ChatView.svelte";
  import { ThreadTimeline } from "$lib/stores/thread.svelte";

  let {
    room,
    onBack,
    thread = null,
  }: {
    room: RoomSummary;
    onBack: () => void;
    /** Show the thread started on this message instead of the chat. */
    thread?: string | null;
  } = $props();

  // The chat's timeline, or the thread's. Commands that take a room ID act on the thread
  // when given its root (`target`); room-wide ones (typing, pins, settings) keep `room.id`.
  const tl = untrack(() => (thread ? new ThreadTimeline(room.id, thread) : chat));
  const target = $derived(thread ?? room.id);
  $effect(() => () => {
    if (tl instanceof ThreadTimeline) tl.close();
  });

  // What waits in this chat's message bar (photos, a recording, the message answered…). Every
  // send takes it, and the chat it goes to, ONCE at the start: another chat may be open by the
  // time a photo is ready, and this view may be gone.
  const waiting = $derived(composers.of(target, room.id));
  const pending = $derived(waiting.pending);
  const replyTo = $derived(waiting.replyTo);
  const shrinking = $derived(waiting.shrinking);
  const shrinkError = $derived(waiting.shrinkError);

  /** It couldn't be sent: said above the message bar of its chat, and wherever we are now. */
  function notSent(box: Composer, name: string, e: unknown) {
    box.error = String(e);
    if (!box.view) contextMenu.flash(tr("Not sent to {name}: {e}", { name, e: friendlyError(e) }));
  }

  /** Upgraded chat: join its new version (if needed) and open it. */
  let movingOn = $state(false);
  let moveError = $state<string | null>(null);
  async function goToSuccessor() {
    const next = room.successor;
    if (!next) return;
    moveError = null;
    if (!chatList.rooms.some((r) => r.id === next && !r.is_invite)) {
      movingOn = true;
      // Servers that may know the new room: its own and this one's (room IDs before room
      // version 12 name the server that made them).
      const server = (id: string) => id.split(":").slice(1).join(":");
      const via = [...new Set([server(next), server(room.id)].filter(Boolean))];
      try {
        await joinRoom(next, via);
      } catch (e) {
        moveError = friendlyError(e);
        return;
      } finally {
        movingOn = false;
      }
    }
    nav.openChat(next);
  }

  /** The thread open over this chat. */
  let threadRoot = $state<string | null>(null);
  $effect(() => {
    if (threadRoot) return closeOnBack(() => (threadRoot = null));
  });

  /** Messages from the same sender closer than this are drawn as one run. */
  const GROUP_GAP_MS = 5 * 60_000;
  /** Until per-chat quick reactions (com.alwy.chat.room.quick_reaction) land. */
  // ── Voice messages ───────────────────────────────────────────────────────
  const recorder = new VoiceRecorder();
  $effect(() => {
    if (recorder.recording) return closeOnBack(() => leaveRecording(waiting));
  });

  /** Recording ended without Send or the bin (back, Escape, another chat): a real one waits in
   *  its chat, to be sent or deleted there. */
  function leaveRecording(box: Composer) {
    if (recorder.recording) void recorder.leave().then((r) => r && (box.voices = [...box.voices, r]));
  }

  async function startVoice() {
    const box = waiting;
    const view = box.view;
    box.error = null;
    recorder.onFull = (r) => {
      box.voices = [...box.voices, r];
      box.error = tr("The recording stopped: 15 minutes is the longest a voice message can be.");
    };
    // (The microphone would record what's playing.)
    quiet();
    try {
      await recorder.start();
      // Another chat was opened while the system asked about the microphone.
      if (box.view !== view) recorder.cancel();
    } catch (e) {
      box.error = e instanceof DOMException && e.name === "NotAllowedError"
        ? tr("AlwyChat isn't allowed to use the microphone")
        : tr("Couldn't start recording: {e}", { e: e });
    }
  }

  /** Stopped to listen to it first: it waits like one that wasn't sent, whatever its length. */
  async function stopVoice() {
    const box = waiting;
    const recording = await recorder.stop();
    focusField();
    if (!recording) return;
    if (recording.durationMs < 800) box.error = tr("Too short: tap the microphone, speak, then send");
    else box.voices = [...box.voices, recording];
  }

  const focusNow = (el: HTMLElement) => void (!touchKeyboard && el.focus({ preventScroll: true }));
  async function finishVoice() {
    const box = waiting;
    const recording = await recorder.stop();
    if (!recording) return;
    if (recording.durationMs < 800) {
      box.error = tr("Too short: tap the microphone, speak, then send");
      return;
    }
    await sendRecording(box, recording);
  }

  async function sendRecording(box: Composer, recording: Recording) {
    const name = title;
    const reply = box.replyTo;
    box.voices = box.voices.filter((v) => v !== recording);
    box.replyTo = null;
    box.error = null;
    toNewest();
    const opened = tl.settled();
    box.sending++;
    focusField();
    try {
      await opened;
      await sendVoice(box.id, recording, reply?.item_id ?? null);
    } catch (e) {
      box.voices = [...box.voices, recording];
      box.putBack("", reply);
      notSent(box, name, e);
    } finally {
      box.sending--;
    }
  }

  /** The bin: at once, but a recording of some length can be had back. */
  async function deleteRecording(kept?: Recording) {
    const box = waiting;
    if (kept) box.voices = box.voices.filter((v) => v !== kept);
    const recording = kept ?? (await recorder.leave());
    focusField();
    if (recording)
      contextMenu.flash(tr("Recording deleted"), { label: trc("toast", "Undo"), run: () => (box.voices = [...box.voices, recording]) });
  }

  const minutes = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  // 1:1 chats: "Online" / "Last seen 5 min ago" under the name, refreshed while open.
  $effect(() => {
    const user = room.dm_user;
    if (!user) return;
    const ask = () => (presence.refresh([user], 90_000), profiles.refresh([user], 5 * 60_000));
    void ask();
    // Not while the app is hidden; asked again when it's back on screen.
    const again = () => !document.hidden && ask();
    const timer = setInterval(again, 2 * 60_000);
    document.addEventListener("visibilitychange", again);
    return () => (clearInterval(timer), document.removeEventListener("visibilitychange", again));
  });
  // "Online · 22:14 their time · 📚 Studying": local time and status from their profile. The
  // status last: it can be long and is cut to one line (whole on their profile).
  const narrow = new MediaQuery("max-width: 720px");
  const status = $derived(
    room.is_dm
      ? [presence.label(room.dm_user), profiles.localTime(room.dm_user), profiles.statusLabel(room.dm_user)]
          .filter(Boolean)
          .join(" · ") || null
      : null,
  );

  // A 1:1 chat is titled with the nickname given to the other person, if any.
  // A name given to the chat (shared, Messenger's "chat name") wins; else the person's nickname.
  const title = $derived(room.has_name ? saved.title(room.id, room.name) : (room.dm_user && chat.style?.nicknames[room.dm_user]) || room.name);
  // The chat's own quick reaction (shared by its members), 🔥 until someone picks one.
  const QUICK_REACTION = $derived(chat.style?.quick_reaction ?? DEFAULT_QUICK_REACTION);
  const REACTION_CHOICES = $derived(reactionChoices.for(room.id));

  /** Our typing notice is refreshed this often while typing, and dropped after this much idle. */
  const TYPING_REFRESH_MS = 4_000;
  const TYPING_IDLE_MS = 5_000;

  let draft = $state("");
  const mention = new MentionAutocomplete();
  /** The message being edited: the composer then replaces its text instead of sending. */
  let editing = $state<MessageEntry | null>(null);
  /** The composer's text before an edit started: put back when the edit ends. */
  let beforeEdit = "";
  type ViewerItem = { media: string; kind: "image" | "video"; caption: string | null; event_id?: string; sender?: string; timestamp?: number };
  let viewer = $state<{ items: ViewerItem[]; index: number } | null>(null);
  const canViewOnce = (p: Pending) => (p.mime.startsWith("image/") && p.mime !== "image/gif") || p.mime.startsWith("video/");
  // The server's upload limit, checked against waiting files so a too-big one is caught here,
  // not after it failed. Photos are fine: the core shrinks them to fit (upload.rs).
  let serverMax = $state<number | null>(null);
  $effect(() => {
    if (pending.length && serverMax == null) void maxUploadSize().then((m) => (serverMax = m));
  });
  const sizeOf = (p: Pending) => p.file?.size ?? p.picked?.size ?? 0;
  const coreFits = (p: Pending) => p.mime.startsWith("image/") && p.mime !== "image/gif";
  const isTooBig = (p: Pending) => serverMax != null && !coreFits(p) && sizeOf(p) > serverMax;
  const tooBig = $derived(pending.filter(isTooBig));
  async function shrinkAndSend(p: Pending) {
    const box = waiting;
    if (!serverMax || box.shrinking) return;
    box.shrinkError = null;
    const abort = new AbortController();
    box.shrinking = { item: p, progress: 0, abort };
    try {
      const source = p.file ?? (p.picked ? pickedMediaUrl(p.picked.path) : null);
      if (!source) return;
      const blob = await shrinkVideo(source, serverMax, (x) => box.shrinking && (box.shrinking.progress = x), abort.signal);
      const name = p.name.replace(/\.[^.]+$/, "") + ".mp4";
      const { viewOnce, shared } = p;
      const smaller = isAndroid ? { picked: await saveBlob(name, blob) } : { file: new File([blob], name, { type: "video/mp4" }) };
      if (!box.replace(p, { name, mime: "video/mp4", viewOnce, shared, ...smaller })) return;
      box.shrinking = null;
      // Converted to be sent: send now unless something else still waits for a choice. Another
      // chat may be open by now: this one still gets it, with the text left in it.
      if (box.pending.some(isTooBig)) return;
      if (box === waiting && box.view) await send();
      else await sendAttachments(box, box.takeText());
    } catch (e) {
      if (abort.signal.aborted) return;
      box.shrinkError =
        e instanceof ShrinkError && e.reason === "too_long"
          ? tr("This video is too long to fit, even at low quality. Cut it shorter and try again.")
          : e instanceof ShrinkError && e.reason === "unsupported"
            ? tr("This device can't convert this video.")
            : tr("Couldn't make the video smaller: {e}", { e: e instanceof Error ? e.message : String(e) });
    } finally {
      if (box.shrinking?.abort === abort) box.shrinking = null;
    }
  }
  let dragging = $state(false);
  // The composer is swapped out while recording a voice message, so this can change.
  let fileInput = $state<HTMLInputElement>() as HTMLInputElement;
  let chatMenuOpen = $state(false);
  let customizeOpen = $state(false);
  /** The shared dates, from the strip under the header. */
  let datesOpen = $state(false);
  let historyOpen = $state(false);
  $effect(() => {
    if (historyOpen) return closeOnBack(() => (historyOpen = false));
  });
  $effect(() => {
    if (customizeOpen) return closeOnBack(() => (customizeOpen = false));
  });
  /** This chat's HD choice: null = app default. */
  let chatHd = $state<boolean | null>(null);
  /** Messages to delete once confirmed (one, or a selection). */
  let confirmDelete = $state<MessageEntry[] | null>(null);
  let history = $state<{ revisions: Revision[] | null; error: string | null } | null>(null);

  // Android back closes these before the chat itself.
  const askingDelete = $derived(!!confirmDelete);
  $effect(() => {
    if (askingDelete) return closeOnBack(() => (confirmDelete = null));
  });
  const historyShown = $derived(!!history);
  $effect(() => {
    if (historyShown) return closeOnBack(() => (history = null));
  });
  $effect(() => {
    if (chatMenuOpen) return closeOnBack(() => (chatMenuOpen = false));
  });
  const isEditing = $derived(!!editing);
  $effect(() => {
    if (isEditing) return closeOnBack(cancelEdit);
  });
  const isReplying = $derived(!!replyTo);
  $effect(() => {
    if (isReplying) return closeOnBack(() => (waiting.replyTo = null));
  });
  let scroller: HTMLDivElement;
  // Discord layout when the chat is wide on a landscape screen (computer): bubbles left and
  // right would be far apart.
  let chatWidth = $state(0);
  let landscape = $state(true);
  const layout = $derived(layouts.of(room.id));
  const wide = $derived(layout === "left" || (layout === "auto" && chatWidth >= 760 && landscape));
  $effect(() => {
    const observer = new ResizeObserver(([entry]) => {
      // Settings opened beside the chat narrow it for a moment: messages keep their layout.
      if (sidePanels.open > 0 && chatWidth) return;
      chatWidth = entry.contentRect.width;
      landscape = innerWidth > innerHeight;
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  });
  // The composer is swapped out while recording a voice message, so this can change.
  let input = $state<HTMLTextAreaElement>() as HTMLTextAreaElement;

  /** The draft's reply target, until that message is loaded. */
  let draftReply = $state<string | null>(null);

  /** Pages, sheets and viewers over the chat close: another chat comes in front (or this one,
   *  from a notification). */
  function closeOverlays() {
    viewer = history = confirmDelete = readersOf = fileFor = actionFor = null;
    selected = threadRoot = locationDraft = null;
    onceOpen = chatMenuOpen = customizeOpen = mediaOpen = searchOpen = pinsOpen = false;
    pollOpen = attachOpen = emojiOpen = cameraOpen = emotesOpen = false;
    editingPhoto = null;
  }
  $effect(() => {
    void nav.shown;
    if (!thread) untrack(closeOverlays);
  });

  /** Computers: the cursor waits in the message field, so typing just works. Not when it would
   *  take keys meant for something else. */
  const covered = () =>
    appLock.locked ||
    // The call screen, unless this chat is open beside it.
    (call.active && !call.minimized && !call.sideChat) ||
    !!document.querySelector('[role="dialog"]:not([inert], .panel), [role="alertdialog"]:not([inert]), [role="menu"]:not([inert])');
  function focusField() {
    // (Push-to-talk ignores its key while a text field has the focus.)
    if (touchKeyboard || (call.active && call.prefs.pushToTalk)) return;
    tick().then(() => !covered() && input?.focus({ preventScroll: true }));
  }
  $effect(() => {
    if (touchKeyboard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.key === " " || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      if (call.active && call.prefs.pushToTalk && e.code === call.prefs.pttKey) return;
      if (threadRoot || selected || !input || covered()) return;
      if (document.activeElement?.closest("input, textarea, select, [contenteditable], video, audio, [role=slider]")) return;
      // The letter itself lands in the field once it has the focus.
      input.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Only a different chat resets the view: the chat list sends a fresh copy of the same chat
  // whenever it changes (unread count, latest message…), which used to close chat settings
  // and reset the composer right after opening a chat.
  const roomId = $derived(room.id);
  /** The other person of a 1:1 chat, when we blocked them. */
  const blockedPerson = $derived(room.is_dm && room.dm_user && blocked.has(room.dm_user) ? { user_id: room.dm_user, name: room.name, avatar: room.avatar } : null);
  $effect(() => {
    if (roomId && untrack(() => room.is_dm)) void blocked.refresh();
  });
  $effect(() => {
    const id = roomId;
    const box = waiting;
    const view = {};
    untrack(() => {
      box.view = view;
      mention.reset(id, !room.is_dm);
      mention.picked = box.picked;
      box.picked = [];
      const saved = thread ? undefined : drafts.get(id);
      draft = (thread ? box.text : saved?.text) ?? "";
      draftReply = null;
      if (saved && saved.reply_to !== (box.replyTo?.item_id ?? null)) {
        // From before a restart, or written on another device: found once it's loaded.
        box.replyTo = null;
        draftReply = saved.reply_to ?? null;
      } else if (!thread && !saved && box.text.trim()) {
        // The text it went with was sent or deleted on another device.
        box.replyTo = null;
      }
      editing = null;
      beforeEdit = "";
    });
    tick().then(autosize);
    focusField();
    const leave = () => {
      leaveRecording(box);
      stopTyping(id);
      if (!editing) {
        box.text = draft;
        box.picked = mention.picked;
      }
      // (A closing thread's view can outlive the opening of the next one by a moment.)
      if (box.view === view) box.view = null;
    };
    if (thread) return () => untrack(leave);
    untrack(() => {
      closeOverlays();
      chat.open(id);
    });
    chatHd = null;
    chatMediaHd(id).then((hd) => room.id === id && (chatHd = hd)).catch(() => {});
    // Chat settings read the power levels from the server: fetch them while the chat is read,
    // so the settings page opens filled in.
    const warm = thread ? undefined : setTimeout(() => prefetch(`details:${id}`, () => roomDetails(id)), 1200);
    return () => {
      clearTimeout(warm);
      untrack(leave);
      drafts.flush(id);
    };
  });

  // Message effects play once, for messages under a couple of minutes old (Element does the same).
  const EFFECT_MAX_AGE_MS = 120_000;
  // They belong to this chat: gone when it's left.
  $effect(() => {
    if (thread) return;
    void roomId;
    return stopEffects;
  });
  $effect(() => {
    if (thread || !tl.loaded || !prefs.effects) return;
    for (const e of tl.entries.slice(-8)) {
      if (e.type !== "message") continue;
      const c = e.content;
      if ((c.kind !== "text" && c.kind !== "emote") || !c.effect) continue;
      if (Date.now() - e.timestamp < EFFECT_MAX_AGE_MS) playOnce(c.effect, [e.key, e.item_id]);
    }
  });

  // Screen readers hear messages as they arrive (not the ones already there, nor older pages).
  let spoken = $state("");
  /** When that message was sent: it isn't kept there once it has disappeared. */
  let spokenSent = $state(0);
  let spokenAt = 0;
  $effect(() => {
    void roomId;
    spokenAt = Date.now();
    spoken = "";
  });
  $effect(() => {
    if (!tl.loaded || tl.focused) return;
    const e = tl.entries.findLast((e) => e.type === "message");
    if (e?.type !== "message" || e.is_own || e.timestamp <= spokenAt) return;
    spokenAt = e.timestamp;
    spoken = `${e.sender_name}: ${untrack(() => replyText(e))}`;
    spokenSent = e.timestamp;
  });

  // The composer is the chat's draft (not while editing a sent message).
  $effect(() => {
    const text = draft;
    const reply = replyTo?.item_id ?? draftReply;
    if (editing) return;
    untrack(() => (thread ? (waiting.text = text) : drafts.set(room.id, text, reply)));
  });
  $effect(() => {
    if (!draftReply || !tl.loaded) return;
    const id = draftReply;
    const entry = tl.entries.find((e) => e.type === "message" && e.item_id === id);
    if (entry?.type === "message") waiting.replyTo = entry;
    // Not among the messages kept from last time: maybe among the live ones.
    else if (!tl.live) return;
    draftReply = null;
  });
  // Couldn't be opened without a connection: again once it's back.
  $effect(() => {
    if (connection.status === "online") untrack(() => tl.error && tl.retry());
  });
  // A text that couldn't be sent comes back, before anything typed since.
  $effect(() => {
    const text = waiting.returned;
    if (text === null || editing) return;
    untrack(() => {
      draft = draft.trim() ? `${text}\n${draft}` : text;
      mention.picked = [...waiting.picked, ...mention.picked];
      waiting.picked = [];
      waiting.returned = null;
    });
    tick().then(autosize);
  });

  // Typing notices: on while there's fresh input, off after a pause, on send, or on leaving.
  let typingSentAt = 0;
  let typingIdle: ReturnType<typeof setTimeout> | undefined;
  function onInput() {
    autosize();
    mention.update(input.value, input.selectionStart ?? input.value.length);
    waiting.error = null;
    if (editing) return;
    if (!draft.trim()) return stopTyping(room.id);
    const now = Date.now();
    if (now - typingSentAt > TYPING_REFRESH_MS) {
      typingSentAt = now;
      setTyping(room.id, true).catch(() => {});
    }
    clearTimeout(typingIdle);
    typingIdle = setTimeout(() => stopTyping(room.id), TYPING_IDLE_MS);
  }
  function stopTyping(roomId: string) {
    clearTimeout(typingIdle);
    if (!typingSentAt) return;
    typingSentAt = 0;
    setTyping(roomId, false).catch(() => {});
  }

  function flash(message: string) {
    contextMenu.flash(message);
  }

  /** Photos from one sender closer than this are shown as one album, even without a tag. */
  const BURST_GAP_MS = 60_000;

  type Row =
    | {
        kind: "message";
        key: string;
        msg: MessageEntry;
        first: boolean;
        last: boolean;
        /** Several photos shown as one grid (com.alwy.chat.gallery, or a burst). */
        album: MessageEntry[] | null;
      }
    | { kind: "day"; key: string; label: string }
    | { kind: "notice"; key: string; text: string; notice: { text: string } & Partial<Notice>; action?: "theme" }
    | { kind: "unread"; key: string }
    | { kind: "start"; key: string };

  // Disappearing messages: an expired one leaves the view on time, whether or not its deletion
  // reached the server yet (by the timer it was sent under, also once that was changed).
  let clock = $state(Date.now());
  const timed = $derived(hasTimer(chat.style));
  $effect(() => {
    if (!timed) return;
    clock = Date.now();
    const t = setInterval(() => (clock = Date.now()), 15_000);
    return () => clearInterval(t);
  });
  $effect(() => {
    if (replyTo && expired(replyTo)) waiting.replyTo = null;
  });
  /** What was sent then has disappeared. */
  const isUp = (sentAt?: number) => !!sentAt && (vanishesAt(chat.style, sentAt) ?? Infinity) <= clock;
  const expired = (msg: MessageEntry) => {
    const at = vanishesAt(chat.style, msg.timestamp);
    // The server deletes them on the second, this clock only looks now and then: no "deleted
    // message" line in between.
    return at !== null && at <= clock + (msg.content.kind === "redacted" ? 20_000 : 0);
  };

  /** "5 min", "1 h", "1 day"… */
  function disappearLabel(ms: number) {
    if (ms < 3_600_000) return tr("{n} min", { n: Math.round(ms / 60_000) });
    if (ms < 86_400_000) return tr("{n} h", { n: Math.round(ms / 3_600_000) });
    return trn(Math.round(ms / 86_400_000), "{n} day", "{n} days");
  }

  /** Settings → Chats & media "Hide deleted messages", or this chat's own choice. */
  const hideDeleted = $derived(deletedPrefs.hides(room.id));

  /** The "New messages" line, held above the same message for as long as the chat is open. The
   *  core moves its marker away as soon as the chat is read, half a second after opening. */
  let line: { room: string; before: string | null; placed: boolean } = { room: "", before: null, placed: false };
  function placeLine(entries: typeof tl.entries) {
    if (line.room !== room.id) line = { room: room.id, before: null, placed: false };
    const marker = entries.findIndex((e) => e.type === "read_marker");
    // Placed at the opening, and again for what arrives while nobody is looking.
    if (marker >= 0 && (!line.placed || document.visibilityState !== "visible" || (!isAndroid && !document.hasFocus()))) {
      const next = entries.slice(marker).find((e) => e.type === "message" && !e.is_own);
      if (next?.type === "message") line.before = next.item_id;
    }
    if (tl.live) line.placed = true;
    return line.before;
  }

  const rows = $derived.by(() => {
    const out: Row[] = [];
    // (An older part of the chat, or a thread, keeps the core's own marker.)
    const held = !thread && !tl.focused;
    const lineBefore = held ? placeLine(tl.entries) : null;
    for (const e of tl.entries) {
      switch (e.type) {
        case "message": {
          if (expired(e)) break;
          // (Not one that started a thread: its button is the way to the replies.)
          if (hideDeleted && e.content.kind === "redacted" && !e.thread?.replies) break;
          if (lineBefore && e.item_id === lineBefore) out.push({ kind: "unread", key: "new-messages" });
          const prev = out.at(-1);
          if (prev?.kind === "message" && joinsAlbum(prev.album?.at(-1) ?? prev.msg, e)) {
            prev.album = [...(prev.album ?? [prev.msg]), e];
            break;
          }
          const joins =
            prev?.kind === "message" &&
            prev.msg.sender === e.sender &&
            e.timestamp - prev.msg.timestamp < GROUP_GAP_MS;
          if (joins) prev.last = false;
          out.push({ kind: "message", key: e.key, msg: withNickname(e), first: !joins, last: true, album: null });
          break;
        }
        case "date_divider":
          // A day whose events all draw nothing (call membership, expired or unsupported
          // messages…) left "Yesterday" right above "Today": the empty day goes.
          if (out.at(-1)?.kind === "day") out.pop();
          out.push({ kind: "day", key: e.key, label: dayLabel(e.timestamp) });
          break;
        case "notice": {
          // "Alex changed the chat theme" twice in a row (trying colours): show it once.
          const prev = out.at(-1);
          if (prev?.kind === "notice" && prev.text === e.text) prev.key = e.key;
          else out.push({ kind: "notice", key: e.key, text: e.text, notice: e, action: e.action });
          break;
        }
        case "read_marker":
          if (!held) out.push({ kind: "unread", key: e.key });
          break;
        case "timeline_start":
          out.push({ kind: "start", key: e.key });
          break;
      }
    }
    // A read marker right at the bottom says nothing, nor does a day with nothing under it.
    if (out.at(-1)?.kind === "unread") out.pop();
    if (out.at(-1)?.kind === "day") out.pop();
    // Two rows with one key make Svelte throw and the whole chat stays blank: keep the first.
    const keys = new Set<string>();
    for (let i = 0; i < out.length; i++) {
      if (!keys.has(out[i].key)) {
        keys.add(out[i].key);
        continue;
      }
      const twin = out.find((r) => r.key === out[i].key)!;
      const what = (r: Row) => (r.kind === "message" ? `message ${r.msg.item_id} ${r.msg.timestamp}` : r.kind);
      console.warn(`chat: duplicate row ${out[i].key}: ${what(twin)} / ${what(out[i])}`);
      out.splice(i--, 1);
    }
    // Rows that didn't change keep their object, so only what changed is drawn again (a new
    // message used to update every bubble of the chat).
    const kept = new Map<string, Row>();
    for (let i = 0; i < out.length; i++) {
      const old = lastRows.get(out[i].key);
      if (old && sameRow(old, out[i])) out[i] = old;
      kept.set(out[i].key, out[i]);
    }
    lastRows = kept;
    return out;
  });
  let lastRows = new Map<string, Row>();
  function sameRow(a: Row, b: Row) {
    if (a.kind === "message" && b.kind === "message")
      return (
        a.msg === b.msg &&
        a.first === b.first &&
        a.last === b.last &&
        a.album?.length === b.album?.length &&
        (a.album ?? []).every((m, i) => m === b.album![i])
      );
    if (a.kind === "day" && b.kind === "day") return a.label === b.label;
    if (a.kind === "notice" && b.kind === "notice") return a.text === b.text && a.action === b.action;
    return a.kind === b.kind;
  }

  // Only the latest rows are drawn; scrolling up draws more of what's loaded, then loads
  // older messages. A long chat opens and updates as fast as a short one.
  const WINDOW = 120;
  /** Rows in the first frame of a chat: about a screenful, so it shows at once; the rest of
   *  the window follows two frames later. */
  const FIRST_PAINT = 24;
  let limit = $state(FIRST_PAINT);
  let widen = $state(true);
  const shown = $derived(rows.length > limit ? rows.slice(-limit) : rows);
  // The id alone: `room` is a new object whenever the chat's list row changes (a vote, a
  // message), which reset the window and pulled the view to the bottom.
  const roomKey = $derived(room.id);
  $effect(() => {
    void roomKey;
    void tl.focused;
    atBottom = true;
    scrolledUp = false;
    leftBottomAt = null;
    limit = FIRST_PAINT;
    widen = true;
  });
  $effect(() => {
    if (!widen || !rows.length) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        widen = false;
        limit = Math.max(limit, WINDOW);
      });
    });
    return () => cancelAnimationFrame(frame);
  });

  /** Show the nickname this chat gave the sender, if any. */
  /** The same renamed copy each time (a new object would redraw the bubble). */
  const nicknamed = new WeakMap<MessageEntry, { nick: string; msg: MessageEntry }>();
  function withNickname(e: MessageEntry): MessageEntry {
    const nick = chat.style?.nicknames[e.sender];
    if (!nick || e.is_own) return e;
    const known = nicknamed.get(e);
    if (known?.nick === nick) return known.msg;
    const msg = { ...e, sender_name: nick };
    nicknamed.set(e, { nick, msg });
    return msg;
  }

  function joinsAlbum(a: MessageEntry, b: MessageEntry) {
    const ca = a.content;
    const cb = b.content;
    if (ca.kind !== "image" || cb.kind !== "image" || a.sender !== b.sender || b.reply_to) return false;
    // A view-once photo stays on its own (an album would show it).
    if (ca.view_once || cb.view_once) return false;
    if (ca.gallery && cb.gallery) return ca.gallery.id === cb.gallery.id;
    return !ca.caption && !cb.caption && b.timestamp - a.timestamp < BURST_GAP_MS;
  }

  // The list is laid out bottom-up (column-reverse): scrollTop 0 is the newest message,
  // and the browser keeps that anchor while older messages are prepended.
  /** Scrolled up far enough to offer the way back down; the newest entry seen then. */
  let scrolledUp = $state(false);
  /** When the newest message from someone else was sent, as we left the bottom (null: there). */
  let leftBottomAt = $state<number | null>(null);
  const fromOthers = (e: (typeof tl.entries)[number]): e is MessageEntry & { type: "message"; key: string } => e.type === "message" && !e.is_own;
  /** How many messages arrived below since. (By time: keys change when the live messages
   *  replace the ones shown at opening.) */
  const newBelow = $derived.by(() => {
    if (leftBottomAt === null) return 0;
    let n = 0;
    for (let i = tl.entries.length - 1; i >= 0; i--) {
      const e = tl.entries[i];
      if (!fromOthers(e)) continue;
      if (e.timestamp <= leftBottomAt) break;
      n++;
    }
    return n;
  });
  function toBottom() {
    fromSearch = false;
    cameFrom = [];
    scroller.scrollTo({ top: 0, behavior: "smooth" });
    // Some webviews skip smooth scrolling in a reversed list: land there anyway.
    setTimeout(() => {
      if (Math.abs(scroller.scrollTop) > 50) scroller.scrollTop = 0;
      onScroll();
    }, 700);
  }

  // Staying at the newest message: a bottom-up list should keep its place at the bottom when a
  // message is added, but not every webview does (WebKitGTK on Linux leaves the view where it
  // was, so a message we just sent sat below the fold). So: if we were at the bottom, or we just
  // sent something, go back to the bottom whenever the timeline changes.
  let atBottom = true;
  let followUntil = 0;
  /** We just sent something: show it when it lands, wherever we were. */
  function followNewest() {
    followUntil = Date.now() + 4000;
  }
  $effect(() => {
    void tl.entries;
    void shown.length;
    // Not while looking at an older part of the chat (search result, timeline strip), nor
    // while jumping to a message.
    if (!scroller || tl.focused || Date.now() < jumpHold) return;
    if ((atBottom || Date.now() < followUntil) && Math.abs(scroller.scrollTop) > 1) scroller.scrollTop = 0;
  });

  // Setting: dragging the chat up or down puts the on-screen keyboard away (only the user's own
  // drag: the timeline also scrolls by itself when messages arrive).
  let dragFrom: number | null = null;
  function dragStart(e: TouchEvent) {
    dragFrom = prefs.settings?.scroll_hides_keyboard ? e.touches[0].clientY : null;
  }
  function dragMove(e: TouchEvent) {
    if (dragFrom === null || Math.abs(e.touches[0].clientY - dragFrom) < 24) return;
    dragFrom = null;
    const focused = document.activeElement;
    if (focused instanceof HTMLTextAreaElement && focused.closest(".composer")) focused.blur();
  }

  // Phones drawn edge to edge (iPhone, Android app): each of our bubbles gets its place on the
  // screen and shows that slice of the chat's gradient (MessageBubble), which then flows down
  // the screen across bubbles as on computers. A screen-fixed background can't do it there:
  // iOS WebKit doesn't draw one, and the Android WebView sized it sometimes to the screen and
  // sometimes to the body above the keyboard, depending on what it repainted (the colours
  // jumped when typing a letter).
  const sliced = () => document.documentElement.classList.contains("edges");
  let bubblesFrame = 0;
  function placeBubbles() {
    if (bubblesFrame || !sliced()) return;
    bubblesFrame = requestAnimationFrame(() => {
      bubblesFrame = 0;
      if (!scroller) return;
      const top = document.body.getBoundingClientRect().top;
      const bottom = scroller.getBoundingClientRect().bottom + 200;
      for (const el of scroller.querySelectorAll<HTMLElement>(".own .bubble")) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > bottom) continue;
        el.style.setProperty("--bubble-y", `${Math.round(r.top - top)}px`);
      }
    });
  }
  $effect(() => {
    void shown;
    placeBubbles();
  });
  // The keyboard, a growing composer or a banner move the bubbles on the screen without any
  // scroll or window resize; the first call also covers Android's `edges` arriving after start.
  $effect(() => {
    if (!scroller) return;
    const seen = new ResizeObserver(() => placeBubbles());
    seen.observe(scroller);
    return () => seen.disconnect();
  });

  function onScroll() {
    placeBubbles();
    atBottom = Math.abs(scroller.scrollTop) < 40;
    forgetPassed();
    // Back down at the newest: what we scrolled past is read now.
    if (Math.abs(scroller.scrollTop) < 40 && (room.unread_messages > 0 || room.marked_unread)) readSoon(300);
    const up = Math.abs(scroller.scrollTop) > 600;
    if (atBottom) leftBottomAt = null;
    else leftBottomAt ??= tl.entries.findLast(fromOthers)?.timestamp ?? 0;
    scrolledUp = up;
    const fromTop = scroller.scrollHeight + scroller.scrollTop - scroller.clientHeight;
    // Near the top of what's drawn: more of what's loaded first, then older messages.
    if (limit < rows.length) {
      if (fromTop < 1500) limit += WINDOW;
    } else if (fromTop < 400) tl.older();
    // Back at the newest: let go of the rows far above.
    if (limit > WINDOW && Math.abs(scroller.scrollTop) < 40) limit = WINDOW;
    // Opened on an older message: newer ones load near the bottom.
    if (tl.focused && Math.abs(scroller.scrollTop) < 400) tl.newer();
  }

  // Read receipts: whenever we may have seen something new — content arrived, the chat came
  // on screen (back from the background, a notification tapped while Android was still bringing
  // the app up), we scrolled down to the newest, or the list still counts it unread — and we're
  // at the bottom and looking. Checking only when content arrived left chats unread when the
  // app wasn't "visible" yet at that moment.
  let readTimer: ReturnType<typeof setTimeout> | undefined;
  function readSoon(delay = 600) {
    clearTimeout(readTimer);
    readTimer = setTimeout(readNow, delay);
    if (!thread) chat.readPending = canRead();
  }
  /** At the newest messages and looking at them. */
  function canRead() {
    // Android's WebView doesn't always report focus (back from a notification…): there,
    // being on screen is what counts.
    const looking = isAndroid ? document.visibilityState === "visible" : document.hasFocus();
    return looking && !!scroller && Math.abs(scroller.scrollTop) < 40;
  }
  function readNow() {
    if (!thread) chat.readPending = false;
    // A thread with no replies yet has nothing to read (the root belongs to the chat).
    const last = tl.entries.findLast((e) => e.type === "message");
    if (thread && (!last || (last.type === "message" && last.item_id === thread))) return;
    if (canRead()) {
      const asked = target;
      markRead(asked).catch(() => {
        // The core may not hold this chat yet (its first messages arrive before it does) or a
        // request failed: try again while it's still the chat on screen.
        if (asked === target && readTries++ < 5) readSoon(800);
      });
    }
  }
  let readTries = 0;
  $effect(() => {
    void target;
    readTries = 0;
  });
  $effect(() => {
    // The list itself, not its length: the live messages replacing the snapshot shown at
    // opening often keep the same count, and then nothing asked again.
    tl.entries;
    tl.opened;
    // Still counted unread in the list (e.g. its receipt went to an older message).
    room.unread_messages;
    room.marked_unread;
    readSoon();
    return () => clearTimeout(readTimer);
  });
  $effect(() => {
    const again = () => document.visibilityState === "visible" && readSoon(300);
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
    };
  });

  /** Buttons next to the field keep the focus in it (on a phone, losing it closes the keyboard). */
  /** Android shrinks the page while its keyboard is open (MainActivity's insets). */
  const keyboardOpen = () => !isAndroid || keyboardShown() || window.innerHeight < screen.height * 0.75;
  // Send and the quick reaction keep the keyboard as it is: open stays open (several messages
  // in a row), closed stays closed (Android's back gesture hides it but leaves the field
  // focused, and it would pop up again).
  function keepFocus(event: MouseEvent) {
    if (document.activeElement !== input) return;
    if (keyboardOpen()) event.preventDefault();
    else input.blur();
  }

  // Tapping a message (a double tap = quick reaction) leaves the keyboard open: the tap used to
  // take the focus, the keyboard closed between the two taps and the page jumped, so the
  // second tap missed the message. Players, polls, links and buttons (photos…) act as before.
  function keepKeyboardOnBubble(event: MouseEvent) {
    if (document.activeElement !== input || !keyboardOpen()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(".bubble") || target.closest(".poll, .voice, a, button, input, select, textarea, audio, video")) return;
    event.preventDefault();
  }

  async function send(event?: SubmitEvent) {
    event?.preventDefault();
    const body = draft.trim();
    if (editing) return saveEdit(editing, body);
    if (pending.length && (tooBig.length || shrinking)) return; // the notice above the composer says why
    if (!body && !pending.length) return;
    const box = waiting;
    // The field is emptied before anything is waited for: a second Enter has nothing to send.
    const mentions = mention.mentionsFor(body);
    const picked = mention.picked;
    mention.clear();
    draft = "";
    sentAt = Date.now();
    stopTyping(room.id);
    toNewest();
    tick().then(autosize);
    if (box.pending.length) return sendAttachments(box, body, mentions, picked);
    const reply = box.replyTo;
    box.replyTo = null;
    box.shared = null;
    await post(box, body, reply, mentions, picked);
  }

  /** The last send, to tell a double tap on Send from a tap on the quick reaction, which takes
   *  its place as soon as the field is empty. */
  let sentAt = 0;
  function sendQuick() {
    if (Date.now() - sentAt < 800) return;
    const box = waiting;
    const reply = box.replyTo;
    box.replyTo = null;
    stopTyping(room.id);
    toNewest();
    void post(box, QUICK_REACTION, reply);
  }

  /** What we send is at the bottom: go there (back from an older part of the chat too). */
  function toNewest() {
    if (tl.focused) void goLatest();
    scroller.scrollTo({ top: 0, behavior: "smooth" });
    followNewest();
  }

  /** One text, to the chat it was written in. `picked` given = it comes back if it fails. */
  async function post(box: Composer, body: string, reply: MessageEntry | null, mentions: MentionInput[] = [], picked?: MentionInput[]) {
    const { avatar } = room;
    const name = title;
    box.error = null;
    // Still opening (a slow connection): it goes out as soon as the chat is there.
    const wait = tl.opening;
    const opened = tl.settled();
    if (wait) box.sending++;
    try {
      await opened;
      await sendMessage(box.id, body, reply?.item_id ?? null, mentions, await emotesIn(box, body));
      share.donate(box.roomId, name, avatar);
    } catch (e) {
      box.putBack(picked ? body : "", reply, picked);
      notSent(box, name, e);
    } finally {
      if (wait) box.sending--;
    }
  }

  /** The custom emoji written as `:name:`. The packs may not be loaded yet (the emoji panel does
   *  that); a slow server doesn't hold the message for long. */
  async function emotesIn(box: Composer, text: string) {
    if (!/:[^\s:]+:/u.test(text)) return [];
    await Promise.race([emotes.load(box.roomId), new Promise((r) => setTimeout(r, 2000))]);
    return emotes.usedIn(text);
  }

  // ── Attachments ──────────────────────────────────────────────────────────
  function addFiles(files: Iterable<File>) {
    waiting.error = null;
    for (const file of files) waiting.add({ name: file.name, mime: file.type, file });
    input?.focus();
  }
  function addPicked(box: Composer, files: Picked[], shared = false) {
    box.error = null;
    for (const picked of files) box.add({ name: picked.name, mime: picked.mime, picked, shared });
  }

  // Shared from another app into this chat: it waits in the composer for a caption and Send.
  $effect(() => {
    if (thread || share.ready?.roomId !== room.id) return;
    const shared = untrack(() => share.take(room.id));
    if (!shared) return;
    untrack(() => {
      addPicked(waiting, shared.files, true);
      waiting.shared = { text: shared.text ?? "", before: draft };
      if (shared.text) draft = draft.trim() ? `${draft}\n${shared.text}` : shared.text;
    });
    tick().then(() => {
      if (!input) return;
      autosize();
      input.scrollTop = input.scrollHeight;
    });
  });
  /** Something shared from another app still waits here: it can go to another chat instead. */
  const shareWaits = $derived(
    !!waiting.shared && (pending.some((p) => p.shared) || (!!waiting.shared.text && draft.includes(waiting.shared.text))),
  );
  async function changeShareChat() {
    const box = waiting;
    const was = box.shared;
    if (!was) return;
    const files = box.pending.filter((p) => p.shared);
    try {
      // One edited just now may still be on its way to a file.
      for (const p of files) if (p.file) await box.save(p);
    } catch (e) {
      box.error = String(e);
      return;
    }
    box.pending = box.pending.filter((p) => !p.shared);
    for (const p of files) box.release(p);
    const hasText = !!was.text && draft.includes(was.text);
    if (hasText) draft = draft.endsWith(was.text) && draft.startsWith(was.before) ? was.before : draft.replace(was.text, "").trim();
    box.shared = null;
    share.again({ text: hasText ? was.text : null, files: files.flatMap((p) => (p.picked ? [p.picked] : [])) });
  }

  // Android: an image, GIF or sticker inserted from the keyboard (Gboard's clipboard or GIF
  // panel) waits in this composer like a picked photo. Only the chat being typed in takes it.
  $effect(() => {
    if (!isAndroid) return;
    const onContent = async () => {
      if (document.activeElement !== input) return;
      const box = waiting;
      const content = await takeKeyboardContent().catch(() => null);
      addPicked(box, content?.files ?? []);
    };
    window.addEventListener("alwychat-keyboard-content", onContent);
    return () => window.removeEventListener("alwychat-keyboard-content", onContent);
  });

  /** Android: the system photo picker or document picker, several items at once. */
  async function pick(kind: "media" | "files") {
    const box = waiting;
    try {
      addPicked(box, await pickFiles(kind));
    } catch (e) {
      box.error = String(e);
    }
  }

  // ── Editing a photo before sending (optional) ──
  /** The waiting photo being edited. */
  let editingPhoto = $state<Pending | null>(null);
  const editable = (p: Pending) => !!p.url && p.mime.startsWith("image/") && p.mime !== "image/gif";

  function photoEdited(old: Pending, jpeg: Blob) {
    editingPhoto = null;
    const name = old.name.replace(/\.[^.]+$/, "") + ".jpg";
    const { viewOnce, shared } = old;
    waiting.replace(old, { name, mime: "image/jpeg", viewOnce, shared, file: new File([jpeg], name, { type: "image/jpeg" }) });
  }

  const toggleOnce = (p: Pending) => (p.viewOnce = !p.viewOnce);

  /** Right-click on a photo/file waiting to be sent. */
  function pendingMenu(e: MouseEvent, p: Pending) {
    const box = waiting;
    contextMenu.show(e, [
      editable(p) && { label: tr("Edit photo"), icon: Pencil, run: () => (editingPhoto = p) },
      canViewOnce(p) && {
        label: p.viewOnce ? tr("View once: turn off") : tr("View once: turn on"),
        icon: Eye,
        run: () => void toggleOnce(p),
      },
      "-",
      { label: tr("Remove"), icon: X, danger: true, run: () => box.remove(p) },
      pending.length > 1 && {
        label: tr("Remove all ({n})", { n: pending.length }),
        icon: Trash2,
        danger: true,
        run: () => {
          for (const each of [...box.pending]) box.remove(each);
        },
      },
    ], p.name);
  }

  /** Photos go out as one album; a single file takes the text as caption, else it's sent first. */
  async function sendAttachments(box: Composer, text: string, mentions: MentionInput[] = [], picked: MentionInput[] = []) {
    const name = title;
    const files = [...box.pending];
    // What still has to go: put back in the message bar if something fails.
    const left = [...files];
    let caption = text;
    let reply = box.replyTo;
    box.pending = [];
    box.replyTo = null;
    box.shared = null;
    box.error = null;
    const opened = tl.settled();
    box.sending++;
    try {
      await opened;
      if (text && files.length > 1) {
        await sendMessage(box.id, text, reply?.item_id ?? null, mentions, await emotesIn(box, text));
        caption = "";
        reply = null;
      }
      const isPhoto = (f: Pending) => f.mime.startsWith("image/") && f.mime !== "image/gif" && !f.viewOnce;
      const photos = files.filter(isPhoto).length;
      const galleryId = photos > 1 ? crypto.randomUUID() : null;
      let index = 0;
      // One at a time: the send queue keeps them in order and the album stays together.
      for (const f of files) {
        const gallery = galleryId && isPhoto(f) ? { id: galleryId, index: index++, count: photos } : null;
        // Videos: their shape, length and a preview frame, so every app shows them properly.
        const video = (await f.probe) ?? null;
        // Several files: the text went first, and only the first message is the reply.
        const alone = files.length === 1;
        const meta = {
          caption: alone ? text : null,
          mentions: alone ? mentions : [],
          replyTo: reply?.item_id ?? null,
          gallery,
          viewOnce: !!f.viewOnce,
          video,
        };
        // (Android's webview can't hand raw bytes over: made here, it's written to a file first.)
        if (f.picked || isAndroid) await sendPicked(box.id, f.picked ?? (await box.save(f)), meta);
        else if (f.file) await sendFile(box.id, f.file, meta);
        reply = null;
        left.shift();
        box.release(f);
      }
    } catch (e) {
      box.pending = [...left, ...box.pending];
      box.putBack(caption, reply, picked);
      notSent(box, name, e);
    } finally {
      box.sending--;
    }
  }

  function onPaste(event: ClipboardEvent) {
    const files = [...(event.clipboardData?.files ?? [])];
    if (files.length) {
      event.preventDefault();
      addFiles(files);
    }
  }

  // A file can be dropped anywhere on the chat (header and message bar too), and goes to the
  // thread when one is open over it.
  $effect(() => {
    const pane = scroller.parentElement!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const takes = (event: DragEvent) =>
      !!event.dataTransfer?.types.includes("Files") && !threadRoot && !!input && !(event.target as Element | null)?.closest?.('[role="dialog"]');
    const over = (event: DragEvent) => {
      if (!takes(event)) return;
      event.preventDefault();
      dragging = true;
      // "Drag left" events are unreliable (each child sends its own, some webviews none when
      // the pointer leaves the window): the hint goes when "drag over" stops coming.
      clearTimeout(timer);
      timer = setTimeout(() => (dragging = false), 600);
    };
    const drop = (event: DragEvent) => {
      if (!takes(event)) return;
      event.preventDefault();
      dragging = false;
      if (event.dataTransfer?.files.length) addFiles(event.dataTransfer.files);
    };
    pane.addEventListener("dragover", over);
    pane.addEventListener("drop", drop);
    return () => {
      clearTimeout(timer);
      pane.removeEventListener("dragover", over);
      pane.removeEventListener("drop", drop);
    };
  });

  async function chooseHd(hd: boolean | null) {
    const previous = chatHd;
    chatHd = hd;
    try {
      await setChatMediaHd(room.id, hd);
    } catch (e) {
      chatHd = previous;
      flash(tr("Couldn't save: {e}", { e: e }));
    }
  }

  async function saveEdit(msg: MessageEntry, body: string) {
    // Text can't be emptied (that's deleting: asked for); a photo's caption can.
    if (!body && !("caption" in msg.content)) {
      if (msg.can_delete) confirmDelete = [msg];
      return;
    }
    const box = waiting;
    const name = title;
    const mentions = mention.mentionsFor(body);
    sentAt = Date.now();
    box.error = null;
    cancelEdit();
    if (body === editableText(msg)) return;
    try {
      await tl.settled();
      await editMessage(box.id, msg.item_id, body, mentions, await emotesIn(box, body));
    } catch (e) {
      notSent(box, name, e);
      // Still here and not busy with something else: the corrected text comes back.
      if (box === waiting && box.view && !editing) startEdit(msg, body);
    }
  }

  function startEdit(msg: MessageEntry, text = editableText(msg)) {
    if (!editing) beforeEdit = draft;
    editing = msg;
    draft = text;
    tick().then(() => {
      autosize();
      // The message being edited stays in sight (the rest of the chat dims around it).
      document.querySelector(`[data-event="${CSS.escape(msg.item_id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      input.focus();
      input.setSelectionRange(draft.length, draft.length);
    });
  }

  function cancelEdit() {
    mention.clear();
    editing = null;
    draft = beforeEdit;
    beforeEdit = "";
    tick().then(autosize);
  }

  function editableText(msg: MessageEntry) {
    const c = msg.content;
    if ("caption" in c) return c.caption ?? "";
    return "body" in c ? c.body : "";
  }

  async function doDelete(msgs: MessageEntry[]) {
    confirmDelete = null;
    const chatId = target;
    if (editing && msgs.includes(editing)) cancelEdit();
    let failed: unknown;
    for (const msg of msgs) await deleteMessage(chatId, msg.item_id).catch((e) => (failed ??= e));
    if (failed) flash(tr("Couldn't delete it: {e}", { e: friendlyError(failed) }));
  }

  // ── Selecting several messages (Copy, Forward, Save, Delete together) ──
  /** Selected rows (their first message's ID); null = not selecting. */
  let selected = $state<SvelteSet<string> | null>(null);
  $effect(() => {
    if (selected) return closeOnBack(() => (selected = null));
  });
  /** The selected messages in timeline order (an album counts with all its photos). */
  const selection = $derived.by((): MessageEntry[] => {
    if (!selected) return [];
    return rows.flatMap((r) => (r.kind === "message" && selected!.has(r.msg.item_id) ? (r.album ?? [r.msg]) : []));
  });
  function startSelect(msg: MessageEntry) {
    selected = new SvelteSet([msg.item_id]);
  }
  function toggleSelect(msg: MessageEntry) {
    if (!selected) return;
    if (selected.has(msg.item_id)) selected.delete(msg.item_id);
    else selected.add(msg.item_id);
    if (!selected.size) selected = null;
  }
  const selectable = (m: MessageEntry) => m.item_id.startsWith("$") && !["redacted", "unable_to_decrypt"].includes(m.content.kind);
  /** A view-once photo or video, ours too: nothing to save, copy or pass on. */
  const isOnce = (m: MessageEntry) => "view_once" in m.content && m.content.view_once;
  const selectionActions = $derived.by(() => {
    const items = selection;
    const texts = items.filter((m) => !isOnce(m)).map(messageText).filter((t): t is string => !!t);
    const forwardable =
      items.length > 0 &&
      items.every((m) => m.item_id.startsWith("$") && !isOnce(m) && !["redacted", "unable_to_decrypt", "unsupported", "poll", "sticker"].includes(m.content.kind));
    const visual = items.filter((m) => (m.content.kind === "image" || m.content.kind === "video") && !isOnce(m));
    return {
      copy: texts.length ? () => copyText(texts.join("\n\n")) : undefined,
      forward: forwardable ? () => contextMenu.forward(target, items.map((m) => m.item_id)) : undefined,
      save: visual.length ? () => saveVisualMedia(visual) : undefined,
      delete: items.length && items.every((m) => m.can_delete) ? () => (confirmDelete = items) : undefined,
    };
  });
  /** Run a selection action, then leave selecting (Forward closes it once sent). */
  function selectionDo(action: (() => void) | undefined) {
    if (!action) return;
    action();
    selected = null;
  }

  async function showHistory(msg: MessageEntry) {
    history = { revisions: null, error: null };
    try {
      history = { revisions: await editHistory(target, msg.item_id), error: null };
    } catch (e) {
      history = { revisions: [], error: String(e) };
    }
  }

  /** The view-once message on screen (Android: no screenshots meanwhile). */
  let onceOpen = $state(false);
  $effect(() => {
    if (!isAndroid || !onceOpen) return;
    void setSecureScreen(true).catch(() => {});
    return () => void setSecureScreen(!!prefs.settings?.hide_in_switcher).catch(() => {});
  });

  function openMedia(msgs: MessageEntry[], index: number) {
    const once = msgs.length === 1 ? msgs[0] : null;
    const oc = once?.content;
    if (once && (oc?.kind === "image" || oc?.kind === "video") && oc.view_once) {
      // Others' only, once: shown now, then never again (the sender's app deletes it). It counts
      // as opened when it's on screen (`onSeen` below), not if it can't be loaded.
      if (once.is_own || viewOnce.opened.has(once.item_id)) return;
      onceOpen = true;
      viewer = { items: [{ media: oc.media, kind: oc.kind, caption: oc.caption, event_id: once.item_id, sender: once.sender_name, timestamp: once.timestamp }], index: 0 };
      return;
    }
    const items: ViewerItem[] = [];
    for (const m of msgs) {
      const c = m.content;
      if (c.kind === "image" || c.kind === "video") items.push({ media: c.media, kind: c.kind, caption: c.caption, event_id: m.item_id, sender: m.is_own ? tr("You") : m.sender_name, timestamp: m.timestamp });
    }
    if (items.length) viewer = { items, index: Math.min(index, items.length - 1) };
  }

  async function saveVisualMedia(msgs: MessageEntry[]) {
    const media = msgs.flatMap((m) =>
      m.content.kind === "image" || m.content.kind === "video" ? [m.content.media] : [],
    );
    flash(media.length > 1 ? trn(media.length, "Saving {n} item…", "Saving {n} items…") : tr("Saving…"));
    flash(await saveToGallery(media));
  }

  async function saveFile(msg: MessageEntry) {
    if (msg.content.kind === "file") flash((await runFileAction(msg.content.media, "downloads")) ?? "");
  }

  /** The file whose Open / Save sheet is shown. */
  let fileFor = $state<MessageEntry | null>(null);

  // ── Who read a message: everyone whose read receipt is on it or further down (they read it
  // too), most recent reader first. ──
  let readersOf = $state<MessageEntry | null>(null);
  const readers = $derived.by((): Reader[] => {
    const from = readersOf;
    if (!from) return [];
    const at = tl.entries.findIndex((e) => e.type === "message" && e.item_id === from.item_id);
    if (at < 0) return from.seen_by;
    const seen = new Map<string, Reader>();
    for (const e of tl.entries.slice(at)) {
      if (e.type !== "message") continue;
      for (const r of e.seen_by) seen.set(r.user_id ?? r.name, r);
    }
    // Its author's own later reading says nothing; people who answered since did read it.
    if (from.sender) seen.delete(from.sender);
    return [...seen.values()].sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  });
  $effect(() => {
    if (fileFor) return closeOnBack(() => (fileFor = null));
  });

  async function onFileAction(msg: MessageEntry, action: "open" | "save_as" | "downloads") {
    const c = msg.content;
    if (c.kind !== "file") return;
    if (action === "open") flash(tr("Opening…"));
    const message = await runFileAction(c.media, action);
    if (message) flash(message);
  }

  /** "Mention" from someone's right-click menu: their name typed at the caret (sent as a mention). */
  function insertMention(name: string) {
    const at = input?.selectionStart ?? draft.length;
    const before = draft.slice(0, at);
    const piece = `${before && !/\s$/.test(before) ? " " : ""}@${name} `;
    draft = before + piece + draft.slice(at);
    tick().then(() => {
      input.focus();
      input.setSelectionRange(at + piece.length, at + piece.length);
      autosize();
    });
  }

  function pickMention(s?: Parameters<MentionAutocomplete["pick"]>[1]) {
    const next = mention.pick(draft, s);
    draft = next.draft;
    tick().then(() => {
      input.setSelectionRange(next.caret, next.caret);
      autosize();
    });
  }

  function onKeydown(event: KeyboardEvent) {
    if (mention.open && !event.isComposing) {
      const keys: Record<string, () => void> = {
        ArrowDown: () => mention.move(1),
        ArrowUp: () => mention.move(-1),
        Enter: () => pickMention(),
        Tab: () => pickMention(),
        Escape: () => (mention.query = null),
      };
      if (event.key in keys && !(event.key === "Enter" && event.shiftKey)) {
        event.preventDefault();
        keys[event.key]();
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.isComposing) {
      const mark = { b: "**", i: "*" }[event.key.toLowerCase()];
      if (mark) {
        event.preventDefault();
        return wrap(mark, mark);
      }
    }
    // On-screen keyboards: Enter is always a new line (the send button sends); a hardware
    // keyboard plugged into a phone can still send with Ctrl+Enter.
    const enterSends = !touchKeyboard && (prefs.settings?.enter_sends ?? true);
    if (
      event.key === "Enter" &&
      !event.isComposing &&
      (enterSends ? !event.shiftKey : event.ctrlKey || event.metaKey)
    ) {
      event.preventDefault();
      send();
    } else if (event.key === "ArrowUp" && !draft) {
      // Like Element/Telegram: ↑ in an empty composer edits your last message.
      const last = rows.findLast((r) => r.kind === "message" && r.msg.can_edit);
      if (last?.kind === "message") {
        event.preventDefault();
        startEdit(last.msg);
      }
    }
  }

  function autosize() {
    if (!input) return; // recording a voice message
    // Empty: back to one row. Measuring here could catch the field while it's briefly
    // narrow (send button leaving, left buttons coming back) with the placeholder wrapped
    // over two lines, and that height would stick (Android).
    if (!input.value) {
      input.style.height = "";
      return;
    }
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }

  // The field's width changes when the buttons around it fold or unfold (typing, attachments,
  // editing) and with the window: measure again then, and once more after the buttons'
  // 140 ms slide.
  $effect(() => {
    void [typingMode, toolsShown, pending.length, editing, emojiOpen];
    if (!input) return;
    tick().then(autosize);
    const later = setTimeout(autosize, 220);
    return () => clearTimeout(later);
  });
  $effect(() => {
    const onResize = () => input && autosize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  function react(msg: MessageEntry, key: string) {
    toggleReaction(target, msg.item_id, key).catch((e) => flash(tr("Couldn't react: {e}", { e: friendlyError(e) })));
  }

  // Long-press action sheet (touch).
  let actionFor = $state<{ msg: MessageEntry; album: MessageEntry[] | null; link?: string | null } | null>(null);
  $effect(() => {
    if (actionFor) return closeOnBack(() => (actionFor = null));
  });

  function messageText(msg: MessageEntry) {
    const c = msg.content;
    if ("body" in c && c.body && c.kind !== "sticker") return c.body;
    if ("caption" in c && c.caption) return c.caption;
    return null;
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older WebViews: the legacy copy command.
      const area = document.createElement("textarea");
      area.value = text;
      document.body.append(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    flash(tr("Copied"));
  }

  function actionsFor(msg: MessageEntry, album: MessageEntry[] | null, link: string | null = null): Actions {
    const items = album ?? [msg];
    const remote = items.every((m) => m.item_id.startsWith("$"));
    const c = msg.content;
    const once = items.some(isOnce);
    const text = once ? null : messageText(msg);
    const forwardable =
      remote &&
      !once &&
      items.every((m) => !["redacted", "unable_to_decrypt", "unsupported", "poll", "sticker"].includes(m.content.kind));
    const visual = !once && items.some((m) => m.content.kind === "image" || m.content.kind === "video");
    const pinned = pinnedIds.has(msg.item_id);
    return {
      react: c.kind === "redacted" || !remote ? undefined : (key) => react(msg, key),
      reply: msg.can_reply ? () => startReply(msg) : undefined,
      copy: text ? () => copyText(text) : undefined,
      copyLink: link ? () => copyText(link) : undefined,
      forward: forwardable ? () => contextMenu.forward(target, items.map((m) => m.item_id)) : undefined,
      thread: !thread && remote && msg.can_reply ? () => (threadRoot = msg.item_id) : undefined,
      pin: chat.pins.can_pin && remote ? { pinned, toggle: () => setPin(msg.item_id, !pinned) } : undefined,
      save: visual
        ? { label: items.length > 1 ? tr("Save all ({count})", { count: items.length }) : tr("Save to gallery"), run: () => saveVisualMedia(items) }
        : c.kind === "file"
          ? { label: tr("Save"), run: () => saveFile(msg) }
          : undefined,
      edit: msg.can_edit ? () => startEdit(msg) : undefined,
      history: msg.is_edited && remote ? () => showHistory(msg) : undefined,
      delete: msg.can_delete ? () => (confirmDelete = [msg]) : undefined,
      select: selectable(msg) ? () => startSelect(msg) : undefined,
    };
  }

  function startReply(msg: MessageEntry) {
    waiting.replyTo = msg;
    input?.focus();
  }

  /** The pins that can still be read (one can disappear while the chat is open). */
  const pins = $derived(chat.pins.messages.filter((p) => !isUp(p.timestamp)));
  const pinnedIds = $derived(new Set(pins.map((p) => p.event_id)));
  /** Which pin the banner shows; tapping it jumps there and moves on to the next (older) one. */
  let pinIndex = $state(0);
  const shownPin = $derived(pins[pinIndex % Math.max(1, pins.length)] ?? null);
  let pinsOpen = $state(false);
  let attachOpen = $state(false);
  let emojiOpen = $state(false);
  let formatting = $state(false);
  /** Messenger: while typing, the buttons left of the field fold into a chevron. */
  /** Large text on a phone: the buttons left of the field start folded, or no room is left to write. */
  const hugeText = $derived(narrow.current && (prefs.settings?.text_scale ?? 100) >= 115);
  const typingMode = $derived(!!draft.trim() || pending.length > 0);
  let toolsShown = $state(false);
  $effect(() => {
    if (emojiOpen) return closeOnBack(() => (emojiOpen = false));
  });
  // A tap anywhere outside the composer (the messages, the header) closes the emoji panel, as
  // it closes the keyboard.
  $effect(() => {
    if (!emojiOpen) return;
    const outside = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.isConnected && !target.closest("form.composer, [role=dialog]")) emojiOpen = false;
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  });

  function sheet(action: () => unknown) {
    attachOpen = false;
    void action();
  }

  /** Phones' own pickers (Photos / Files): the web view's file input shows one menu for all. */
  const nativePicker = isAndroid || (isTauri && isIOS);
  /** iPhone app: iOS's own camera (photo or video) straight into the composer. */
  const nativeCamera = isTauri && isIOS;

  function openFileInput(accept: string) {
    fileInput.accept = accept;
    // iOS opens its Photo Library / Take Photo / Choose Files menu next to the input: put it on
    // the composer's left buttons (hidden, it had no place and the menu floated mid-screen).
    const bar = fileInput.closest(".composer")?.getBoundingClientRect();
    if (bar) {
      const at = inBody({ clientX: bar.left + 32, clientY: bar.top + 8 });
      fileInput.style.left = `${at.x}px`;
      fileInput.style.top = `${at.y}px`;
    }
    fileInput.click();
  }

  // ── The in-app camera: its shot waits in the composer like a picked photo ──
  let cameraOpen = $state(false);

  /** There at once, whatever the phone still has to do with it (`Composer.save`). */
  function addShot(blob: Blob, name: string) {
    waiting.error = null;
    waiting.add({ name, mime: blob.type, file: new File([blob], name, { type: blob.type }) });
  }

  /** Android: the camera app; the photo or video lands in the composer like a picked one. */
  async function takePhoto(kind: "photo" | "video") {
    const box = waiting;
    try {
      addPicked(box, await capture(kind));
    } catch (e) {
      box.error = friendlyError(e);
    }
  }

  function toggleEmoji() {
    emojiOpen = !emojiOpen;
    // The phone's keyboard makes room for the panel; on a computer, typing goes on.
    if (emojiOpen && touchKeyboard) input.blur();
    else input.focus();
  }

  // Custom emoji: the panel loads this chat's packs when it opens.
  $effect(() => {
    if (emojiOpen) void emotes.load(room.id);
  });
  /** Our own emoji and stickers, from the panel's +; it stays open behind, and shows the new ones. */
  let emotesOpen = $state(false);
  function closeEmotes() {
    emotesOpen = false;
    void emotes.load(room.id, true);
  }
  /** A custom emoji goes in the text as `:code:` (sent as the image). */
  function insertCustom(e: Emote) {
    const before = draft.slice(0, input.selectionEnd ?? draft.length);
    insertEmoji(`${before && !/\s$/.test(before) ? " " : ""}:${e.shortcode}: `);
  }
  async function sticker(e: Emote) {
    emojiOpen = false;
    const name = title;
    await answering((box, reply) => sendSticker(box.id, e.url, e.body ?? e.shortcode, e.info, reply), name);
  }

  /** Send something without text (sticker, location) as the answer the message bar shows. */
  async function answering(run: (box: Composer, replyTo: string | null) => Promise<unknown>, name: string) {
    const box = waiting;
    const reply = box.replyTo;
    box.replyTo = null;
    box.error = null;
    toNewest();
    const opened = tl.settled();
    try {
      await opened;
      await run(box, reply?.item_id ?? null);
    } catch (e) {
      box.putBack("", reply);
      notSent(box, name, e);
    }
  }

  function insertEmoji(emoji: string) {
    // After the selection, not over it (the formatting buttons leave text selected).
    const at = input.selectionEnd ?? draft.length;
    draft = draft.slice(0, at) + emoji + draft.slice(at);
    tick().then(() => {
      // Computers: found by its name, typing goes on in the message.
      if (!touchKeyboard) input.focus();
      input.selectionStart = input.selectionEnd = at + emoji.length;
      autosize();
    });
  }

  /** Markdown around the selection (or at the cursor); taken off again if it's there already. */
  function wrap(before: string, after: string) {
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? start;
    const left = draft.slice(0, start);
    const right = draft.slice(end);
    let marked = left.endsWith(before) && right.startsWith(after);
    if (before === "*" || before === "**") {
      // ** is bold, * italic, *** both: italic doesn't take a star off the bold.
      const stars = Math.min(/\**$/.exec(left)![0].length, /^\**/.exec(right)![0].length);
      marked = before === "*" ? stars % 2 === 1 : stars >= 2;
    }
    const by = marked ? -before.length : before.length;
    const text = draft.slice(start, end);
    draft = marked ? left.slice(0, -before.length) + text + right.slice(after.length) : left + before + text + after + right;
    // A link around a text: the address comes next.
    const address = after.indexOf("https://");
    const at = address >= 0 && text ? end + before.length + address : -1;
    tick().then(() => {
      input.focus();
      input.setSelectionRange(at >= 0 ? at : start + by, at >= 0 ? at + "https://".length : end + by);
      autosize();
    });
  }

  /** Markdown at the start of each selected line (quote, lists). */
  function linePrefix(prefix: string) {
    const start = draft.lastIndexOf("\n", (input.selectionStart ?? draft.length) - 1) + 1;
    const end = input.selectionEnd ?? draft.length;
    const lines = draft.slice(start, end).split("\n");
    const block = lines.map((l, i) => (prefix === "1. " ? `${i + 1}. ` : prefix) + l).join("\n");
    draft = draft.slice(0, start) + block + draft.slice(end);
    tick().then(() => {
      input.focus();
      input.selectionStart = input.selectionEnd = start + block.length;
      autosize();
    });
  }

  type LocationDraft =
    | { status: "locating" }
    | { status: "error"; error: string; denied?: boolean }
    | { status: "ready"; coords: GeolocationCoordinates };
  const LIVE_DURATIONS = [
    { ms: 15 * 60_000, label: tr("15 min") },
    { ms: 3600_000, label: tr("1 hour") },
    { ms: 8 * 3600_000, label: tr("8 hours") },
    // "Until I stop": a day at most, so a forgotten share ends on its own.
    { ms: 24 * 3600_000, label: tr("Until I stop") },
  ];
  const mySharing = $derived(liveLocation.sharing(room.id));
  /** Android: AlwyChat's page in the settings (the share goes on when we're back). Elsewhere the
   *  system or browser asks again. */
  const fixLocation = () => (isAndroid ? void systemStatus("appSettings").catch(() => {}) : liveLocation.resume());

  async function shareLive(ms: number) {
    const d = locationDraft;
    if (d?.status !== "ready") return;
    locationDraft = null;
    await liveLocation.share(room.id, ms, d.coords).catch((e) => flash(tr("Couldn't share your location: {e}", { e: friendlyError(e) })));
  }
  let locationDraft = $state<LocationDraft | null>(null);

  function startLocation() {
    if (!navigator.geolocation) {
      locationDraft = { status: "error", error: tr("Location isn't available on this device") };
      return;
    }
    locationDraft = { status: "locating" };
    // Cancelled, or another chat opened, by the time the answer comes: not wanted any more.
    const asked = locationDraft;
    const answer = (next: LocationDraft) => locationDraft === asked && (locationDraft = next);
    navigator.geolocation.getCurrentPosition(
      (pos) => answer({ status: "ready", coords: pos.coords }),
      (e) =>
        answer({
          status: "error",
          denied: e.code === e.PERMISSION_DENIED,
          error: e.code === e.PERMISSION_DENIED ? tr("AlwyChat isn't allowed to use your location") : tr("Couldn't find your location ({message})", { message: e.message }),
        }),
      { enableHighAccuracy: true, timeout: 20_000 },
    );
  }

  async function sendLocationDraft() {
    const d = locationDraft;
    if (d?.status !== "ready") return;
    locationDraft = null;
    const at = geoUri(d.coords.latitude, d.coords.longitude, d.coords.accuracy);
    await answering((box, reply) => sendLocation(box.id, at, "", reply), title);
  }
  const locating = $derived(!!locationDraft);
  $effect(() => {
    if (locating) return closeOnBack(() => (locationDraft = null));
  });
  $effect(() => {
    if (formatting) return closeOnBack(() => (formatting = false));
  });
  let pollOpen = $state(false);
  $effect(() => {
    if (attachOpen) return closeOnBack(() => (attachOpen = false));
  });
  $effect(() => {
    if (pollOpen) return closeOnBack(() => (pollOpen = false));
  });
  $effect(() => {
    if (pinsOpen) return closeOnBack(() => (pinsOpen = false));
  });

  async function setPin(eventId: string, pin: boolean) {
    try {
      await pinMessage(room.id, eventId, pin);
    } catch (e) {
      flash(pin ? tr("Couldn't pin it: {e}", { e: friendlyError(e) }) : tr("Couldn't unpin it: {e}", { e: friendlyError(e) }));
    }
  }

  async function showPin(eventId: string) {
    if (!(await tl.reveal(eventId))) {
      flash(tr("That message is too far back to show"));
      return;
    }
    await tick();
    jumpTo(eventId);
  }

  function onPinBanner() {
    if (!shownPin) return;
    void showPin(shownPin.event_id);
    pinIndex = (pinIndex + 1) % pins.length;
  }

  let searchOpen = $state(false);
  let mediaOpen = $state(false);
  $effect(() => {
    if (searchOpen) return closeOnBack(() => (searchOpen = false));
  });
  $effect(() => {
    if (mediaOpen) return closeOnBack(() => (mediaOpen = false));
  });

  // The search stays as it was (words, filter, results, place in the list) after opening one of
  // its results: a bar above the messages, and Android's back, lead to the list again.
  let search = $state.raw<MessageSearch | null>(null);
  let searchTop = $state(0);
  let fromSearch = $state(false);
  function openSearch() {
    if (!fromSearch) searchTop = 0;
    search ??= new MessageSearch(room.id);
    searchOpen = true;
  }
  function openResult(eventId: string, top: number) {
    searchTop = top;
    fromSearch = true;
    void showMessage(eventId);
  }
  $effect(() => {
    if (fromSearch && !searchOpen) return closeOnBack(() => (searchOpen = true), { escape: false });
  });
  $effect(() => {
    void roomId;
    return () => {
      search = null;
      fromSearch = searchOpen = mediaOpen = datesOpen = false;
    };
  });

  // Following a quote remembers the reply it was in: the down button goes back there first.
  // Several in a row work like a stack.
  let cameFrom = $state.raw<string[]>([]);
  /** Moving there by itself: what goes by isn't "passed". */
  let following: object | null = null;
  async function goTo(eventId: string, wayBack: string[]) {
    const mine = {};
    following = mine;
    const from = target;
    const going = thread ? jumpTo(eventId) : showMessage(eventId);
    // (Jumping anywhere else forgets the way back.)
    cameFrom = wayBack;
    await going;
    // A short smooth scroll goes on for a moment.
    setTimeout(() => {
      if (following !== mine) return;
      following = null;
      if (from === target) forgetPassed();
    }, 900);
  }
  const followQuote = (reply: string, quoted: string) => void goTo(quoted, [...cameFrom.filter((id) => id !== reply), reply]);
  const backToReply = () => void goTo(cameFrom.at(-1)!, cameFrom.slice(0, -1));

  /** Scrolled back down to a reply by hand (or it never left the screen): no way back needed. */
  function forgetPassed() {
    if (!cameFrom.length || following || !scroller) return;
    if (atBottom && !tl.focused) return void (cameFrom = []);
    const bottom = scroller.getBoundingClientRect().bottom - 24;
    let left = cameFrom;
    while (left.length) {
      const el = scroller.querySelector(`[data-event="${CSS.escape(left.at(-1)!)}"]`);
      // Not there: further down than what's loaded.
      if (!el || el.getBoundingClientRect().top > bottom) break;
      left = left.slice(0, -1);
    }
    if (left.length !== cameFrom.length) cameFrom = left;
  }
  $effect(() => {
    void target;
    return () => {
      // Another chat: a jump still settling here is none of its business.
      cameFrom = [];
      following = null;
      holdStop?.();
      jumpHold = 0;
    };
  });

  // ── The sound that plays ──
  // The next voice message right after this one plays by itself, if nobody listened to it yet.
  function nextVoice(key: string) {
    const at = rows.findIndex((r) => r.kind === "message" && r.msg.item_id === key);
    const row = at < 0 ? undefined : rows.slice(at + 1).find((r) => r.kind === "message");
    if (row?.kind !== "message") return null;
    const { msg } = row;
    const c = msg.content;
    if (c.kind !== "audio" || !c.is_voice || msg.is_own || played.has(msg.item_id)) return null;
    return { key: msg.item_id, source: eventMediaUrl(c.media), durationMs: c.duration_ms, title: msg.sender_name, voice: true, place: target };
  }
  $effect(() => playback.host(target, nextVoice));

  /** The message playing in this chat (in a thread: or in the chat under it). */
  const sound = $derived.by(() => {
    const t = playback.track;
    return t && typeof t.source === "string" && (t.place === target || t.place === room.id) ? t : null;
  });
  const soundKey = $derived(sound?.key ?? null);
  const soundHere = $derived(sound?.place === target);
  // Deleted, or disappeared, while it played.
  $effect(() => {
    if (!soundKey || !soundHere) return;
    const e = tl.entries.find((e) => e.type === "message" && e.item_id === soundKey);
    if (e?.type === "message" && (e.content.kind !== "audio" || expired(e))) untrack(() => playback.stop());
  });
  let soundInView = $state(true);
  $effect(() => {
    void shown;
    const el = soundKey && soundHere ? scroller.querySelector(`[data-event="${CSS.escape(soundKey)}"]`) : null;
    if (!el) return void (soundInView = false);
    const seen = new IntersectionObserver(([e]) => (soundInView = e.isIntersecting), { root: scroller, rootMargin: "-24px 0px 0px" });
    seen.observe(el.querySelector(".voice") ?? el);
    return () => seen.disconnect();
  });
  /** The sound whose bar shows: playing out of sight. Paused from the bar, it stays. */
  let barFor = $state<string | null>(null);
  $effect(() => {
    if (!soundKey || soundInView) barFor = null;
    else if (!playback.paused || playback.busy) barFor = soundKey;
  });
  function toSound() {
    // From a thread, the chat under it has its own bar.
    if (!soundHere) onBack();
    else if (soundKey) void (thread ? jumpTo(soundKey) : showMessage(soundKey));
  }

  /** Show a search result or shared item: in the loaded messages if it's there, else around it. */
  async function showMessage(eventId: string) {
    cameFrom = [];
    searchOpen = false;
    mediaOpen = false;
    chatMenuOpen = false;
    await tick();
    if (tl.entries.some((e) => e.type === "message" && e.item_id === eventId)) return void (await jumpTo(eventId));
    // Older pages, or a timeline opened around it: then to it, every time (the effects below
    // skipped a second jump to the same message).
    const from = room.id;
    const jump = {};
    finding = jump;
    try {
      await chat.jump(from, eventId);
      await tick();
      jumpedTo = tl.focused;
      const found = await jumpTo(eventId);
      if (!found && finding === jump && from === room.id && !tl.error) contextMenu.flash(tr("That message couldn't be found"));
    } finally {
      if (finding === jump) finding = null;
    }
  }
  /** The jump being made to a message that isn't loaded yet (each one is its own object). */
  let finding = $state.raw<object | null>(null);

  // A timeline opened on a message: bring it into view once loaded.
  let jumpedTo: string | null = null;
  $effect(() => {
    const target = tl.focused;
    if (!target || !tl.loaded || jumpedTo === target) return;
    jumpedTo = target;
    tick().then(() => jumpTo(target));
  });
  $effect(() => {
    if (!tl.focused) jumpedTo = null;
  });
  // Or found among the latest messages.
  $effect(() => {
    const target = tl.revealed;
    if (!target) return;
    tl.revealed = null;
    tick().then(() => jumpTo(target));
  });

  /** Until then (ms), a jump is in progress: the view isn't pulled back to the newest. */
  let jumpHold = 0;
  async function jumpTo(eventId: string): Promise<boolean> {
    jumpHold = Date.now() + 3000;
    atBottom = false;
    followUntil = 0;
    // Its row (a photo inside an album is found by the album's row), drawn if it wasn't.
    const find = () => rows.findIndex((r) => r.kind === "message" && (r.msg.item_id === eventId || r.album?.some((m) => m.item_id === eventId)));
    // A timeline just opened around it can still be empty: `openChat` returns before its
    // first messages arrive (the jump found nothing and the chat stayed at the bottom of
    // that part, below the message).
    const waitUntil = Date.now() + 5000;
    let at = find();
    while (at < 0 && Date.now() < waitUntil) {
      await new Promise((r) => setTimeout(r, 50));
      at = find();
    }
    jumpHold = Date.now() + 3000;
    const row = rows[at];
    if (row?.kind !== "message") return false;
    if (rows.length - at > limit) {
      limit = rows.length - at + 20;
      await tick();
    }
    // After the window's widening two frames later (it would move the rows under us).
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const el = scroller.querySelector<HTMLElement>(`[data-event="${CSS.escape(row.msg.item_id)}"]`);
    if (!el) {
      holdInView(row.msg.item_id, 0);
      return true;
    }
    // Far away: straight there (a long smooth scroll got cut short by rows being drawn).
    const far = Math.abs(el.getBoundingClientRect().top - scroller.getBoundingClientRect().top) > scroller.clientHeight * 2;
    el.scrollIntoView({ behavior: far ? "instant" : "smooth", block: "center" });
    el.animate([{ background: "rgb(123 92 255 / 0.25)" }, { background: "transparent" }], {
      duration: 1200,
      easing: "ease-out",
    });
    holdInView(row.msg.item_id, far ? 0 : 600);
    return true;
  }

  /** "Latest" from a message opened around (search, reply quote): back to the live chat, at
   *  its newest message. The jump's hold kept the view where it was (and the scroll position
   *  of the older part stayed with the new list). */
  async function goLatest() {
    fromSearch = false;
    cameFrom = [];
    holdStop?.();
    jumpHold = 0;
    await tl.latest();
    await tick();
    atBottom = true;
    followUntil = Date.now() + 2000;
    scroller.scrollTop = 0;
  }

  /** After a jump, keep the message in the middle for a few seconds: photos and link cards
   *  between it and the newest message finish loading and grow, and the bottom-up list pushed
   *  the message out of view (a search result landed days away from it). Touching or scrolling
   *  lets go at once. */
  let holdStop: (() => void) | null = null;
  function holdInView(eventId: string, delay: number) {
    holdStop?.();
    const begin = performance.now() + delay;
    const until = begin + 4000;
    jumpHold = Date.now() + delay + 4000;
    let frame = 0;
    const inputs = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
    const stop = () => {
      cancelAnimationFrame(frame);
      for (const t of inputs) window.removeEventListener(t, stop, true);
      if (holdStop === stop) holdStop = null;
    };
    holdStop = stop;
    for (const t of inputs) window.addEventListener(t, stop, { capture: true, passive: true });
    const step = (now: number) => {
      if (now > until || !scroller?.isConnected) return stop();
      if (now >= begin) {
        const el = scroller.querySelector<HTMLElement>(`[data-event="${CSS.escape(eventId)}"]`);
        if (el) {
          const box = scroller.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          // Its middle to the list's middle (a message taller than the screen: its top).
          const drift = r.height > box.height ? r.top - box.top - 8 : r.top + r.height / 2 - (box.top + box.height / 2);
          if (Math.abs(drift) > 4) scroller.scrollTop += drift;
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  $effect(() => () => holdStop?.());

  function replyText(msg: MessageEntry) {
    const c = msg.content;
    if ("body" in c && c.body) return c.body;
    if ("label" in c) return c.label;
    if (c.kind === "image") return tr("📷 Photo");
    if (c.kind === "video") return tr("🎬 Video");
    if (c.kind === "file") return `📄 ${c.filename}`;
    if (c.kind === "audio") return c.is_voice ? tr("🎤 Voice message") : `🎵 ${c.filename}`;
    return tr("Message");
  }

  const typingText = $derived.by(() => {
    const t = chat.typing;
    if (t.length === 0 || thread) return null;
    if (room.is_dm) return tr("is typing…");
    if (t.length === 1) return tr("{value} is typing", { value: t[0] });
    if (t.length === 2) return tr("{value} and {value2} are typing", { value: t[0], value2: t[1] });
    return tr("Several people are typing");
  });
</script>

<header class="chat-header" data-tauri-drag-region="deep">
  {#if selected}
  {@const a = selectionActions}
  <button class="back always" onclick={() => (selected = null)} aria-label={tr("Cancel")} title={tr("Cancel")}><X size={24} /></button>
  <strong class="title select-count">{trn(selected.size, "{n} selected", "{n} selected")}</strong>
  <button class="chat-menu-button" disabled={!a.copy} onclick={() => selectionDo(a.copy)} aria-label={tr("Copy text")} title={tr("Copy text")}><CopyIcon size={20} /></button>
  <button class="chat-menu-button" disabled={!a.forward} onclick={() => selectionDo(a.forward)} aria-label={tr("Forward")} title={tr("Forward")}><ForwardIcon size={20} /></button>
  <button class="chat-menu-button" disabled={!a.save} onclick={() => selectionDo(a.save)} aria-label={tr("Save to gallery")} title={tr("Save to gallery")}><Download size={20} /></button>
  <button class="chat-menu-button danger" disabled={!a.delete} onclick={() => selectionDo(a.delete)} aria-label={tr("Delete")} title={tr("Delete")}><Trash2 size={20} /></button>
  {:else}
  {#if !isBubble || thread}<button class="back" class:always={!!thread} onclick={onBack} aria-label={tr("Back")} title={tr("Back")}><ChevronLeft size={26} /></button>{/if}
  {#if thread}
  <span class="title thread-title">
    <strong>{tr("Thread")}</strong>
    <span class="sub">{title}</span>
  </span>
  {:else}
  <button class="who" class:fit={hasTitlebar} onclick={() => (chatMenuOpen = true)} oncontextmenu={(e) => nav.chatMenu(e, room, () => (chatMenuOpen = true))} aria-label={tr("Chat settings")}>
    <Avatar name={room.name} mxc={room.avatar} size={40} saved={saved.is(room.id)} />
    <span class="title">
      <strong>{title}</strong>
      {#if narrow.current && connection.shown}
        <!-- Phones: the chat list's bar isn't on screen. -->
        <span class="sub">{connection.shown === "connecting" ? tr("Connecting…") : tr("Waiting for network…")}</span>
      {:else if chat.style?.disappearing && !thread}
        <span class="sub"><Timer size={12} /><span>{tr("Disappearing messages: {time}", { time: disappearLabel(chat.style.disappearing.timer_ms) })}</span></span>
      {:else if saved.is(room.id)}
        <span class="sub"><span>{tr("Notes only you can see")}</span></span>
      {:else if status}
        <span class="sub" class:online={presence.online(room.dm_user)} title={status}><span>{status}</span></span>
      {:else if room.is_encrypted}
        <span class="sub"><Lock size={12} /><span>{narrow.current ? tr("Encrypted") : tr("End-to-end encrypted")}</span></span>
      {/if}
    </span>
  </button>
  {#if isBubble}
  <!-- Calls run in the app: a bubble offers to open the chat there instead. -->
  <button class="chat-menu-button" onclick={() => void leaveBubble({ roomId: room.id })} aria-label={tr("Open in AlwyChat")} title={tr("Open in AlwyChat")}><Maximize2 size={20} /></button>
  {:else if !saved.is(room.id) && !blockedPerson}
  <button class="chat-menu-button" onclick={() => call.start(room, false)} aria-label={tr("Voice call")} title={tr("Voice call")}><Phone size={20} /></button>
  <button class="chat-menu-button" onclick={() => call.start(room, true)} aria-label={tr("Video call")} title={tr("Video call")}><Video size={22} /></button>
  {/if}
  {/if}
  {/if}
</header>
{#if !thread}<CallBanner />{/if}
{#if chat.style?.countdowns.length && !thread && !selected}
  <CountdownStrip items={chat.style.countdowns} onManage={() => (datesOpen = true)} />
{/if}
{#if historyOpen && !thread}
  {#key room.id}<TimelineStrip roomId={room.id} onClose={() => (historyOpen = false)} onJump={(id) => void showMessage(id)} />{/key}
{/if}
{#if mySharing && !thread}
  {@const stopFailed = !!mySharing.stopping && liveLocation.stopFailed.includes(room.id)}
  <div class="live-bar" class:trouble={stopFailed || (liveLocation.denied && !mySharing.stopping)} transition:fly={{ y: -6, duration: 140 }}>
    <span class="live-dot"></span>
    {#if stopFailed}
      <span>{tr("Your location still shows as live: stopping it didn't get through yet.")}</span>
      <button type="button" class="soft" onclick={() => liveLocation.stop(room.id)}>{tr("Try again")}</button>
    {:else if mySharing.stopping}
      <span>{tr("Stopping your live location…")}</span>
    {:else if liveLocation.denied}
      <span>{tr("Your position is no longer sent: AlwyChat isn't allowed to use your location.")}</span>
      <button type="button" class="soft" onclick={fixLocation}>{isAndroid ? tr("Open settings") : tr("Try again")}</button>
      <button type="button" onclick={() => liveLocation.stop(room.id)}>{tr("Stop")}</button>
    {:else}
      <span>{mySharing.endsAt - Date.now() > 20 * 3600_000 ? tr("Sharing your live location until you stop") : tr("Sharing your live location until {time}", { time: untilTime(mySharing.endsAt) })}</span>
      <button type="button" onclick={() => liveLocation.stop(room.id)}>{tr("Stop")}</button>
    {/if}
  </div>
{/if}
{#if shownPin && !thread}
  <div class="pin-banner" transition:fade={{ duration: 150 }}>
    <button class="pin-main" onclick={onPinBanner}>
      <Pin size={16} />
      <span class="pin-text">
        <small>{tr("Pinned{value}", { value: pins.length > 1 ? ` · ${(pinIndex % pins.length) + 1}/${pins.length}` : "" })}</small>
        <span><strong>{tr("{name}:", { name: shownPin.sender_name })}</strong> {coreText(shownPin.preview)}</span>
      </span>
    </button>
    <button class="pin-list" onclick={() => (pinsOpen = true)} aria-label={tr("All pinned messages")}><List size={18} /></button>
  </div>
{/if}
{#if fromSearch && !thread}
  <div class="found-bar" transition:fade={{ duration: 120 }}>
    <button class="found-back" onclick={() => (searchOpen = true)}>
      <ChevronLeft size={20} />
      <span>{tr("Results for “{words}”", { words: search?.query.trim() ?? "" })}</span>
    </button>
    <button class="pin-list" onclick={() => (fromSearch = false)} aria-label={tr("Close search")} title={tr("Close search")}><X size={18} /></button>
  </div>
{/if}
{#if readersOf}
  <ReadersSheet {readers} onClose={() => (readersOf = null)} />
{/if}
{#if fileFor && fileFor.content.kind === "file"}
  {@const msg = fileFor}
  <FileSheet
    filename={fileFor.content.filename}
    onPick={(action) => onFileAction(msg, action)}
    onClose={() => (fileFor = null)}
  />
{/if}
{#if actionFor}
  <MessageActions
    msg={actionFor.msg}
    quickReaction={QUICK_REACTION}
    choices={REACTION_CHOICES}
    actions={actionsFor(actionFor.msg, actionFor.album, actionFor.link)}
    onClose={() => (actionFor = null)}
  />
{/if}
{#if pollOpen && lazy.PollCreator.C}
  <lazy.PollCreator.C box={waiting} onClose={() => ((pollOpen = false), focusField())} />
{/if}
{#if pinsOpen}
  <Page title={tr("Pinned messages")} onClose={() => (pinsOpen = false)}>
    <ul class="pins">
      {#each pins as p (p.event_id)}
        <li>
          <button class="pin-item" onclick={() => ((pinsOpen = false), void showPin(p.event_id))}>
            <strong>{p.sender_name}</strong>
            <span>{coreText(p.preview)}</span>
          </button>
          {#if chat.pins.can_pin}
            <button class="unpin" onclick={() => setPin(p.event_id, false)} aria-label={tr("Unpin")}><PinOff size={18} /></button>
          {/if}
        </li>
      {/each}
    </ul>
  </Page>
{/if}
{#if room.in_call.length && call.roomId !== room.id && !thread}
  <button class="call-banner" onclick={() => call.start(room, false)} transition:fade={{ duration: 150 }}>
    <span class="call-dot"></span>
    <span>{tr("{length} in the call", { length: room.in_call.length })}</span>
    <strong>{tr("Join")}</strong>
  </button>
{/if}
{#if datesOpen && lazy.CountdownsPage.C}
  <lazy.CountdownsPage.C roomId={room.id} onClose={() => (datesOpen = false)} />
{/if}
{#if emotesOpen && lazy.EmotesPage.C}
  <lazy.EmotesPage.C onClose={closeEmotes} />
{/if}
{#if customizeOpen && lazy.CustomizePage.C}
  <lazy.CustomizePage.C roomId={room.id} onClose={() => (customizeOpen = false)} />
{/if}
{#if chatMenuOpen && lazy.ChatSettingsPage.C}
  <lazy.ChatSettingsPage.C
    roomId={room.id}
    hd={chatHd}
    onChooseHd={chooseHd}
    onSharedMedia={() => (mediaOpen = true)}
    onSearch={openSearch}
    onHistory={() => ((chatMenuOpen = false), (historyOpen = true))}
    onClose={() => (chatMenuOpen = false)}
    onLeft={() => ((chatMenuOpen = false), onBack?.())}
  />
{/if}

{#if sound && barFor === sound.key}
  <!-- Over the first messages, which don't move. -->
  <div class="over-messages">
    <div class="sound-bar" transition:fade={{ duration: 140 }}>
      <button class="sound-button" onclick={() => playback.toggle(sound)} aria-label={playback.busy ? tr("Loading…") : playback.paused ? tr("Play") : tr("Pause")} title={playback.paused ? tr("Play") : tr("Pause")}>
        {#if playback.busy}<span class="spinner small"></span>{:else if playback.paused}<Play size={16} fill="currentColor" />{:else}<Pause size={16} fill="currentColor" />{/if}
      </button>
      <button class="sound-text" onclick={toSound} title={tr("Go to this message")}>
        <span>{playback.paused && !playback.busy ? tr("Paused: {name} · {time}", { name: sound.title, time: minutes(Math.round(playback.current) * 1000) }) : tr("Playing: {name} · {time}", { name: sound.title, time: minutes(Math.round(playback.current) * 1000) })}</span>
      </button>
      <button class="sound-button" onclick={() => playback.stop()} aria-label={tr("Stop playing")} title={tr("Stop playing")}><X size={18} /></button>
      <span class="sound-line" style:width="{playback.progress * 100}%"></span>
    </div>
  </div>
{/if}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="scroller"
  bind:this={scroller}
  onscroll={onScroll}
  ontouchstart={dragStart}
  ontouchmove={dragMove}
  onmousedown={keepKeyboardOnBubble}
>
  {#if dragging}
    <div class="drop-hint" transition:fade={{ duration: 120 }}>{tr("Drop to add")}</div>
  {/if}
  <div class="timeline" class:wide>
    {#if tl.olderFailed}
      <p class="center error">
        {tr("Couldn't load older messages.")}
        <button class="retry" onclick={() => tl.older()}>{tr("Retry")}</button>
      </p>
    {/if}
    {#if tl.loadingOlder}
      <div class="spinner" aria-label={tr("Loading older messages")}></div>
    {/if}

    {#each shown as row (row.key)}
      {#if row.kind === "message"}
        {@const isSelected = !!selected?.has(row.msg.item_id)}
        <div data-event={row.msg.item_id} class="msg-row" class:selecting={!!selected} class:selected={isSelected}
          class:being-edited={editing?.item_id === row.msg.item_id} class:dimmed={!!editing && editing.item_id !== row.msg.item_id}>
          {#if selected}
            <!-- While selecting, a tap anywhere on the row picks it (the bubble's own taps wait). -->
            <button
              class="select-hit"
              disabled={!selectable(row.msg)}
              onclick={() => toggleSelect(row.msg)}
              aria-pressed={isSelected}
              aria-label={isSelected ? tr("Unselect") : tr("Select")}
            >
              <span class="select-mark">{#if isSelected}<Check size={14} strokeWidth={3} />{/if}</span>
            </button>
          {/if}
          <!-- One message that fails to draw mustn't take the whole conversation with it. -->
          <svelte:boundary onerror={(e) => console.warn("message", row.msg.item_id, e)}>
          <MessageBubble
            msg={row.msg}
            first={row.first}
            last={row.last}
            showSender={!room.is_dm}
            {wide}
            quickReaction={QUICK_REACTION}
            reactionChoices={REACTION_CHOICES}
            onReact={(key) => react(row.msg, key)}
            onReply={() => startReply(row.msg)}
            onJumpTo={(id) => followQuote(row.msg.item_id, id)}
            onUnlock={() => (encryption.sheetOpen = true)}
            onEdit={() => startEdit(row.msg)}
            onDelete={() => (confirmDelete = [row.msg])}
            onHistory={() => showHistory(row.msg)}
            album={row.album}
            onOpenMedia={(i) => openMedia(row.album ?? [row.msg], i)}
            onSaveFile={() => (fileFor = row.msg)}
            onSaveToGallery={() => saveVisualMedia(row.album ?? [row.msg])}
            pinned={chat.pins.can_pin ? pinnedIds.has(row.msg.item_id) : null}
            onPin={(pin) => setPin(row.msg.item_id, pin)}
            roomId={target}
            onThread={thread ? undefined : () => (threadRoot = row.msg.item_id)}
            onForward={actionsFor(row.msg, row.album).forward}
            onSelect={selectable(row.msg) ? () => startSelect(row.msg) : undefined}
            onLongPress={(link) => (actionFor = { msg: row.msg, album: row.album, link })}
            onCopy={actionsFor(row.msg, row.album).copy}
            onCopyLink={copyText}
            onProfile={room.is_dm ? undefined : (user) => (call.profile = user)}
            onPersonMenu={(e, userId, name, isMe) => personMenu(e, { userId, name }, { isMe, roomId: room.id, onMention: isMe ? undefined : () => insertMention(name) })}
            now={clock}
            onSeen={() => (readersOf = row.album?.at(-1) ?? row.msg)}
          />
          {#if editing?.item_id === row.msg.item_id}<span class="edit-tag"><Pencil size={12} />{tr("Editing")}</span>{/if}
          {#snippet failed()}<p class="broken">{tr("Couldn't show this message")}</p>{/snippet}
          </svelte:boundary>
        </div>
      {:else if row.kind === "day"}
        <div class="day"><span>{row.label}</span></div>
      {:else if row.kind === "notice"}
        <p class="center notice">
          {noticeText(row.notice)}{#if row.action === "theme" && !thread}{" · "}<button class="notice-link" onclick={() => (customizeOpen = true)}>{tr("Change")}</button>{/if}{#if row.notice.what === "missed_call" && room.is_dm && !thread && !isBubble && !blockedPerson}{" · "}<button class="notice-link" onclick={() => call.start(room, false)}>{tr("Call back")}</button>{/if}
        </p>
      {:else if row.kind === "unread"}
        <div class="unread"><span>{tr("New messages")}</span></div>
      {:else if row.kind === "start" && !thread}
        {#if room.predecessor}
          <p class="center notice">
            {tr("This chat continues an older version of it.")}
            <button class="notice-link" onclick={() => room.predecessor && nav.openChat(room.predecessor)}>{tr("See older messages")}</button>
          </p>
        {:else}
          <p class="center notice">{tr("This is the beginning of {name} ✨", { name: title })}</p>
        {/if}
      {/if}
    {/each}

    {#if !tl.loaded && !tl.error}
      <!-- Still opening (shown after a moment: most chats are there at once). -->
      <div class="skeleton" role="status" aria-label={tr("Loading…")}>
        {#each [46, 62, 30, 54, 38, 68] as width, i (i)}<span class:mine={i === 2 || i === 3} style:width="{width}%"></span>{/each}
      </div>
    {/if}
    {#if tl.loaded && rows.length === 0 && tl.atStart}
      <p class="center notice">{tr("No messages yet. Say hi 👋")}</p>
    {/if}

    {#if typingText}
      <div class="typing" transition:fade={{ duration: 150 }}>
        <span class="dots"><i></i><i></i><i></i></span>
        {typingText}
      </div>
    {/if}
  </div>
</div>

<!-- On top of the messages, just above whatever is under them (a reply, waiting photos…). -->
<div class="over-messages">
  {#if finding}
    <div class="finding" role="status" in:fade={{ duration: 150, delay: 350 }} out:fade={{ duration: 100 }}>
      <span class="spinner small"></span>{tr("Finding the message…")}
    </div>
  {/if}
  {#if cameFrom.length}
    <button class="latest way-back" onclick={backToReply} title={tr("Back to the reply you came from")} transition:fade={{ duration: 150 }}>
      <ArrowDown size={16} /> {tr("Back to the reply")}
      {#if newBelow}<span class="fresh-count">{newBelow > 99 ? "99+" : newBelow}</span>{/if}
    </button>
  {:else if tl.focused}
    <button class="latest" onclick={() => void goLatest()} transition:fade={{ duration: 150 }}>
      <ArrowDown size={16} /> {tr("Latest")}
    </button>
  {:else if (scrolledUp || newBelow) && !thread}
    <button class="to-bottom" class:fresh={newBelow} onclick={toBottom} aria-label={newBelow ? tr("New messages below") : tr("Back to the newest messages")} title={newBelow ? tr("New messages below") : tr("Back to the newest messages")} transition:fade={{ duration: 150 }}>
      <ArrowDown size={20} />
      {#if newBelow}<span class="fresh-count">{newBelow > 99 ? "99+" : newBelow}</span>{/if}
    </button>
  {/if}
</div>
<div class="spoken" aria-live="polite">{isUp(spokenSent) ? "" : spoken}</div>
{#if !thread}<CallDock inChat />{/if}
{#if room.successor && !thread}
  <div class="moved">
    <p>{tr("This chat was upgraded. The conversation continues in its new version.")}</p>
    <button class="m-btn" disabled={movingOn} onclick={goToSuccessor}>{movingOn ? tr("Joining…") : tr("Go to the new chat")}</button>
    {#if moveError}<p class="m-error">{moveError}</p>{/if}
  </div>
{:else if blockedPerson && !thread}
  <div class="moved">
    <p>{tr("You blocked {name}. You won't see their messages.", { name: title })}</p>
    <button class="m-btn" onclick={() => void blocked.set(blockedPerson, false).catch((e) => flash(friendlyError(e)))}>{tr("Unblock")}</button>
  </div>
{:else if room.can_send === false}
  <div class="moved"><p>{tr("Only admins can write here.")}</p></div>
{:else}
<form class="composer" onsubmit={send}>
  {#if tl.error}
    <div class="load-error" role="alert">
      <TriangleAlert size={18} />
      <span>{friendlyError(tl.error)}</span>
      <button type="button" onclick={() => tl.retry()}>{tr("Retry")}</button>
    </div>
  {/if}
  {#if editing}
    <div class="replying editing" transition:fly={{ y: 8, duration: 160 }}>
      <span class="mode"><Pencil size={16} /></span>
      <div>
        <strong>{"caption" in editing.content ? tr("Editing caption") : tr("Editing message")}</strong>
        <span>{editableText(editing)}</span>
      </div>
      <button type="button" onclick={cancelEdit} aria-label={tr("Cancel edit")}><X size={18} /></button>
    </div>
  {:else if replyTo}
    <div class="replying" transition:fly={{ y: 8, duration: 160 }}>
      <span class="mode"><Reply size={16} /></span>
      <div>
        <strong>{replyTo.is_own ? tr("Replying to yourself") : tr("Replying to {value}", { value: replyTo.sender_name })}</strong>
        <span>{replyText(replyTo)}</span>
      </div>
      <button type="button" onclick={() => (waiting.replyTo = null)} aria-label={tr("Cancel reply")}><X size={18} /></button>
    </div>
  {/if}
  {#if shareWaits}
    <div class="shared-line">
      <Share2 size={16} />
      <span>{tr("Shared from another app")}</span>
      <button type="button" onclick={changeShareChat}>{tr("Change chat")}</button>
    </div>
  {/if}
  {#each waiting.voices as voice (voice)}
    <div class="kept-voice" transition:fly={{ y: 8, duration: 160 }}>
      <span class="mode"><Mic size={16} /></span>
      <div>
        <strong>{tr("Voice message not sent")}</strong>
        <VoicePlayer recording={voice.blob} id={voice.id} durationMs={voice.durationMs} waveform={voice.waveform} own={false} place={target} />
      </div>
      <button type="button" onclick={() => void deleteRecording(voice)} aria-label={tr("Delete recording")} title={tr("Delete recording")}><Trash2 size={18} /></button>
      <button type="button" class="go" onclick={() => void sendRecording(waiting, voice)} aria-label={tr("Send voice message")} title={tr("Send voice message")}><SendHorizontal size={18} /></button>
    </div>
  {/each}
  {#if pending.length}
    <div class="pending" transition:fly={{ y: 8, duration: 160 }}>
      {#each pending as p (p)}
        <div class="pending-item" class:too-big={isTooBig(p)} role="group" aria-label={p.name} oncontextmenu={(e) => pendingMenu(e, p)}>
          {#if editable(p) && touchKeyboard}
            <!-- A tap on the photo opens the editor (the pencil says so). -->
            <button type="button" class="pending-photo" onclick={() => (editingPhoto = p)} tabindex="-1" aria-hidden="true"><img src={p.url} alt="" /></button>
          {:else if p.url ?? p.preview}
            <img src={p.url ?? p.preview} alt="" />
          {:else}
            <span class="pending-file">
              {#if p.mime.startsWith("video/")}<Film size={24} />{:else}<FileIcon size={24} />{/if}
              <small>{p.name}</small>
            </span>
          {/if}
          {#if p.saving}<span class="pending-saving" role="status" aria-label={tr("Getting it ready…")}><span class="spinner small"></span></span>{/if}
          {#if p.preview}
            <span class="pending-play"><Play size={18} fill="currentColor" /></span>
            {#if p.durationMs}<small class="pending-length">{minutes(p.durationMs)}</small>{/if}
          {/if}
          <button type="button" onclick={() => waiting.remove(p)} aria-label={tr("Remove {name}", { name: p.name })} title={tr("Remove")}><X size={14} /></button>
          {#if editable(p)}
            <button type="button" class="edit-photo" onclick={() => (editingPhoto = p)} aria-label={tr("Edit photo")} title={tr("Edit photo")}><Pencil size={13} /></button>
          {/if}
          {#if canViewOnce(p)}
            <button
              type="button"
              class="view-once"
              class:on={p.viewOnce}
              onclick={() => toggleOnce(p)}
              aria-pressed={!!p.viewOnce}
              aria-label={tr("View once")}
              title={p.viewOnce ? tr("View once: on") : tr("View once: off")}
            >1</button>
          {/if}
        </div>
      {/each}
    </div>
    {#if pending.some((p) => p.viewOnce)}
      <p class="send-status">{pending.length === 1 ? tr("View once: it can only be opened one time.") : tr("View once: the ones with a coloured 1 can only be opened one time.")}</p>
    {/if}
    {#if tooBig.length && serverMax}
      {@const p = tooBig[0]}
      <div class="too-big-notice" role="alert" transition:fly={{ y: 8, duration: 160 }}>
        <TriangleAlert size={18} />
        <div>
          {#if shrinking}
            <strong>{tr("Making the video smaller… {n}%", { n: Math.round(shrinking.progress * 100) })}</strong>
            <span class="shrink-bar"><span style:width="{shrinking.progress * 100}%"></span></span>
          {:else}
            <strong>{tr("{name} is too big for your server", { name: p.name })}</strong>
            <span>{tr("It's {size}, your server accepts up to {max}.", { size: formatSize(sizeOf(p)), max: formatSize(serverMax) })}</span>
            {#if shrinkError}<span class="shrink-error">{shrinkError}</span>{/if}
          {/if}
        </div>
        <div class="too-big-actions">
          {#if shrinking}
            <button type="button" onclick={() => shrinking?.abort.abort()}>{tr("Cancel")}</button>
          {:else}
            {#if p.mime.startsWith("video/") && canShrinkVideo() && !shrinkError}
              <button type="button" class="primary" onclick={() => shrinkAndSend(p)}>{tr("Make it smaller and send")}</button>
            {/if}
            <button type="button" onclick={() => waiting.remove(p)}>{tr("Remove")}</button>
          {/if}
        </div>
      </div>
    {/if}
  {/if}
  {#if mention.open}
    <MentionSuggestions suggestions={mention.suggestions} index={mention.index} onPick={pickMention} />
  {/if}
  {#if waiting.sending}<p class="send-status">{tr("Sending…")}</p>{/if}
  {#if waiting.error}
    <p class="send-error" role="alert">
      <span>{friendlyError(waiting.error)}</span>
      <button type="button" onclick={() => (waiting.error = null)} aria-label={tr("Close")} title={tr("Close")}><X size={16} /></button>
    </p>
  {/if}
  {#if recorder.recording}
    <div class="bar recording" transition:fade={{ duration: 120 }}>
      <button type="button" class="attach" onclick={() => void deleteRecording()} aria-label={tr("Delete recording")} title={tr("Delete recording")}><Trash2 size={22} /></button>
      <div class="rec">
        <span class="rec-dot"></span>
        <span class="rec-time">{minutes(recorder.elapsedMs)}</span>
        <div class="rec-wave" aria-hidden="true">
          {#each recorder.levels as level, i (i)}
            <span style:height="{Math.max(8, Math.round(level * 100))}%"></span>
          {/each}
        </div>
      </div>
      <button type="button" class="attach" onclick={stopVoice} aria-label={tr("Stop and listen first")} title={tr("Stop and listen first")}><Square size={20} fill="currentColor" /></button>
      <!-- Has the focus on computers: Enter sends (Escape stops, as anywhere). -->
      <button type="button" class="send" use:focusNow onclick={finishVoice} aria-label={tr("Send voice message")} title={tr("Send voice message")}><SendHorizontal size={20} /></button>
    </div>
  {:else}
  {#if formatting}
    <div class="format-bar" transition:fly={{ y: 6, duration: 140 }}>
      <button type="button" onclick={() => wrap("**", "**")} aria-label={tr("Bold")} title={touchKeyboard ? tr("Bold") : `${tr("Bold")} (Ctrl+B)`}><Bold size={18} /></button>
      <button type="button" onclick={() => wrap("*", "*")} aria-label={tr("Italic")} title={touchKeyboard ? tr("Italic") : `${tr("Italic")} (Ctrl+I)`}><Italic size={18} /></button>
      <button type="button" onclick={() => wrap("~~", "~~")} aria-label={tr("Strikethrough")} title={tr("Strikethrough")}><Strikethrough size={18} /></button>
      <button type="button" onclick={() => wrap("`", "`")} aria-label={tr("Code")} title={tr("Code")}><Code size={18} /></button>
      <button type="button" onclick={() => wrap("```\n", "\n```")} aria-label={tr("Code block")} title={tr("Code block")}><SquareCode size={18} /></button>
      <button type="button" onclick={() => linePrefix("> ")} aria-label={tr("Quote")} title={tr("Quote")}><TextQuote size={18} /></button>
      <button type="button" onclick={() => linePrefix("- ")} aria-label={tr("Bulleted list")} title={tr("Bulleted list")}><List size={18} /></button>
      <button type="button" onclick={() => linePrefix("1. ")} aria-label={tr("Numbered list")} title={tr("Numbered list")}><ListOrdered size={18} /></button>
      <button type="button" onclick={() => wrap("[", "](https://)")} aria-label={tr("Link")} title={tr("Link")}><LinkIcon size={18} /></button>
      <button type="button" class="close" onclick={() => (formatting = false)} aria-label={tr("Close formatting")} title={tr("Close formatting")}><X size={18} /></button>
    </div>
  {/if}
  {#if locationDraft}
    <div class="location-confirm" transition:fly={{ y: 6, duration: 140 }}>
      <div class="loc-head">
        <MapPin size={22} />
        <span>
          {#if locationDraft.status === "locating"}{tr("Finding your location…")}
          {:else if locationDraft.status === "error"}{locationDraft.error}
            {#if locationDraft.denied && !isAndroid}
              <small>{isIOS ? tr("Allow it in the iPhone's settings, then try again.") : isTauri ? tr("Allow it in your computer's privacy settings, then try again.") : tr("Allow it for this site in your browser, then try again.")}</small>
            {/if}
          {:else}{tr("Your location")}<small>{locationDraft.coords.latitude.toFixed(5)}, {locationDraft.coords.longitude.toFixed(5)}{locationDraft.coords.accuracy ? ` · ±${Math.round(locationDraft.coords.accuracy)} m` : ""}</small>{/if}
        </span>
        <button type="button" class="plain" onclick={() => (locationDraft = null)}>{tr("Cancel")}</button>
      </div>
      {#if locationDraft.status === "error"}
        <div class="loc-durations">
          {#if locationDraft.denied && isAndroid}
            <button type="button" onclick={() => void systemStatus("appSettings").catch((e) => flash(friendlyError(e)))}>{tr("Open settings")}</button>
          {/if}
          <button type="button" onclick={startLocation}>{tr("Try again")}</button>
        </div>
      {/if}
      {#if locationDraft.status === "ready"}
        <button type="button" class="loc-option" onclick={sendLocationDraft}><MapPin size={18} /> {tr("Send my current location")}</button>
        <!-- A live location belongs to the whole chat: it can't be shared in a thread. -->
        {#if !thread}
          <p class="loc-label">{tr("Share live location")}</p>
          <div class="loc-durations">
            {#each LIVE_DURATIONS as d (d.ms)}
              <button type="button" onclick={() => shareLive(d.ms)}>{d.label}</button>
            {/each}
          </div>
          <small class="loc-note">{tr("Live: your position updates while AlwyChat is open, until the time is up or you tap Stop.")}</small>
        {/if}
      {/if}
    </div>
  {/if}
  <div class="bar">
    {#if (typingMode || hugeText) && !toolsShown}
      <button type="button" class="attach" onclick={() => (toolsShown = true)} aria-label={tr("Show more")}><ChevronRight size={26} /></button>
    {:else}
      <button type="button" class="attach plus" class:open={attachOpen} onclick={() => (attachOpen = !attachOpen)} aria-label={tr("More")} aria-expanded={attachOpen}>
        <CirclePlus size={26} />
      </button>
      {#if isAndroid}
        <button type="button" class="attach spare" onclick={() => (cameraOpen = true)} aria-label={tr("Take a photo")}><Camera size={24} /></button>
      {:else if nativeCamera}
        <button type="button" class="attach spare" onclick={() => takePhoto("photo")} aria-label={tr("Take a photo")}><Camera size={24} /></button>
      {/if}
      <button type="button" class="attach spare" onclick={() => (nativePicker ? pick("media") : openFileInput("image/*,video/*"))} aria-label={tr("Photos and videos")}><Image size={24} /></button>
      <button type="button" class="attach mic" onclick={startVoice} aria-label={tr("Record a voice message")}><Mic size={24} /></button>
    {/if}
    <input
      bind:this={fileInput}
      type="file"
      class="file-input"
      multiple
      tabindex="-1"
      aria-hidden="true"
      onchange={(e) => {
        addFiles(e.currentTarget.files ?? []);
        e.currentTarget.value = "";
      }}
    />
    <div class="field" class:editing={!!editing}>
      <textarea
        bind:this={input}
        bind:value={draft}
        oninput={() => ((toolsShown = false), onInput())}
        onfocus={() => touchKeyboard && (emojiOpen = false)}
        onblur={() => (room && stopTyping(room.id), (mention.query = null))}
        onclick={() => mention.update(input.value, input.selectionStart ?? input.value.length)}
        onpaste={onPaste}
        onkeydown={onKeydown}
        rows="1"
        enterkeyhint={touchKeyboard ? "enter" : "send"}
        placeholder={pending.length ? tr("Add a caption") : tr("Message")}
      ></textarea>
      <button type="button" class="emoji-toggle" class:on={emojiOpen} onclick={toggleEmoji} aria-label={tr("Emoji")} title={tr("Emoji")}><SmilePlus size={22} /></button>
    </div>
    {#if draft.trim() || editing || pending.length}
      <!-- Never takes the focus: the keyboard stays open for the next message. -->
      <button class="send" class:editing={!!editing} aria-label={editing ? tr("Save edit") : tr("Send")} onmousedown={keepFocus} transition:fly={{ x: 8, duration: 140 }}
        >{#if editing}<Check size={20} />{:else}<SendHorizontal size={20} />{/if}</button
      >
    {:else}
      <button
        type="button"
        class="quick"
        aria-label={tr("Send {QUICK_REACTION}", { QUICK_REACTION: QUICK_REACTION })}
        onmousedown={keepFocus}
        title={tr("Send {QUICK_REACTION}", { QUICK_REACTION: QUICK_REACTION })}
        onclick={sendQuick}
      >{QUICK_REACTION}</button>
    {/if}
  </div>
  {#if emojiOpen}
    <!-- The cursor stays in the message on computers: Enter sends, Escape closes the panel. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div onmousedown={(e) => !touchKeyboard && (e.target as Element).closest("button") && e.preventDefault()} transition:fly={{ y: 20, duration: 160 }}><EmojiPicker onPick={insertEmoji} packs={emotes.packs} onCustom={insertCustom} onSticker={sticker} onAdd={() => (emotesOpen = true)} /></div>
  {/if}
  {/if}
</form>
{/if}

{#if attachOpen}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="sheet-backdrop" transition:fade={{ duration: 120 }} onclick={() => (attachOpen = false)}></div>
  <div class="attach-sheet" role="menu" use:pullToClose={{ onClose: () => (attachOpen = false) }} transition:fly={{ y: 40, duration: 200 }}>
    <span class="grabber"></span>
    {#if isAndroid || nativeCamera}
      <button type="button" onclick={() => sheet(() => (isAndroid ? (cameraOpen = true) : takePhoto("photo")))}><Camera size={22} />{tr("Take photo")}</button>
      <button type="button" onclick={() => sheet(() => takePhoto("video"))}><Video size={22} />{tr("Record video")}</button>
    {/if}
    <button type="button" onclick={() => sheet(() => (nativePicker ? pick("media") : openFileInput("image/*,video/*")))}><Image size={22} />{tr("Photo & video library")}</button>
    <button type="button" onclick={() => sheet(() => (nativePicker ? pick("files") : openFileInput("")))}><Paperclip size={22} />{tr("File")}</button>
    <button type="button" onclick={() => sheet(startLocation)}><MapPin size={22} />{tr("Share location")}</button>
    <button type="button" onclick={() => sheet(() => (pollOpen = true))}><ChartBar size={22} />{tr("Poll")}</button>
    <button type="button" onclick={() => sheet(() => (formatting = !formatting))}><Type size={22} />{formatting ? tr("Hide text formatting") : tr("Text formatting")}</button>
  </div>
{/if}

{#if viewer && lazy.MediaViewer.C}
  <lazy.MediaViewer.C items={viewer.items} index={viewer.index} roomId={target} locked={onceOpen} onSeen={(i) => onceOpen && viewOnce.open(target, viewer!.items[i].event_id!)} onClose={() => ((viewer = null), (onceOpen = false))} />
{/if}
{#if searchOpen && search && lazy.ChatSearchPage.C}
  <lazy.ChatSearchPage.C
    {search}
    top={searchTop}
    onPick={openResult}
    onAllMedia={() => ((searchOpen = false), (mediaOpen = true))}
    onClose={() => (searchOpen = fromSearch = false)}
  />
{/if}
{#if mediaOpen && lazy.SharedMediaPage.C}
  <lazy.SharedMediaPage.C roomId={room.id} onShow={showMessage} onClose={() => (mediaOpen = false)} />
{/if}
{#if threadRoot}
  {#key threadRoot}
    <div class="thread-layer" transition:fly={{ x: 48, duration: 200 }}>
      <ChatView {room} thread={threadRoot} onBack={() => (threadRoot = null)} />
    </div>
  {/key}
{/if}
{#if cameraOpen && lazy.CameraView.C}
  <lazy.CameraView.C onShot={addShot} onClose={() => (cameraOpen = false)} onFallback={isAndroid ? () => takePhoto("photo") : undefined} />
{/if}
{#if editingPhoto?.url && lazy.PhotoEditor.C}
  {@const p = editingPhoto}
  <lazy.PhotoEditor.C src={p.url!} onCancel={() => (editingPhoto = null)} onDone={(jpeg) => photoEdited(p, jpeg)} />
{/if}

{#if confirmDelete}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" transition:fade={{ duration: 120 }} onclick={() => (confirmDelete = null)}></div>
  <div class="dialog" role="alertdialog" aria-labelledby="del-title" transition:fly={{ y: 16, duration: 180 }}>
    <h3 id="del-title">{confirmDelete.length > 1 ? trn(confirmDelete.length, "Delete {n} message?", "Delete {n} messages?") : confirmDelete[0].is_own ? tr("Delete this message?") : tr("Delete {name}'s message?", { name: confirmDelete[0].sender_name })}</h3>
    <p>{confirmDelete.every((m) => m.send_state === "failed") ? tr("It was never sent: nobody else has seen it.") : tr("It will be removed for everyone in this chat.")}{#if confirmDelete.length > 1 && confirmDelete.some((m) => !m.is_own)}{" "}{tr("Some of them were written by other people.")}{/if}</p>
    <div class="dialog-buttons">
      <button onclick={() => (confirmDelete = null)}>{tr("Cancel")}</button>
      <button class="danger" onclick={() => doDelete(confirmDelete!)}>{tr("Delete")}</button>
    </div>
  </div>
{/if}

{#if history}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" transition:fade={{ duration: 120 }} onclick={() => (history = null)}></div>
  <div class="dialog" role="dialog" aria-labelledby="hist-title" transition:fly={{ y: 16, duration: 180 }}>
    <h3 id="hist-title">{tr("Edit history")}</h3>
    {#if history.error}
      <p class="error">{history.error}</p>
    {:else if !history.revisions}
      <p>{tr("Loading…")}</p>
    {:else}
      <ol class="revisions">
        {#each history.revisions as rev, i (i)}
          <li class:current={i === history.revisions.length - 1}>
            <small>{i === 0 ? tr("Original version") : tr("Edit {i}", { i: i })}{rev.timestamp ? ` · ${messageStamp(rev.timestamp)}` : ""}</small>
            <span>{rev.text}</span>
          </li>
        {/each}
      </ol>
    {/if}
    <div class="dialog-buttons">
      <button onclick={() => (history = null)}>{tr("Close")}</button>
    </div>
  </div>
{/if}

<style>
  /* A thread covers its chat (the chat pane is its positioning box). */
  .thread-layer {
    position: absolute;
    inset: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .thread-title {
    flex: 1;
  }
  /* Selecting messages: a tap target over each row, with its check circle on the left. */
  .msg-row {
    position: relative;
  }
  .msg-row.selecting {
    padding-left: 36px;
    transition: padding 0.18s var(--ease, ease);
  }
  /* Editing: the message stands out (pink band + "Editing" tag), everything else fades. */
  .msg-row {
    transition: opacity 0.2s var(--ease, ease);
  }
  .msg-row.dimmed {
    opacity: 0.3;
  }
  .msg-row.being-edited {
    border-radius: 12px;
    background: color-mix(in srgb, var(--accent-b) 16%, transparent);
  }
  .edit-tag {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    padding: 0 12px 4px;
    color: var(--accent-b);
    font-size: 0.75rem;
    font-weight: 600;
  }
  .msg-row.selected {
    background: color-mix(in srgb, var(--accent-a) 14%, transparent);
  }
  .select-hit {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    padding: 0 0 0 10px;
    border: 0;
    background: transparent;
    cursor: pointer;
  }
  .select-hit:disabled {
    cursor: default;
  }
  .select-mark {
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--muted);
    color: #fff;
  }
  .select-hit[aria-pressed="true"] .select-mark {
    border-color: transparent;
    background: var(--accent);
  }
  .select-hit:disabled .select-mark {
    opacity: 0.3;
  }
  .select-count {
    flex: 1;
    font-size: 1.05rem;
  }
  .chat-menu-button:disabled {
    opacity: 0.35;
  }
  .chat-menu-button.danger:not(:disabled) {
    color: var(--danger, #e5484d);
  }
  .chat-header {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px calc(16px + var(--window-controls)) 12px 16px;
    border-bottom: 1px solid var(--border);
  }
  /* Phones drawn edge to edge: the status bar already leaves room above, so the header sits
     closer under it (like Messenger). */
  :global(html.edges) .chat-header {
    padding-top: 7px;
  }
  .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .title strong {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .sub {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    font-size: 0.8rem;
    color: var(--muted);
  }
  /* One line, whatever its length. */
  .sub > span {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .sub > :global(svg) {
    flex: none;
  }
  .sub.online {
    color: var(--online);
  }
  .call-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 6px 12px 0;
    padding: 9px 14px;
    border: none;
    border-radius: 14px;
    background: color-mix(in srgb, #31d158 18%, var(--surface));
    text-align: left;
    cursor: pointer;
  }
  .call-banner span:nth-child(2) {
    flex: 1;
  }
  .call-banner strong {
    padding: 4px 12px;
    border-radius: 999px;
    background: #1f9d48;
    color: white;
  }
  .pin-banner {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .pin-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px 8px 16px;
    border: none;
    border-left: 3px solid var(--accent-a);
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .pin-main :global(svg) {
    flex: none;
    color: var(--accent-a);
  }
  .pin-text {
    min-width: 0;
    display: flex;
    flex-direction: column;
    font-size: 0.85rem;
  }
  .pin-text small {
    color: var(--accent-a-text);
    font-weight: 600;
  }
  .pin-text span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .found-bar {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .found-back {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 6px;
    min-width: 0;
    min-height: 40px;
    padding: 4px 12px 4px 10px;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.88rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .found-back span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .found-back :global(svg) {
    flex: none;
  }
  .pin-list,
  .unpin {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    margin-right: 6px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .pins {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .pins li {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--border);
  }
  .pin-item {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 4px;
    border: none;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .pin-item span {
    color: var(--muted);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .call-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #31d158;
  }
  .back {
    display: none;
    place-items: center;
    width: 36px;
    height: 36px;
    margin-left: -6px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  /* Leaving a thread or a selection: always offered. Leaving the chat: only without the list. */
  .back.always {
    display: grid;
    flex: none;
  }
  .back.always:hover {
    background: var(--surface-hover);
  }
  @media (max-width: 720px) {
    .back {
      display: grid;
    }
  }

  .scroller {
    flex: 1;
    display: flex;
    flex-direction: column-reverse;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .timeline {
    padding: 12px 0 8px;
  }
  /* Everyone on the left has no bubbles: over an illustrated theme or a photo, the text gets a
     soft dark panel behind it to stay readable. */
  :global(.chat-pane.scenic) .timeline.wide {
    margin: 8px 8px 0;
    border-radius: 18px;
    /* No backdrop-filter: it would trap fixed-position sheets and menus inside the panel. */
    background: rgb(8 10 18 / 0.62);
  }
  .retry {
    margin-left: 6px;
    padding: 2px 10px;
    border: 1px solid currentColor;
    border-radius: 999px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .broken {
    margin: 2px 16px;
    color: var(--muted);
    font-size: 0.8rem;
    font-style: italic;
  }
  .center {
    margin: 10px 24px;
    text-align: center;
  }
  .notice {
    font-size: 0.82rem;
    color: var(--muted);
  }
  .notice-link {
    padding: 0;
    border: none;
    background: none;
    color: var(--accent-b-text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .error {
    color: var(--danger);
  }
  .day,
  .unread {
    display: flex;
    justify-content: center;
    margin: 16px 0 6px;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .day span {
    padding: 3px 12px;
    border-radius: 999px;
    background: var(--surface-2);
  }
  .unread {
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    color: var(--accent-b-text);
  }
  .unread::before,
  .unread::after {
    content: "";
    flex: 1;
    height: 1px;
    background: currentColor;
    opacity: 0.4;
  }
  .spinner {
    width: 24px;
    height: 24px;
    margin: 8px auto;
    border-radius: 50%;
    border: 3px solid var(--border);
    border-top-color: var(--accent-b);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .file-input {
    position: fixed;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .composer {
    padding: 8px 12px 12px;
    border-top: 1px solid var(--border);
  }
  /* A chat bubble's narrow window: camera and gallery stay in the ⊕ sheet, so the field keeps
     room to type. */
  :global(html.bubble) .attach.spare {
    display: none;
  }
  /* Same on small phones (360 px wide), iPhones up to 402 px (bigger text) and with large text:
     with camera and gallery beside it the field was a few letters wide. */
  .bar {
    container-type: inline-size;
  }
  @container (max-width: 23.5rem) {
    .attach.spare {
      display: none;
    }
  }
  .replying {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 4px 8px;
    padding: 6px 10px;
    border-left: 3px solid var(--accent-a);
    border-radius: 8px;
    background: var(--surface-2);
    font-size: 0.85rem;
  }
  .replying div {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .replying span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--muted);
  }
  /* Replying = violet with a reply arrow; editing = pink with a pencil, tinted, and the field
     outlined, so the two can't be mixed up at a glance. */
  .replying strong {
    color: var(--accent-a);
  }
  .mode {
    display: grid;
    flex: none;
    width: 30px;
    height: 30px;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent-a) 18%, transparent);
    color: var(--accent-a);
  }
  .replying.editing {
    border-left-color: transparent;
    /* (The plain pink left white text at half the contrast it needs.) */
    background: color-mix(in srgb, var(--accent-b) 68%, black);
    color: white;
  }
  .replying.editing strong,
  .replying.editing span,
  .replying.editing button {
    color: white;
  }
  .replying.editing .mode {
    background: rgb(255 255 255 / 0.25);
    color: white;
  }
  .field.editing {
    border-radius: 20px;
    box-shadow: inset 0 0 0 1.5px var(--accent-b);
  }
  .replying button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .send-error {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 8px 6px;
    font-size: 0.8rem;
    color: var(--danger);
  }
  .send-error span {
    flex: 1;
  }
  .send-error button {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    margin: -6px 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .load-error,
  .shared-line {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 4px 8px;
    padding: 8px 8px 8px 12px;
    border-radius: 12px;
    background: var(--surface-2);
    font-size: 0.85rem;
  }
  .load-error {
    background: color-mix(in srgb, var(--danger) 14%, var(--surface-2));
  }
  .load-error > :global(svg) {
    flex: none;
    color: var(--danger);
  }
  .shared-line > :global(svg) {
    flex: none;
    color: var(--accent-a);
  }
  .load-error span,
  .shared-line span {
    flex: 1;
    min-width: 0;
  }
  .load-error button,
  .shared-line button {
    flex: none;
    padding: 7px 14px;
    border: none;
    border-radius: 999px;
    background: var(--surface-hover);
    color: var(--text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .kept-voice {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 4px 8px;
    padding: 6px 8px 6px 10px;
    border-radius: 12px;
    background: var(--surface-2);
    font-size: 0.85rem;
  }
  .kept-voice div {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .kept-voice > button {
    display: grid;
    flex: none;
    width: 40px;
    height: 40px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .kept-voice .go {
    background: var(--accent);
    color: white;
  }
  .skeleton {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    animation: skeleton-in 0.25s 0.3s both;
  }
  .skeleton span {
    height: 38px;
    border-radius: 18px;
    background: var(--surface-2);
  }
  .skeleton .mine {
    align-self: flex-end;
  }
  @keyframes skeleton-in {
    from {
      opacity: 0;
    }
  }
  .bar {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }
  textarea {
    flex: 1;
    max-height: 160px;
    padding: 10px 16px;
    border: none;
    border-radius: 20px;
    background: var(--surface-2);
    color: inherit;
    font: inherit;
    line-height: 1.35;
    resize: none;
    outline: none;
  }
  /* On one line whatever the width: a second line was cut in half. */
  textarea::placeholder {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  /* No scrollbar next to the field (it grows up to max-height, then scrolls silently). */
  textarea {
    scrollbar-width: none;
  }
  textarea::-webkit-scrollbar {
    display: none;
  }
  .send,
  .quick {
    flex: none;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    transition: transform 0.12s var(--ease);
  }
  .send {
    display: grid;
    place-items: center;
    background: var(--accent);
    color: white;
  }
  .send.editing {
    background: var(--accent-b);
  }
  .quick {
    background: none;
    font-size: 1.6rem;
  }
  .send:active,
  .quick:active {
    transform: scale(0.85);
  }
  .typing {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 20px 2px;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .dots {
    display: flex;
    gap: 3px;
    padding: 8px 10px;
    border-radius: 14px;
    background: var(--surface-2);
  }
  .dots i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--muted);
    animation: bounce 1.2s infinite ease-in-out;
  }
  .dots i:nth-child(2) {
    animation-delay: 0.15s;
  }
  .dots i:nth-child(3) {
    animation-delay: 0.3s;
  }
  @keyframes bounce {
    0%,
    60%,
    100% {
      transform: translateY(0);
      opacity: 0.5;
    }
    30% {
      transform: translateY(-4px);
      opacity: 1;
    }
  }
  .over-messages {
    position: relative;
    z-index: 5;
    flex: none;
    height: 0;
  }
  .finding {
    position: absolute;
    bottom: 14px;
    left: 50%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-2);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
    font-size: 0.88rem;
    white-space: nowrap;
    translate: -50% 0;
  }
  :global(.chat-pane.scenic) .finding {
    background: #1c2029;
  }
  .spinner.small {
    width: 16px;
    height: 16px;
    margin: 0;
    border-width: 2px;
  }
  /* For screen readers only. */
  .spoken {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .to-bottom {
    position: absolute;
    right: 16px;
    bottom: 12px;
    display: grid;
    width: 42px;
    height: 42px;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--surface-2);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
    color: var(--text);
    cursor: pointer;
  }
  .to-bottom.fresh {
    border-color: transparent;
    background: var(--accent);
    color: white;
  }
  .fresh-count {
    position: absolute;
    top: -7px;
    right: -5px;
    min-width: 20px;
    padding: 1px 5px;
    border-radius: 999px;
    background: var(--danger);
    color: white;
    font-size: 0.72rem;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  .latest.way-back {
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text);
  }
  :global(.chat-pane.scenic) .latest.way-back,
  :global(.chat-pane.scenic) .sound-bar {
    background: #1c2029;
  }
  .sound-bar {
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    display: flex;
    align-items: center;
    height: 40px;
    padding: 0 6px;
    overflow: hidden;
    border-bottom: 1px solid var(--border);
    background: var(--surface-2);
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.18);
  }
  .sound-button {
    display: grid;
    flex: none;
    width: 40px;
    height: 40px;
    place-items: center;
    padding: 0;
    border: none;
    background: none;
    color: var(--accent-a-text);
    cursor: pointer;
  }
  .sound-button:last-of-type {
    color: var(--muted);
  }
  .sound-text {
    flex: 1;
    min-width: 0;
    height: 40px;
    padding: 0 4px;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .sound-text span {
    display: block;
    overflow: hidden;
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sound-line {
    position: absolute;
    bottom: 0;
    left: 0;
    height: 2px;
    background: var(--accent);
  }
  .latest {
    position: absolute;
    right: 16px;
    bottom: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
    color: white;
    cursor: pointer;
  }
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: rgb(0 0 0 / 0.55);
  }
  .dialog {
    position: fixed;
    left: 50%;
    top: 50%;
    z-index: 51;
    width: min(420px, calc(100vw - 32px));
    max-height: 80vh;
    overflow-y: auto;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 18px;
    background: var(--surface);
    box-shadow: 0 24px 64px rgb(0 0 0 / 0.5);
    translate: -50% -50%;
  }
  .dialog h3 {
    margin: 0 0 8px;
  }
  .dialog p {
    margin: 0;
    color: var(--muted);
  }
  .dialog-buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 18px;
  }
  .dialog-buttons button {
    padding: 9px 16px;
    border: none;
    border-radius: 999px;
    background: var(--surface-2);
    cursor: pointer;
  }
  .dialog-buttons .danger {
    background: var(--danger);
    color: white;
  }
  .revisions {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }
  .revisions li {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--surface-2);
    white-space: pre-wrap;
  }
  .revisions li.current {
    outline: 1px solid var(--accent-a);
  }
  .revisions small {
    color: var(--muted);
  }
  /* Computer apps: only the name is a button, the rest of the header moves the window. */
  .who.fit {
    flex: 0 1 auto;
    margin-right: auto;
  }
  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 6px;
    border: none;
    border-radius: 14px;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .who:hover {
    background: var(--surface-2);
  }
  .chat-menu-button {
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    padding: 0;
    background: none;
    color: var(--accent-a);
    cursor: pointer;
  }
  .chat-menu-button:hover {
    background: var(--surface-2);
  }
  .scroller {
    position: relative;
  }
  .drop-hint {
    position: sticky;
    inset: 0;
    z-index: 10;
    display: grid;
    place-items: center;
    min-height: 100%;
    border: 2px dashed var(--accent-a);
    border-radius: 16px;
    margin: 8px;
    background: rgb(123 92 255 / 0.12);
    font-size: 1.1rem;
    pointer-events: none;
  }
  .attach {
    flex: none;
    width: 40px;
    height: 40px;
    border: none;
    display: grid;
    place-items: center;
    padding: 0;
    border-radius: 50%;
    background: none;
    color: var(--accent-a);
    cursor: pointer;
  }
  .field {
    position: relative;
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .field textarea {
    padding-right: 44px;
  }
  @media (pointer: coarse) {
    .field textarea {
      padding: 10px 40px 10px 12px;
    }
    /* Fingers get a wider area than what's drawn, without reaching a neighbour's. */
    .back,
    .chat-menu-button,
    .attach,
    .send,
    .quick {
      position: relative;
    }
    .back::after,
    .chat-menu-button::after,
    .attach::after,
    .send::after,
    .quick::after,
    .emoji-toggle::after {
      content: "";
      position: absolute;
      inset: -4px;
    }
    .chat-menu-button::after {
      inset: -6px;
    }
    .back::after {
      inset: -8px -6px -8px -16px;
    }
    .emoji-toggle::after {
      inset: -6px -4px -8px 0;
    }
  }
  .emoji-toggle {
    position: absolute;
    right: 4px;
    bottom: 2px;
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--accent-a);
    cursor: pointer;
  }
  .emoji-toggle.on {
    color: var(--text);
  }
  .format-bar {
    display: flex;
    gap: 2px;
    margin-bottom: 6px;
    padding: 4px;
    overflow-x: auto;
    border-radius: 14px;
    background: var(--surface-2);
    scrollbar-width: none;
  }
  .format-bar button {
    display: grid;
    flex: none;
    width: 38px;
    height: 34px;
    place-items: center;
    border: none;
    border-radius: 9px;
    background: none;
    color: var(--text);
    cursor: pointer;
  }
  .format-bar button:hover {
    background: var(--surface-hover);
  }
  .format-bar .close {
    position: sticky;
    right: -4px;
    margin-left: auto;
    background: var(--surface-2);
    color: var(--muted);
  }
  .live-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 8px 12px 0;
    padding: 8px 8px 8px 14px;
    border-radius: 14px;
    background: color-mix(in srgb, #31d158 14%, var(--surface-2));
    font-size: 0.9rem;
  }
  .live-bar span:nth-child(2) {
    flex: 1;
  }
  .live-bar button {
    padding: 6px 14px;
    border: none;
    border-radius: 999px;
    background: var(--danger);
    color: white;
    font: inherit;
    cursor: pointer;
  }
  /* Longer explanations: the buttons go under the text when there's no room beside it. */
  .live-bar.trouble {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .live-bar.trouble span:nth-child(2) {
    flex: 1 1 200px;
  }
  .live-bar .soft {
    background: var(--surface-hover);
    color: var(--text);
  }
  .live-bar.trouble {
    background: color-mix(in srgb, #ff9f0a 20%, var(--surface-2));
  }
  .live-bar.trouble .live-dot {
    background: #ff9f0a;
    animation: none;
  }
  .live-dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #31d158;
    animation: rec-pulse 1s ease-in-out infinite alternate;
  }
  .loc-head {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .loc-head > :global(svg) {
    flex: none;
    color: var(--accent-a);
  }
  .loc-head span {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .location-confirm .loc-option {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--accent);
    color: white;
  }
  .loc-label {
    margin: 12px 0 6px;
    color: var(--muted);
    font-size: 0.85rem;
  }
  .loc-durations {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .location-confirm .loc-durations button {
    background: var(--surface);
    color: var(--text);
  }
  .loc-note {
    display: block;
    margin-top: 8px;
    color: var(--muted);
  }
  .location-confirm {
    display: flex;
    flex-direction: column;
    margin-bottom: 6px;
    padding: 10px 12px;
    border-radius: 14px;
    background: var(--surface-2);
  }

  .location-confirm small {
    color: var(--muted);
  }
  .location-confirm button {
    flex: none;
    padding: 7px 14px;
    border: none;
    border-radius: 999px;
    font: inherit;
    cursor: pointer;
  }
  .location-confirm .plain {
    background: none;
    color: var(--muted);
  }

  .sheet-backdrop {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgb(0 0 0 / 0.45);
  }
  .attach-sheet {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 41;
    display: flex;
    flex-direction: column;
    max-width: 560px;
    margin: 0 auto;
    padding: 8px 12px calc(14px + var(--safe-bottom));
    border-top: 1px solid var(--border);
    border-radius: 22px 22px 0 0;
    background: var(--surface);
    box-shadow: 0 -12px 40px rgb(0 0 0 / 0.35);
    /* A phone held sideways, huge text: it scrolls rather than running off the top. */
    max-height: calc(var(--app-height, 100dvh) - 16px);
    overflow-y: auto;
    overscroll-behavior: contain;
    translate: 0 var(--drag, 0px);
    transition: translate 0.18s var(--ease);
  }
  .attach-sheet:global(.dragging) {
    transition: none;
  }
  .attach-sheet > :global(*) {
    flex: none;
  }
  .grabber {
    align-self: center;
    width: 40px;
    height: 4px;
    margin: 4px 0 10px;
    border-radius: 2px;
    background: var(--border);
  }
  .attach-sheet button {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 14px 12px;
    border: none;
    border-radius: 12px;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 1.02rem;
    text-align: left;
    cursor: pointer;
  }
  .attach-sheet button:hover {
    background: var(--surface-hover);
  }
  .attach-sheet :global(svg) {
    color: var(--muted);
  }
  .plus :global(svg) {
    transition: transform 0.2s var(--ease);
  }
  .plus.open :global(svg) {
    transform: rotate(45deg);
  }
  .attach:hover {
    background: var(--surface-2);
  }
  .bar.recording {
    align-items: center;
  }
  .rec {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 40px;
    padding: 0 14px;
    border-radius: 20px;
    background: var(--surface-2);
  }
  .rec-dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--danger);
    animation: rec-pulse 1s ease-in-out infinite alternate;
  }
  @keyframes rec-pulse {
    to {
      opacity: 0.3;
    }
  }
  .rec-time {
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .rec-wave {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    height: 24px;
    overflow: hidden;
  }
  .rec-wave span {
    flex: none;
    width: 3px;
    border-radius: 2px;
    background: var(--accent);
    transition: height 0.05s linear;
  }
  .pending {
    display: flex;
    gap: 8px;
    margin: 0 4px 8px;
    overflow-x: auto;
  }
  .pending-item {
    position: relative;
    flex: none;
    width: 72px;
    height: 72px;
    border-radius: 12px;
    overflow: hidden;
    background: var(--surface-2);
  }
  .pending-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .pending-file {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 100%;
    padding: 4px 4px 16px;
    color: var(--muted);
  }
  .pending-file small {
    width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: 0.65rem;
    text-align: center;
  }
  .pending-photo.pending-photo {
    position: static;
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 0;
  }
  .pending-saving {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 12px;
    background: rgb(0 0 0 / 0.35);
    pointer-events: none;
  }
  .pending-saving .spinner {
    border-color: rgb(255 255 255 / 0.35);
    border-top-color: white;
  }
  .pending-play {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: white;
    filter: drop-shadow(0 1px 3px rgb(0 0 0 / 0.7));
    pointer-events: none;
  }
  .pending-length {
    position: absolute;
    right: 5px;
    bottom: 4px;
    padding: 1px 5px;
    border-radius: 6px;
    background: rgb(0 0 0 / 0.6);
    color: white;
    font-size: 0.7rem;
    pointer-events: none;
  }
  .pending-item .view-once {
    top: auto;
    right: auto;
    bottom: 3px;
    left: 3px;
    font-size: 0.733rem;
    font-weight: 700;
    border: 1.5px dashed rgb(255 255 255 / 0.85);
  }
  .pending-item .view-once.on {
    background: var(--accent);
    border-style: solid;
  }
  .pending-item .edit-photo {
    top: auto;
    bottom: 3px;
    display: grid;
    place-items: center;
  }
  .pending-item button {
    position: absolute;
    top: 3px;
    right: 3px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: rgb(0 0 0 / 0.6);
    color: white;
    font-size: 0.85rem;
    line-height: 1;
    cursor: pointer;
  }
  /* Fingers: larger tiles, and buttons whose touch areas (towards the middle, the tile cuts
     off the rest) don't meet. */
  @media (pointer: coarse) {
    .pending-item {
      width: 108px;
      height: 108px;
    }
    .pending-item button {
      width: 30px;
      height: 30px;
    }
    .pending-item button:not(.pending-photo)::after {
      content: "";
      position: absolute;
      inset: -3px -3px -10px -10px;
    }
    .pending-item .edit-photo::after {
      inset: -10px -3px -3px -10px;
    }
    .pending-item .view-once::after {
      inset: -10px -10px -3px -3px;
    }
    .pending-file {
      padding: 4px 8px 28px;
    }
  }
  .pending-item.too-big {
    outline: 2px solid var(--danger, #e5484d);
    outline-offset: -2px;
  }
  .too-big-notice {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    flex-wrap: wrap;
    margin: 0 4px 8px;
    padding: 10px 12px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--danger, #e5484d) 12%, var(--surface-2));
    color: var(--text);
    font-size: 0.85rem;
  }
  .too-big-notice > :global(svg) {
    flex: none;
    margin-top: 1px;
    color: var(--danger, #e5484d);
  }
  .too-big-notice > div:not(.too-big-actions) {
    display: flex;
    flex: 1 1 200px;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .too-big-notice strong {
    overflow-wrap: anywhere;
  }
  .too-big-notice span {
    color: var(--muted);
  }
  .too-big-notice .shrink-error {
    color: var(--danger, #e5484d);
  }
  .shrink-bar {
    display: block;
    height: 4px;
    margin-top: 6px;
    border-radius: 2px;
    background: var(--surface-3, rgb(127 127 127 / 0.25));
    overflow: hidden;
  }
  .shrink-bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.2s linear;
  }
  .too-big-actions {
    display: flex;
    gap: 6px;
    margin-left: auto;
  }
  .too-big-actions button {
    padding: 6px 12px;
    border: none;
    border-radius: 999px;
    background: var(--surface-3, rgb(127 127 127 / 0.2));
    color: var(--text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  .too-big-actions button.primary {
    background: var(--accent);
    color: white;
  }
  .send-status {
    margin: 0 8px 6px;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .moved {
    /* Above a chat theme's scene. */
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 14px 16px calc(14px + var(--safe-bottom));
    border-top: 1px solid var(--border);
    background: var(--bg);
    color: var(--muted);
    text-align: center;
  }
  .moved p {
    margin: 0;
  }
</style>
