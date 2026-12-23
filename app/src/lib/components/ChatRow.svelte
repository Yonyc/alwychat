<script lang="ts">
  import { previewGone } from "$lib/stores/chatList.svelte";
  import { coreText } from "$lib/coreText";
  import { tr } from "$lib/i18n/index.svelte";
  import BellOff from "@lucide/svelte/icons/bell-off";
  import Phone from "@lucide/svelte/icons/phone";
  import Pin from "@lucide/svelte/icons/pin";
  import CircleAlert from "@lucide/svelte/icons/circle-alert";
  import Clock from "@lucide/svelte/icons/clock";
  import Volume2 from "@lucide/svelte/icons/volume-2";
  import MapPin from "@lucide/svelte/icons/map-pin";
  import { liveLocation } from "$lib/stores/liveLocation.svelte";
  import type { RoomSummary } from "$lib/backend";
  import { shortTime } from "$lib/format";
  import { today } from "$lib/stores/today.svelte";
  import { drafts } from "$lib/stores/drafts.svelte";
  import { presence } from "$lib/stores/presence.svelte";
  import { profiles } from "$lib/stores/profiles.svelte";
  import Avatar from "./Avatar.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { chat } from "$lib/stores/chat.svelte";

  let {
    room,
    selected = false,
    place = "",
    onclick,
    oncontextmenu,
  }: {
    room: RoomSummary;
    selected?: boolean;
    /** The space it's in, where chats of several places are mixed (search). */
    place?: string;
    onclick: () => void;
    oncontextmenu?: (event: MouseEvent) => void;
  } = $props();

  // About to be opened (pointed at, pressed): its latest messages are fetched before the click.
  const ready = () => !selected && !room.is_invite && !room.is_space && chat.warm(room.id, true);

  const unread = $derived(room.unread_messages > 0 || room.marked_unread || room.is_invite);
  // Telegram-style: an unsent draft replaces the preview (not on the chat being typed in).
  const draft = $derived(selected ? undefined : drafts.get(room.id));
  const preview = $derived.by(() => {
    const l = room.latest;
    if (!l) return room.is_invite ? tr("Invitation") : "";
    if (previewGone(room)) return tr("Message disappeared");
    const who = l.is_own ? tr("You: ") : l.sender_name ? `${tr("{name}:", { name: l.sender_name })} ` : "";
    return who + coreText(l.text);
  });
</script>

<button class="row" class:selected class:unread class:muted={room.is_muted} data-room={room.id} {onclick} {oncontextmenu} onpointerenter={ready} onpointerdown={ready}>
  <span class="avatar">
    <Avatar name={room.name} mxc={room.avatar} size={52} saved={saved.is(room.id)} />
    {#if room.is_dm && presence.online(room.dm_user)}<span class="online" title={tr("Online")}></span>{/if}
  </span>
  <div class="body">
    <div class="line">
      {#if room.is_voice}<span class="icon" title={tr("Voice channel")}><Volume2 size={14} /></span>{/if}
      <span class="name">{saved.title(room.id, room.name)}{#if place}<small class="place">{" · "}{place}</small>{/if}</span>
      {#if room.is_dm && profiles.get(room.dm_user)?.status?.emoji}
        <span class="status-emoji" title={profiles.statusLabel(room.dm_user)}>{profiles.get(room.dm_user)?.status?.emoji}</span>
      {/if}
      {#if room.in_call.length}<span class="icon in-call" title={tr("{length} in the call", { length: room.in_call.length })}><Phone size={12} /> {room.in_call.length}</span>{/if}
      {#if liveLocation.sharing(room.id)}<span class="icon live" title={tr("You're sharing your live location here")}><MapPin size={13} /></span>{/if}
      {#if room.is_muted}<span class="icon" title={tr("Muted")}><BellOff size={13} /></span>{/if}
      {#if room.is_favourite}<span class="icon" title={tr("Pinned")}><Pin size={13} /></span>{/if}
      <span class="time">{shortTime(room.latest?.timestamp, today.now)}</span>
    </div>
    <div class="line">
      {#if draft}
        <!-- The draft is what shows. -->
      {:else if room.latest?.failed}<span class="icon failed"><CircleAlert size={13} /> {tr("Not sent")}</span>
      {:else if room.latest?.is_sending}<span class="icon" title={tr("Sending…")}><Clock size={12} /></span>
      {:else if room.has_unsent}<span class="icon" title={tr("Waiting to be sent")}><Clock size={12} /></span>{/if}
      <span class="preview"
        >{#if draft}<span class="draft">{tr("Draft:")}</span> {draft.text.replace(/\s+/g, " ")}{:else}{preview}{/if}</span
      >
      {#if room.unread_mentions > 0}
        <span class="badge mention">@</span>
      {:else if room.unread_messages > 0}
        <span class="badge">{room.unread_messages > 99 ? "99+" : room.unread_messages}</span>
      {:else if unread}
        <span class="dot"></span>
      {/if}
    </div>
  </div>
</button>

<style>
  /* The emoji sits right after the name; the time stays at the end. */
  .name:has(+ .status-emoji) {
    flex: 0 1 auto;
  }
  .status-emoji {
    flex: none;
    margin-right: auto;
    font-size: 0.9rem;
    line-height: 1;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 8px 12px;
    border: none;
    border-radius: var(--radius);
    background: transparent;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s var(--ease), transform 0.1s var(--ease);
    content-visibility: auto;
    contain-intrinsic-size: auto 68px;
  }
  .row:hover {
    background: var(--surface-hover);
  }
  .row:focus-visible {
    outline-offset: -2px;
  }
  .row:active {
    transform: scale(0.985);
  }
  .row.selected {
    background: var(--surface-2);
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .line + .line {
    margin-top: 3px;
  }
  .name,
  .preview {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .name {
    font-weight: 500;
  }
  .time {
    font-size: 0.78rem;
    color: var(--muted);
  }
  .preview {
    font-size: 0.9rem;
    color: var(--muted);
  }
  .draft {
    color: var(--danger, #e5484d);
  }
  .unread .name,
  .unread .preview {
    font-weight: 650;
    color: var(--text);
  }
  .unread .time {
    color: var(--accent-b-text);
  }
  .place {
    color: var(--muted);
    font-size: 0.82rem;
    font-weight: 400;
  }
  .badge {
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 10px;
    background: var(--accent-deep);
    color: white;
    font-size: 0.72rem;
    font-weight: 700;
    display: grid;
    place-items: center;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent);
  }
  .icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 2px;
    color: var(--muted);
    font-size: 0.75rem;
  }
  .icon.failed {
    color: var(--danger);
  }
  .muted .badge {
    background: var(--surface-hover);
    color: var(--muted);
  }
  .avatar {
    position: relative;
    flex: none;
    display: flex;
  }
  /* Messenger's green dot: someone in a 1:1 chat is online. */
  .online {
    position: absolute;
    right: 1px;
    bottom: 1px;
    width: 14px;
    height: 14px;
    border: 3px solid var(--surface);
    border-radius: 50%;
    background: #31d158;
  }
  .icon.live {
    color: var(--ok);
  }
  .in-call {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--online);
    font-size: 0.8rem;
    white-space: nowrap;
  }
</style>
