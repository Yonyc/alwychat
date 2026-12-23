<script lang="ts">
  import { changedTimer } from "$lib/disappearing";
  import { peek, remember } from "$lib/cache";
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { onMount } from "svelte";
  import {
    roomDetails,
    roomMembers,
    setNickname,
    setQuickReaction,
    setTheme,
    type Member,
    type RoomDetails,
    setDisappearing,
    disappearingByServer,
    isAndroid,
    isIOS,
    isWeb,
  } from "$lib/backend";
  import RoomManage from "./RoomManage.svelte";
  import ChatBubbleRows from "./ChatBubbleRows.svelte";
  import UserPage from "./UserPage.svelte";
  import UserRound from "@lucide/svelte/icons/user-round";
  import Users from "@lucide/svelte/icons/users";
  import CaseSensitive from "@lucide/svelte/icons/case-sensitive";
  import Palette from "@lucide/svelte/icons/palette";
  import ChartColumn from "@lucide/svelte/icons/chart-column";
  import ImageUp from "@lucide/svelte/icons/image-up";
  import LayoutGrid from "@lucide/svelte/icons/layout-grid";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import Timer from "@lucide/svelte/icons/timer";
  import CalendarHeart from "@lucide/svelte/icons/calendar-heart";
  import CountdownsPage from "./CountdownsPage.svelte";
  import CustomizePage from "./CustomizePage.svelte";
  import ReactionListPage from "./ReactionListPage.svelte";
  import { reactionChoices } from "$lib/stores/reactions.svelte";
  import SmilePlus from "@lucide/svelte/icons/smile-plus";
  import MembersPage from "./MembersPage.svelte";
  import Search from "@lucide/svelte/icons/search";
  import { nav } from "$lib/stores/nav.svelte";
  import { friendlyError } from "$lib/errors";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { me } from "$lib/stores/me.svelte";
  import { chat } from "$lib/stores/chat.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { spaces } from "$lib/stores/spaces.svelte";
  import { DEFAULT_QUICK_REACTION, themeById } from "$lib/themes";
  import Avatar from "./Avatar.svelte";
  import Page, { setPageLayout } from "./Page.svelte";
  import MessagesSquare from "@lucide/svelte/icons/messages-square";
  import { layouts } from "$lib/stores/layout.svelte";
  import { deletedPrefs } from "$lib/stores/deleted.svelte";
  import MessageSquareX from "@lucide/svelte/icons/message-square-x";
  import type { MessageLayout } from "$lib/backend";
  import Images from "@lucide/svelte/icons/images";
  import ImageDown from "@lucide/svelte/icons/image-down";
  import { prefs } from "$lib/stores/prefs.svelte";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";

  let {
    roomId,
    hd,
    onChooseHd,
    onSharedMedia,
    onSearch,
    onHistory,
    onClose,
    onLeft,
  }: {
    roomId: string;
    /** This chat's photo quality: null = app default. */
    hd: boolean | null;
    onChooseHd: (hd: boolean | null) => void;
    onSharedMedia: () => void;
    onSearch: () => void;
    onHistory: () => void;
    onClose: () => void;
    /** We left the chat: close it. */
    onLeft: () => void;
  } = $props();

  // Seen before (or prefetched when the chat opened): shown at once, refreshed behind.
  // svelte-ignore state_referenced_locally
  let details = $state<RoomDetails | null>(peek<RoomDetails>(`details:${roomId}`) ?? null);
  let sub = $state<"profile" | "members" | "nicknames" | "customize" | "privacy" | "dates" | "reactions" | null>(null);
  let detailsError = $state<string | null>(null);
  function loadDetails() {
    detailsError = null;
    roomDetails(roomId)
      .then((d) => (details = remember(`details:${roomId}`, d)))
      .catch((e) => (detailsError = friendlyError(e)));
  }

  /** Our saved messages: nobody else is there, so nothing about people, calls or notifications. */
  const notes = $derived(saved.is(roomId));
  const summary = $derived(chatList.rooms.find((r) => r.id === roomId) ?? null);

  const style = $derived(chat.style);
  const canEdit = $derived(style?.can_edit ?? false);
  const currentTheme = $derived(themeById(style?.theme));
  const quick = $derived(style?.quick_reaction ?? DEFAULT_QUICK_REACTION);

  // svelte-ignore state_referenced_locally
  let members = $state<Member[]>(peek<Member[]>(`members:${roomId}`) ?? []);
  /** User ID whose nickname is being edited, the draft, and what it was. */
  let editing = $state<{ userId: string; value: string; was: string } | null>(null);
  let membersError = $state<string | null>(null);

  onMount(() => {
    loadDetails();
    roomMembers(roomId)
      .then((list) => (members = remember(`members:${roomId}`, list.sort((a, b) => Number(b.is_me) - Number(a.is_me)))))
      .catch((e) => (membersError = friendlyError(e)));
  });

  const DISAPPEAR_TIMERS: [number, string][] = [
    [0, tr("Off")],
    [5 * 60_000, tr("5 minutes")],
    [3_600_000, tr("1 hour")],
    [8 * 3_600_000, tr("8 hours")],
    [24 * 3_600_000, tr("1 day")],
    [7 * 24 * 3_600_000, tr("1 week")],
  ];
  /** The server deletes them on time (room version 11+), else the sender's app. */
  let byServer = $state(false);
  $effect(() => {
    disappearingByServer(roomId).then((v) => (byServer = v)).catch(() => {});
  });

  /** Show the change at once; the server's copy comes back through the chat's style stream. */
  async function apply(change: Partial<NonNullable<typeof chat.style>>, save: () => Promise<void>) {
    const previous = chat.style;
    if (previous) chat.style = { ...previous, ...change };
    try {
      await save();
    } catch (e) {
      chat.style = previous;
      contextMenu.flash(friendlyError(e));
    }
  }

  function editNickname(member: Member) {
    const was = member.is_me ? member.name : (style?.nicknames[member.user_id] ?? "");
    editing = { userId: member.user_id, value: was, was };
  }

  function saveNickname(member: Member) {
    if (!editing) return;
    const value = editing.value.trim() || null;
    // Only looked at: saving would erase it, with a line in the chat for everyone.
    const same = (value ?? "") === editing.was.trim();
    editing = null;
    if (same) return;
    if (member.is_me) {
      // Our per-room display name: shows in the timeline once the member event syncs back.
      const before = member.name;
      member.name = value ?? me.profile?.name ?? before;
      setNickname(roomId, member.user_id, value).catch((e) => {
        member.name = before;
        contextMenu.flash(friendlyError(e));
      });
      return;
    }
    const nicknames = { ...(chat.style?.nicknames ?? {}) };
    if (value) nicknames[member.user_id] = value;
    else delete nicknames[member.user_id];
    apply({ nicknames }, () => setNickname(roomId, member.user_id, value));
  }

  function shownName(member: Member) {
    return member.is_me ? member.name : (style?.nicknames[member.user_id] ?? member.name);
  }

  /** Under the name: who it really is once they have a nickname. */
  function underName(member: Member) {
    if (member.is_me) return tr("Your name in this chat");
    if (style?.nicknames[member.user_id]) return member.name;
    return canEdit ? tr("Set a nickname") : member.user_id;
  }

  /** "Show in Chats" without a choice of its own: what the space (or the setting) says. */
  const inChatsByDefault = $derived.by(() => {
    const own = spaces.spacesOf(roomId);
    const chosen = own.map((s) => spaces.prefs.spaces[s]).filter((v) => v !== undefined);
    return chosen.length ? chosen.some(Boolean) : spaces.prefs.show_space_chats;
  });
  const inChatsChoice = $derived(spaces.prefs.rooms[roomId]);

  /** The server deletes our messages on time only up to a day ahead (disappearing.rs). */
  const onTime = $derived(byServer && (style?.disappearing?.timer_ms ?? 0) <= 24 * 3_600_000);

  // Wide screens: a column on the right (Messenger), the chat stays visible; pages opened
  // from here stay in it.
  setPageLayout("panel");
</script>

<Page title="" {onClose}>
  {#if details}<RoomManage room={details} part="header" reload={loadDetails} />{/if}

  <div class="actions" class:big={(prefs.settings?.text_scale ?? 100) >= 115}>
    {#if summary?.is_dm && summary.dm_user}
      <button onclick={() => (sub = "profile")}><span class="circle"><UserRound size={22} /></span>{tr("Profile")}</button>
    {:else if details && !notes}
      <button onclick={() => (sub = "members")}><span class="circle"><Users size={22} /></span>{tr("Members")}</button>
    {/if}
    {#if !notes}<button onclick={() => (sub = "nicknames")}><span class="circle"><CaseSensitive size={24} /></span>{tr("Nicknames")}</button>{/if}
    <button onclick={onSearch}><span class="circle"><Search size={22} /></span>{tr("Search")}</button>
    <button onclick={() => (sub = "customize")}>
      <span class="circle themed" style:--a={currentTheme.a} style:--b={currentTheme.b}><Palette size={22} /></span>{tr("Customize")}
    </button>
  </div>

  <h3 class="m-section">{tr("Chat info")}</h3>
  <button class="m-row" onclick={onSharedMedia}>
    <span class="m-icon"><Images size={20} /></span><span class="m-text"><strong>{tr("Media, files & links")}</strong></span><ChevronRight size={18} />
  </button>
  <button class="m-row" onclick={onHistory}>
    <span class="m-icon"><ChartColumn size={20} /></span>
    <span class="m-text"><strong>{tr("Timeline")}</strong><small>{tr("Swipe through the chat's history and jump to any moment")}</small></span><ChevronRight size={18} />
  </button>
  <button class="m-row" onclick={() => (sub = "customize")}>
    <span class="m-icon"><Palette size={20} /></span>
    <span class="m-text"><strong>{tr("Theme")}</strong><small>{style?.wallpaper ? tr("Your photo") : `${currentTheme.name} ${currentTheme.emoji}`}</small></span>
    <span class="m-end quick">{quick}</span><ChevronRight size={18} />
  </button>
  <button class="m-row" onclick={() => (sub = "dates")}>
    <span class="m-icon"><CalendarHeart size={20} /></span>
    <span class="m-text"><strong>{tr("Dates & countdowns")}</strong><small>{style?.countdowns.length ? trn(style.countdowns.length, "{n} date", "{n} dates") : tr("Days together, birthdays, trips…")}</small></span>
    <ChevronRight size={18} />
  </button>
  <div class="m-row">
    <span class="m-icon"><ImageUp size={20} /></span>
    <span class="m-text"><strong>{tr("Photos you send here")}</strong></span>
    <select class="m-select" value={hd === null ? "default" : hd ? "hd" : "compressed"} onchange={(e) => onChooseHd(e.currentTarget.value === "default" ? null : e.currentTarget.value === "hd")}>
      <option value="default">{tr("App default")}</option>
      <option value="hd">{tr("Always HD")}</option>
      <option value="compressed">{tr("Compressed")}</option>
    </select>
  </div>
  <!-- Not on the web: nothing puts them anywhere to be found there. -->
  {#if prefs.settings && !isWeb && !notes}
    {@const autoSave = prefs.settings.auto_save_rooms.includes(roomId)}
    <label class="m-row">
      <span class="m-icon"><ImageDown size={20} /></span>
      <span class="m-text"><strong>{tr("Save new photos & videos")}</strong><small>{isAndroid ? tr("Others' new ones go to this phone's gallery") : isIOS ? tr("Others' new ones go to Photos on this iPhone") : tr("Others' new ones go to Pictures/AlwyChat on this computer")}</small></span>
      <input
        type="checkbox"
        role="switch"
        checked={autoSave}
        onchange={(e) => {
          const on = e.currentTarget.checked;
          const rooms = prefs.settings!.auto_save_rooms.filter((r) => r !== roomId);
          prefs.save({ auto_save_rooms: on ? [...rooms, roomId] : rooms }).catch(() => {});
        }}
      />
    </label>
  {/if}
  <div class="m-row">
    <span class="m-icon"><MessagesSquare size={20} /></span>
    <span class="m-text"><strong>{tr("Message layout")}</strong><small>{tr("On this device")}</small></span>
    <select class="m-select" value={layouts.chatChoice(roomId) ?? "default"} onchange={(e) => layouts.setChat(roomId, e.currentTarget.value === "default" ? null : (e.currentTarget.value as MessageLayout))}>
      <option value="default">{tr("App default")}</option>
      <option value="auto">{tr("Automatic")}</option>
      <option value="bubbles">{tr("My messages on the right")}</option>
      <option value="left">{tr("Everyone on the left")}</option>
    </select>
  </div>
  <button class="m-row" onclick={() => (sub = "reactions")}>
    <span class="m-icon"><SmilePlus size={20} /></span>
    <span class="m-text"><strong>{tr("Reactions")}</strong><small>{reactionChoices.for(roomId).join(" ")}{reactionChoices.chatChoice(roomId) ? "" : " · " + tr("same as everywhere")}</small></span>
    <ChevronRight size={18} />
  </button>
  <div class="m-row">
    <span class="m-icon"><MessageSquareX size={20} /></span>
    <span class="m-text"><strong>{tr("Deleted messages")}</strong><small>{tr("On this device")}</small></span>
    <select
      class="m-select"
      value={deletedPrefs.chatChoice(roomId) === null ? "default" : deletedPrefs.chatChoice(roomId) ? "hide" : "show"}
      onchange={(e) => deletedPrefs.setChat(roomId, e.currentTarget.value === "default" ? null : e.currentTarget.value === "hide")}
    >
      <option value="default">{deletedPrefs.general ? tr("App default (hidden)") : tr("App default (shown)")}</option>
      <option value="show">{tr("Show")}</option>
      <option value="hide">{tr("Hide")}</option>
    </select>
  </div>
  {#if summary && !summary.is_dm && spaces.spacesOf(roomId).length}
    <div class="m-row">
      <span class="m-icon"><LayoutGrid size={20} /></span>
      <span class="m-text"><strong>{tr("Show in Chats")}</strong><small>{tr("It's in a space; shown: also listed in the Chats tab")}</small></span>
      <select
        class="m-select"
        aria-label={tr("Show in Chats")}
        value={inChatsChoice === undefined ? "default" : inChatsChoice ? "show" : "hide"}
        onchange={(e) => {
          const v = e.currentTarget.value;
          spaces.setRoom(roomId, v === "default" ? null : v === "show").catch((e) => contextMenu.flash(friendlyError(e)));
        }}
      >
        <option value="default">{inChatsByDefault ? tr("Same as its space (shown)") : tr("Same as its space (hidden)")}</option>
        <option value="show">{tr("Show")}</option>
        <option value="hide">{tr("Hide")}</option>
      </select>
    </div>
  {/if}

  {#if details && !details.is_dm && !notes}
    <h3 class="m-section">{tr("People")}</h3>
    <RoomManage room={details} part="people" reload={loadDetails} />
  {/if}

  {#if details}
    {#if !notes}
      <h3 class="m-section">{tr("Notifications")}</h3>
      <RoomManage room={details} part="notify" reload={loadDetails} />
    {/if}
    {#if summary}<ChatBubbleRows room={summary} />{/if}

    <h3 class="m-section">{tr("Privacy & support")}</h3>
    <div class="m-row">
      <span class="m-icon"><Timer size={20} /></span>
      <span class="m-text">
        <strong>{tr("Disappearing messages")}</strong>
        <small>
          {#if !style?.disappearing}{tr("New messages can be deleted for everyone after a while. Those sent from other apps (Element, FluffyChat) are only hidden in AlwyChat.")}
          {:else if onTime}{tr("New messages are deleted for everyone after this time. Earlier ones stay. Those sent from other apps (Element, FluffyChat) are only hidden in AlwyChat.")}
          {:else}{tr("New messages are hidden in AlwyChat after this time, and deleted for everyone when the sender next has the app open. Earlier ones stay. Those sent from other apps (Element, FluffyChat) are never deleted.")}{/if}
        </small>
      </span>
      <select
        class="m-select"
        disabled={!style?.can_edit}
        value={String(style?.disappearing?.timer_ms ?? 0)}
        onchange={(e) => {
          const ms = Number(e.currentTarget.value) || null;
          if (style) void apply(changedTimer(style, ms), () => setDisappearing(roomId, ms));
        }}
      >
        {#each DISAPPEAR_TIMERS as [ms, label] (ms)}<option value={String(ms)}>{label}</option>{/each}
      </select>
    </div>
    {#if !notes}
    <button class="m-row" onclick={() => (sub = "privacy")}>
      <span class="m-icon"><ShieldCheck size={20} /></span>
      <span class="m-text"><strong>{tr("Privacy & security")}</strong><small>{details.encrypted ? tr("End-to-end encrypted") : tr("Not encrypted")}{details.is_dm ? "" : tr(" · who can join, roles")}</small></span>
      <ChevronRight size={18} />
    </button>
    {/if}
    <RoomManage room={details} part="leave" reload={loadDetails} {onLeft} />
  {:else if detailsError}
    <p class="m-error" role="alert">{detailsError}</p>
    <button class="m-btn plain" onclick={loadDetails}>{tr("Try again")}</button>
  {:else}
    <p class="m-hint">{tr("Loading…")}</p>
  {/if}
</Page>

{#if sub === "customize"}
  <CustomizePage {roomId} onClose={() => (sub = null)} />
{:else if sub === "reactions"}
  <ReactionListPage {roomId} onClose={() => (sub = null)} />
{:else if sub === "dates"}
  <CountdownsPage {roomId} onClose={() => (sub = null)} />
{:else if sub === "privacy" && details}
  <Page title={tr("Privacy & security")} onClose={() => (sub = null)}>
    <RoomManage room={details} part="privacy" reload={loadDetails} />
  </Page>
{:else if sub === "members" && details}
  <MembersPage room={details} onClose={() => (sub = null)} onOpenChat={(id) => ((sub = null), onClose(), nav.openChat(id))} onChanged={loadDetails} />
{:else if sub === "nicknames"}
  <Page title={tr("Nicknames")} onClose={() => (sub = null)}>
    {#if style && !canEdit}<p class="m-hint">{tr("Only the chat's admins can give nicknames to others. Yours is yours to change.")}</p>{/if}
    <ul class="members">
      {#each members as m (m.user_id)}
        <li>
          <Avatar name={m.name} mxc={m.avatar} size={40} />
          {#if editing?.userId === m.user_id}
            <!-- svelte-ignore a11y_autofocus -->
            <span class="nick">
            <input
              class="nick-input"
              bind:value={editing.value}
              placeholder={m.name}
              autofocus
              onkeydown={(e) => {
                if (e.key === "Enter") saveNickname(m);
                if (e.key === "Escape") (e.preventDefault(), (editing = null));
              }}
              onblur={() => saveNickname(m)}
            />
            {#if editing.was}<small>{tr("Leave empty to remove it")}</small>{/if}
            </span>
          {:else}
            <button
              class="member"
              disabled={!canEdit && !m.is_me}
              onclick={() => editNickname(m)}
            >
              <strong>{shownName(m)}{m.is_me ? tr(" (you)") : ""}</strong>
              <small>{underName(m)}</small>
            </button>
          {/if}
        </li>
      {/each}
    </ul>
    {#if membersError && !members.length}<p class="m-error" role="alert">{membersError}</p>{/if}
  </Page>
{/if}
{#if sub === "profile" && summary?.dm_user}
  <UserPage userId={summary.dm_user} onClose={() => (sub = null)} onOpenChat={(id) => ((sub = null), onClose(), nav.openChat(id))} />
{/if}

<style>
  .actions {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin: 6px 0 4px;
  }
  /* Large text: two by two, the words would run into each other. */
  .actions.big {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .actions button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    flex: 1 1 0;
    max-width: 92px;
    min-width: 0;
    padding: 0;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.82rem;
    cursor: pointer;
  }
  .circle {
    display: grid;
    width: 48px;
    height: 48px;
    place-items: center;
    border-radius: 50%;
    background: var(--surface-2);
  }
  .circle.themed {
    background: linear-gradient(135deg, var(--a), var(--b));
    color: white;
  }
  .actions.big button {
    max-width: none;
  }
  .actions button:active .circle {
    transform: scale(0.92);
  }
  .quick {
    font-size: 1.3rem;
  }
  .nick {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .nick small {
    padding-left: 14px;
    color: var(--muted);
  }
  .nick-input {
    min-width: 0;
    padding: 9px 14px;
    border: none;
    border-radius: 999px;
    background: var(--surface-2);
    outline: none;
  }
  .members {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .members li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
  }
  .member {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 6px 10px;
    border: none;
    border-radius: 10px;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .member:not(:disabled):hover {
    background: var(--surface-hover);
  }
  .member small {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .member small {
    color: var(--muted);
  }
</style>
