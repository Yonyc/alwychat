<script lang="ts">
  import { tr, trn } from "$lib/i18n/index.svelte";
  import Check from "@lucide/svelte/icons/check";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import X from "@lucide/svelte/icons/x";
  import Volume2 from "@lucide/svelte/icons/volume-2";
  import { matches } from "$lib/fold";
  import { spaces } from "$lib/stores/spaces.svelte";
  import Send from "@lucide/svelte/icons/send-horizontal";
  import type { RoomSummary } from "$lib/backend";
  import type { Snippet } from "svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import Avatar from "./Avatar.svelte";
  import Page from "./Page.svelte";

  /** `onPick`: one tap chooses a chat and that's it (a share from another app, a report).
   * `onSend`: chats are ticked, then sent to with one button; it answers with the ones that
   * failed and why, which stay ticked. */
  let {
    title = tr("Forward to…"),
    onPick,
    onSend,
    onClose,
    children,
    cancel = false,
  }: {
    title?: string;
    onPick?: (room: RoomSummary) => void;
    onSend?: (rooms: RoomSummary[], onSent: (room: RoomSummary) => void) => Promise<{ room: RoomSummary; reason: string }[]>;
    onClose: () => void;
    /** Shown above the search (what's being sent). */
    children?: Snippet;
    /** ✕ Cancel instead of ← (a share from another app). */
    cancel?: boolean;
  } = $props();

  /** Ticked, in the order they were (shown above the list, whatever the search hides). */
  let ticked = $state<RoomSummary[]>([]);
  let sending = $state(false);
  /** After a send that didn't reach everyone. */
  let sent = $state(0);
  let failed = $state<{ names: string; reason: string }[]>([]);
  const isTicked = (id: string) => ticked.some((r) => r.id === id);

  function choose(r: RoomSummary) {
    if (onPick) return onPick(r);
    if (sending) return;
    failed = [];
    ticked = isTicked(r.id) ? ticked.filter((t) => t.id !== r.id) : [...ticked, r];
  }

  async function send() {
    if (sending || !ticked.length || !onSend) return;
    sending = true;
    sent = 0;
    failed = [];
    const missed = await onSend(ticked, (r) => {
      sent++;
      ticked = ticked.filter((t) => t.id !== r.id);
    });
    // The same reason once, with everyone it's about.
    const byReason = new Map<string, string[]>();
    for (const { room, reason } of missed) byReason.set(reason, [...(byReason.get(reason) ?? []), nameOf(room)]);
    failed = [...byReason].map(([reason, names]) => ({ names: names.join(", "), reason }));
    sending = false;
  }

  /** The chat just ticked is in view in the row of ticked ones. */
  function intoView(node: HTMLElement) {
    node.scrollIntoView({ inline: "end", block: "nearest" });
  }

  let query = $state("");
  // Saved messages first (keeping something for later is the most common forward), then pinned
  // chats, then the most recent; the text chats of voice channels and archived chats last. The
  // list is already newest first.
  const rank = (r: RoomSummary) => (saved.is(r.id) ? 0 : r.is_archived ? 4 : r.is_favourite ? 1 : r.is_voice ? 3 : 2);
  /** Our own notes under the app's name for them, whatever the server's copy says. */
  const nameOf = (r: RoomSummary) => saved.title(r.id, r.name);
  const rooms = $derived(
    chatList.rooms
      .filter((r) => !r.is_invite && !r.is_space && !r.successor && r.can_send !== false)
      .filter((r) => matches(query, nameOf(r)))
      .sort((a, b) => rank(a) - rank(b)),
  );
</script>

{#snippet sendBar()}
  <div class="send-bar">
    {#if failed.length}
      <div class="failed" role="alert">
        {#if sent}<p>{trn(sent, "Forwarded to {n} chat.", "Forwarded to {n} chats.")}</p>{/if}
        {#each failed as f (f.reason)}<p class="m-error">{tr("Not sent to {name}: {e}", { name: f.names, e: f.reason })}</p>{/each}
      </div>
    {/if}
    <button class="m-btn" onclick={send} disabled={sending}>
      {#if sending}<span class="spin"><LoaderCircle size={18} /></span>{tr("Sending…")}{:else}<Send size={18} />{trn(ticked.length, "Send to {n} chat", "Send to {n} chats")}{/if}
    </button>
  </div>
{/snippet}

<Page {title} {onClose} {cancel} footer={onSend && ticked.length ? sendBar : undefined}>
  {@render children?.()}
  <div class="top">
    <input class="search" type="search" enterkeyhint="search" bind:value={query} placeholder={tr("Search chats")} aria-label={tr("Search chats")} />
    {#if ticked.length}
      <div class="ticked" role="group" aria-label={tr("Chosen chats")}>
        {#each ticked as r (r.id)}
          <button use:intoView onclick={() => choose(r)} disabled={sending} aria-label={tr("Remove {name}", { name: nameOf(r) })} title={tr("Remove {name}", { name: nameOf(r) })}>
            <Avatar name={r.name} mxc={r.avatar} size={26} saved={saved.is(r.id)} /><span>{nameOf(r)}</span><X size={15} />
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <ul>
    {#each rooms as r (r.id)}
      {@const place = spaces.placeOf(r.id)}
      {@const on = isTicked(r.id)}
      <li>
        <button class="row" role={onSend ? "checkbox" : undefined} aria-checked={onSend ? on : undefined} onclick={() => choose(r)}>
          <Avatar name={r.name} mxc={r.avatar} size={40} saved={saved.is(r.id)} />
          <span class="text">
            <span class="name">{#if r.is_voice}<i title={tr("Voice channel")}><Volume2 size={14} /></i>{/if}{nameOf(r)}</span>
            {#if place}<small>{place}</small>{/if}
          </span>
          {#if onSend}<span class="tick" class:on>{#if on}<Check size={16} strokeWidth={3} />{/if}</span>{:else}<Send size={18} />{/if}
        </button>
      </li>
    {:else}
      <li class="none">{query.trim() ? tr("No chats match your search") : tr("No chats yet")}</li>
    {/each}
  </ul>
</Page>

<style>
  /* The search and the ticked chats stay in view while the list scrolls. */
  .top {
    position: sticky;
    top: 0;
    z-index: 1;
    margin: -10px -4px 0;
    padding: 10px 4px 8px;
    background: var(--bg);
  }
  .ticked {
    display: flex;
    gap: 6px;
    overflow-x: auto;
    padding-top: 8px;
    scrollbar-width: none;
  }
  .ticked button {
    display: flex;
    flex: none;
    align-items: center;
    gap: 7px;
    max-width: 200px;
    min-height: 40px;
    padding: 6px 10px 6px 7px;
    border: none;
    border-radius: 999px;
    background: var(--surface-2);
    color: inherit;
    font: inherit;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .ticked button:hover {
    background: var(--surface-hover);
  }
  .ticked span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ticked button > :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .tick {
    display: grid;
    flex: none;
    width: 24px;
    height: 24px;
    place-items: center;
    border: 2px solid var(--muted);
    border-radius: 50%;
    box-sizing: border-box;
    color: white;
  }
  .tick.on {
    border: none;
    background: var(--accent);
  }
  .send-bar {
    box-sizing: border-box;
    width: 100%;
    max-width: 640px;
    margin-inline: auto;
    padding: 10px 20px 14px;
  }
  .send-bar .m-btn {
    width: 100%;
  }
  .failed p {
    margin: 0 0 8px;
  }
  .spin {
    display: grid;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .search {
    width: 100%;
    padding: 11px 16px;
    border: none;
    border-radius: 999px;
    background: var(--surface-2);
    outline: none;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 8px 4px;
    border: none;
    border-radius: 12px;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row:active,
  .row:hover {
    background: var(--surface-hover);
  }
  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name,
  small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    color: var(--muted);
  }
  i :global(svg) {
    margin-right: 6px;
    color: var(--muted);
    vertical-align: -2px;
  }
  .none {
    padding: 24px 0;
    color: var(--muted);
    text-align: center;
  }
  .row > :global(svg) {
    flex: none;
    color: var(--accent-a);
  }
</style>
