<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import Hash from "@lucide/svelte/icons/hash";
  import MessageSquarePlus from "@lucide/svelte/icons/message-square-plus";
  import Plus from "@lucide/svelte/icons/plus";
  import Star from "@lucide/svelte/icons/star";
  import Volume2 from "@lucide/svelte/icons/volume-2";
  import Bell from "@lucide/svelte/icons/bell";
  import BellOff from "@lucide/svelte/icons/bell-off";
  import MuteChooser from "./MuteChooser.svelte";
  import { mutes } from "$lib/stores/mutes.svelte";
  import { laterTime } from "$lib/format";
  import ArrowUpDown from "@lucide/svelte/icons/arrow-up-down";
  import SpaceOrderPage from "./SpaceOrderPage.svelte";
  import { peek, remember } from "$lib/cache";
  import X from "@lucide/svelte/icons/x";
  import { onBack } from "$lib/back.svelte";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { friendlyError } from "$lib/errors";
  import { matches } from "$lib/fold";
  import {
    addToSpace,
    removeFromSpace,
    roomDetails,
    setSuggested,
    type RoomDetails,
    type SpaceCategory,
    type SpaceChild,
  } from "$lib/backend";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { spaces } from "$lib/stores/spaces.svelte";
  import { can } from "$lib/roles";
  import Avatar from "./Avatar.svelte";
  import CreateRoomPage from "./CreateRoomPage.svelte";
  import Page, { setPageLayout } from "./Page.svelte";
  import RoomManage from "./RoomManage.svelte";

  /** A space's settings: its profile, members, roles, privacy, its rooms, and leaving it. */
  let {
    spaceId,
    children,
    categories = [],
    onOpenChat,
    onClose,
    onLeft,
    onNewVoiceChannel,
  }: {
    spaceId: string;
    /** The space's rooms as listed in it (from the hierarchy). */
    children: SpaceChild[];
    /** Its categories, with the chats in them. */
    categories?: SpaceCategory[];
    /** Show a chat (just created here). */
    onOpenChat?: (roomId: string) => void;
    onClose: () => void;
    onLeft: () => void;
    onNewVoiceChannel: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let details = $state<RoomDetails | null>(peek<RoomDetails>(`details:${spaceId}`) ?? null);
  /** "Mute space…" chooser open. */
  let muting = $state(false);
  let ordering = $state(false);
  let error = $state<string | null>(null);
  let adding = $state(false);
  let creating = $state(false);
  let busy = $state<string | null>(null);

  function load() {
    roomDetails(spaceId)
      .then((d) => (details = remember(`details:${spaceId}`, d)))
      .catch((e) => (error = friendlyError(e)));
  }
  $effect(load);
  $effect(() => {
    if (adding) return onBack(() => (adding = false));
  });
  $effect(() => {
    if (ordering) return onBack(() => (ordering = false));
  });
  $effect(() => {
    if (creating) return onBack(() => (creating = false));
  });

  const manage = $derived(!!details && can(details.levels, details.my_power, "m.space.child"));
  const rooms = $derived(children);
  const listed = $derived(new Set([...children, ...categories.flatMap((c) => c.children)].map((c) => c.id)));
  // Our chats (not DMs, not our private notes, not an upgraded chat's old version) that aren't
  // in this space or its categories yet.
  const addable = $derived(
    chatList.rooms.filter((r) => !r.is_dm && !r.is_invite && !r.is_space && !r.successor && !saved.is(r.id) && !listed.has(r.id)),
  );
  let addQuery = $state("");
  const found = $derived(addable.filter((r) => matches(addQuery, r.name)));

  /** Errors show at the bottom of the screen: the page is long. */
  const fail = (e: unknown) => contextMenu.flash(friendlyError(e));

  async function takeOut(c: SpaceChild) {
    const sure = await confirm.ask({
      title: c.is_space
        ? tr("Take the category {name} out of the space?", { name: c.name })
        : tr("Take {name} out of the space?", { name: c.name }),
      text: c.is_space
        ? tr("It disappears from the space for everyone, with its chats. Nothing is deleted: their members stay in them.")
        : tr("It disappears from the space for everyone. It isn't deleted: its members stay in it."),
      action: tr("Take out"),
      danger: true,
    });
    if (sure === true) await run(c.id, () => removeFromSpace(spaceId, c.id));
  }

  async function run(id: string, what: () => Promise<void>) {
    busy = id;
    try {
      await what();
    } catch (e) {
      fail(e);
    } finally {
      busy = null;
    }
  }

  // Wide screens: a column on the right (Messenger), the chat stays visible; pages opened
  // from here stay in it.
  setPageLayout("panel");
</script>

<Page title={details?.name ?? tr("Space")} {onClose}>
  {#if details}
    <RoomManage room={details} part="header" reload={load} />

    {@const shown = spaces.prefs.spaces[spaceId]}
    <div class="m-row">
      <span class="m-text"><strong>{tr("Show its chats in Chats")}</strong><small>{tr("Each chat can override this in its settings.")}</small></span>
      <select
        class="m-select"
        aria-label={tr("Show its chats in Chats")}
        value={shown === undefined ? "default" : shown ? "show" : "hide"}
        onchange={(e) => {
          const v = e.currentTarget.value;
          spaces.setSpace(spaceId, v === "default" ? null : v === "show").catch(fail);
        }}
      >
        <option value="default">{spaces.prefs.show_space_chats ? tr("App default (shown)") : tr("App default (hidden)")}</option>
        <option value="show">{tr("Show")}</option>
        <option value="hide">{tr("Hide")}</option>
      </select>
    </div>

    {@const muted = mutes.space(spaceId)}
    {#if muted}
      <button class="m-row" onclick={() => void mutes.unmuteSpace(spaceId).catch(fail)}>
        <span class="m-icon"><Bell size={20} /></span>
        <span class="m-text"><strong>{tr("Unmute space")}</strong>{#if muted.until}<small>{tr("Muted until {time}", { time: laterTime(muted.until) })}</small>{/if}</span>
      </button>
    {:else}
      <button class="m-row" onclick={() => (muting = true)}>
        <span class="m-icon"><BellOff size={20} /></span>
        <span class="m-text"><strong>{tr("Mute space…")}</strong><small>{tr("No notifications from its chats")}</small></span>
      </button>
    {/if}

    <h3 class="m-section">{tr("Chats and channels · {length}", { length: rooms.length })}</h3>
    {#if manage}
      <button class="m-row" onclick={() => (creating = true)}>
        <span class="m-icon"><MessageSquarePlus size={20} /></span><span class="m-text"><strong>{tr("New chat in this space")}</strong></span>
      </button>
      <button class="m-row" onclick={onNewVoiceChannel}>
        <span class="m-icon"><Volume2 size={20} /></span><span class="m-text"><strong>{tr("New voice channel")}</strong></span>
      </button>
      <button class="m-row" onclick={() => (adding = true)}>
        <span class="m-icon"><Plus size={20} /></span><span class="m-text"><strong>{tr("Add an existing chat")}</strong></span>
      </button>
      {#if rooms.length > 1}
        <button class="m-row" onclick={() => (ordering = true)}>
          <span class="m-icon"><ArrowUpDown size={20} /></span><span class="m-text"><strong>{tr("Change the order")}</strong><small>{tr("Chats, voice channels and categories")}</small></span>
        </button>
      {/if}
    {/if}
    {#each rooms as c (c.id)}
      <div class="m-row">
        <Avatar name={c.name} mxc={c.avatar} size={36} square={c.is_space} />
        <span class="m-text">
          <span>{#if c.is_voice}<Volume2 size={13} />{:else if !c.is_space}<Hash size={13} />{/if} {c.name}</span>
          <small>{c.is_space ? tr("Category") : c.is_voice ? tr("Voice channel") : tr("Chat")}{c.suggested ? tr(" · suggested") : ""}{c.joined ? "" : tr(" · not joined")}</small>
        </span>
        {#if manage}
          <button
            class="icon"
            class:on={c.suggested}
            disabled={busy === c.id}
            onclick={() => run(c.id, () => setSuggested(spaceId, c.id, !c.suggested))}
            title={c.suggested ? tr("Suggested to members (tap to stop)") : tr("Suggest to members")}
            aria-pressed={c.suggested}
            aria-label={tr("Suggest to members")}><Star size={18} fill={c.suggested ? "currentColor" : "none"} /></button
          >
          <button class="icon" disabled={busy === c.id} onclick={() => takeOut(c)} title={tr("Take out of the space")} aria-label={tr("Take out of the space")}><X size={18} /></button>
        {/if}
      </div>
    {/each}
    {#if manage}<p class="m-hint">{tr("The star suggests a chat to members who haven't joined it yet. Taking a chat out of the space doesn't delete it: its members stay in it.")}</p>{/if}

    <RoomManage room={details} part="body" reload={load} {onLeft} />
  {:else if !error}
    <p class="m-hint">{tr("Loading…")}</p>
  {/if}
  {#if error}<p class="m-error">{error}</p>{/if}
</Page>

{#if muting}
  <MuteChooser
    title={tr("Mute the space {name}", { name: details?.name ?? tr("Space") })}
    onPick={(until) => void mutes.muteSpace(spaceId, until).catch(fail)}
    onClose={() => (muting = false)}
  />
{/if}
{#if ordering}
  <SpaceOrderPage {spaceId} {children} onClose={() => (ordering = false)} />
{/if}

{#if adding}
  <Page title={tr("Add to {value}", { value: details?.name ?? tr("Space") })} onClose={() => ((adding = false), (addQuery = ""))}>
    {#if !spaces.spaceShown(spaceId)}
      <p class="m-hint">{tr("A chat added here moves to the space: it no longer shows in Chats. Its own settings can bring it back (Show in Chats).")}</p>
    {/if}
    {#if addable.length > 6}
      <input class="m-input" type="search" bind:value={addQuery} placeholder={tr("Search chats")} aria-label={tr("Search chats")} />
    {/if}
    {#each found as r (r.id)}
      <button
        class="m-row"
        disabled={busy === r.id}
        onclick={() =>
          run(r.id, async () => {
            await addToSpace(spaceId, r.id);
            contextMenu.flash(tr("{name} added", { name: r.name }));
          })}
      >
        <Avatar name={r.name} mxc={r.avatar} size={36} />
        <span class="m-text"><strong>{r.name}</strong></span>
        <Plus size={18} />
      </button>
    {:else}
      <p class="m-hint">{addable.length ? tr("No chats match your search") : tr("All your group chats are already in this space.")}</p>
    {/each}
  </Page>
{/if}

{#if creating && details}
  <CreateRoomPage kind="group" parent={spaceId} parentName={details.name} onClose={() => (creating = false)} onCreated={(id) => ((creating = false), onOpenChat?.(id))} />
{/if}

<style>
  .icon {
    display: grid;
    flex: none;
    width: 36px;
    height: 36px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  @media (pointer: coarse) {
    .icon {
      width: 42px;
      height: 42px;
    }
  }
  .icon:hover {
    background: var(--surface-hover);
  }
  .icon.on {
    color: #ffc531;
  }
  :global(html[data-theme="light"]) .icon.on {
    color: #a86b00;
  }
  .m-text :global(svg) {
    vertical-align: -1px;
    color: var(--muted);
  }
</style>
