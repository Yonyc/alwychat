<script lang="ts">
  import { tr, trc } from "$lib/i18n/index.svelte";
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import Hash from "@lucide/svelte/icons/hash";
  import { friendlyError } from "$lib/errors";
  import { parseAddress } from "$lib/address";
  import { searchUsers, type UserResult } from "$lib/backend";
  import { chatList } from "$lib/stores/chatList.svelte";
  import Avatar from "./Avatar.svelte";

  /**
   * Find people by name or Matrix ID (the server's user directory, plus the people of our 1:1
   * chats while the search is empty). `multiple`: picks collect in `picked`; otherwise
   * `onPick` fires on tap.
   */
  let {
    multiple = false,
    picked = $bindable([]),
    exclude = [],
    banned = [],
    canUnban = false,
    recentMax = 12,
    opening = null,
    onPick,
    onAddress,
  }: {
    multiple?: boolean;
    picked?: UserResult[];
    /** Already in the chat: shown, but not pickable. */
    exclude?: string[];
    /** Banned from the chat: pickable only if we may lift the ban. */
    banned?: string[];
    canUnban?: boolean;
    /** How many people to offer before anything is typed. */
    recentMax?: number;
    /** The person being opened: a spinner on their row, the others wait. */
    opening?: string | null;
    onPick?: (user: UserResult) => void;
    /** A group's address or link was typed or pasted: offered to be joined. */
    onAddress?: (address: string) => void;
  } = $props();

  let query = $state("");
  let results = $state<UserResult[]>([]);
  let searching = $state(false);
  let error = $state<string | null>(null);

  // People we already talk to, while nothing is typed. Once each: two 1:1 chats with the same
  // person are common, and a repeated key makes Svelte drop the whole page (it never opened).
  const recent = $derived(
    [...new Map(chatList.rooms.filter((r) => r.is_dm && r.dm_user && !r.is_invite).map((r) => [r.dm_user!, r])).values()]
      .slice(0, recentMax)
      .map((r) => ({ user_id: r.dm_user!, name: r.name, avatar: r.avatar })),
  );

  const typed = $derived(parseAddress(query));
  /** What we look for: a link to a person (matrix.to/#/@name:server) finds that person. */
  const wanted = $derived(typed?.kind === "person" ? typed.id : query.trim());
  const group = $derived(onAddress && typed?.kind === "chat" ? typed.id : null);

  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const term = wanted;
    clearTimeout(timer);
    error = null;
    if (!term || group) {
      results = [];
      searching = false;
      return;
    }
    searching = true;
    timer = setTimeout(() => {
      searchUsers(term)
        .then((list) => wanted === term && (results = list))
        .catch((e) => wanted === term && (error = friendlyError(e)))
        .finally(() => wanted === term && (searching = false));
    }, 300);
  });

  const unique = (list: UserResult[]) => [...new Map(list.map((u) => [u.user_id, u])).values()];
  const shown = $derived(unique(query.trim() ? results : recent));
  const isPicked = (u: UserResult) => picked.some((p) => p.user_id === u.user_id);

  const isOut = (id: string) => exclude.includes(id) || (banned.includes(id) && !canUnban);

  function tap(user: UserResult) {
    if (isOut(user.user_id) || opening) return;
    if (!multiple) return onPick?.(user);
    picked = isPicked(user) ? picked.filter((p) => p.user_id !== user.user_id) : [...picked, user];
  }
</script>

{#if multiple && picked.length}
  <div class="m-chips">
    {#each picked as p (p.user_id)}
      <button class="m-chip" onclick={() => tap(p)} aria-label={tr("Remove {name}", { name: p.name })}>
        <Avatar name={p.name} mxc={p.avatar} size={22} />{p.name}<X size={14} />
      </button>
    {/each}
  </div>
{/if}
<input class="m-input" type="search" placeholder={tr("Name or @user:server")} bind:value={query} autocapitalize="off" autocomplete="off" spellcheck="false" />
{#if !query.trim() && recent.length}<h3 class="m-section">{tr("People you talk to")}</h3>{/if}
{#if group}
  <button class="m-row" disabled={!!opening} onclick={() => onAddress?.(query.trim())}>
    <span class="m-icon"><Hash size={20} /></span>
    <span class="m-text"><strong>{tr("Join this group")}</strong><small>{group}</small></span>
  </button>
{/if}
<ul>
  {#each shown as u (u.user_id)}
    <li>
      <button class="m-row" onclick={() => tap(u)} disabled={isOut(u.user_id) || (!!opening && opening !== u.user_id)} aria-pressed={multiple ? isPicked(u) : undefined}>
        <Avatar name={u.name} mxc={u.avatar} size={40} />
        <span class="m-text"><strong>{u.name}</strong><small>{exclude.includes(u.user_id) ? tr("Already here") : banned.includes(u.user_id) ? (canUnban ? tr("Banned: inviting them lifts the ban") : trc("person", "Banned")) : u.user_id}</small></span>
        {#if opening === u.user_id}<span class="spin" role="status" aria-label={tr("Opening…")}><LoaderCircle size={20} /></span>{/if}
        {#if multiple}<span class="mark" class:on={isPicked(u)}>{#if isPicked(u)}<Check size={15} />{/if}</span>{/if}
      </button>
    </li>
  {/each}
</ul>
{#if searching && !results.length}
  <p class="m-hint searching" role="status"><span class="spin"><LoaderCircle size={16} /></span>{tr("Searching…")}</p>
{:else if wanted && !group && !searching && !results.length && !error}
  <p class="m-hint">{tr("Nobody found. Type the full address, like @name:server.")}</p>
{/if}
{#if error}<p class="m-error" role="alert">{error}</p>{/if}

<style>
  ul {
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  .searching {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .spin {
    display: grid;
    color: var(--muted);
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      rotate: 1turn;
    }
  }
  .mark {
    display: grid;
    width: 22px;
    height: 22px;
    place-items: center;
    border: 2px solid var(--border);
    border-radius: 50%;
    color: white;
  }
  .mark.on {
    border-color: transparent;
    background: var(--accent);
  }
</style>
