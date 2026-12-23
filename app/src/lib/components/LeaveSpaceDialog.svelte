<script lang="ts" module>
  import { leaveRoom, members, roomDetails, roomSummary, spaceRoomsJoined } from "$lib/backend";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { spaces } from "$lib/stores/spaces.svelte";

  /** A chat we're in, inside the space we're about to leave. */
  export interface ChatInside {
    id: string;
    name: string;
    /** The category it's in. */
    category: string | null;
    /** Another space of ours that has it too. */
    alsoIn: string | null;
  }
  export interface Inside {
    chats: ChatInside[];
    /** Its categories (sub-spaces), left with it: alone they'd become spaces of their own. */
    categories: string[];
  }

  /** The chats we're in inside a space, those in its categories included. */
  export async function chatsInside(spaceId: string): Promise<Inside> {
    const out: Inside = { chats: [], categories: [] };
    const seen = new Set([spaceId]);
    async function walk(id: string, category: string | null) {
      for (const child of await spaceRoomsJoined(id).catch(() => [])) {
        if (seen.has(child)) continue;
        seen.add(child);
        // The chat list has no spaces and not every voice channel: ask the core for those.
        const room = chatList.rooms.find((r) => r.id === child) ?? (await roomSummary(child).catch(() => null));
        if (room?.is_space) {
          const parents = (await roomDetails(child).catch(() => null))?.parent_spaces ?? [];
          if (parents.some((p) => p !== spaceId && !seen.has(p) && spaces.list.some((s) => s.id === p))) continue;
          await walk(child, room.name);
          out.categories.push(child);
        } else if (!room?.is_dm) {
          const other = spaces.spacesOf(child).find((s) => s !== spaceId);
          out.chats.push({
            id: child,
            name: room?.name ?? tr("Unnamed chat"),
            category,
            alsoIn: spaces.list.find((s) => s.id === other)?.name ?? null,
          });
        }
      }
    }
    await walk(spaceId, null);
    return out;
  }
</script>

<script lang="ts">
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { friendlyError } from "$lib/errors";
  import { onlyAdmin } from "$lib/roles";
  import Dialog from "./Dialog.svelte";

  /** "Leave this space?", with the chats inside it: leave those too, or keep them. */
  let {
    spaceId,
    inside,
    title,
    text,
    other = "",
    onOther,
    onClose,
    onLeft,
  }: {
    spaceId: string;
    inside: Inside;
    title: string;
    text: string;
    /** Another way out ("Choose an admin"). */
    other?: string;
    onOther?: () => void;
    onClose: () => void;
    onLeft: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let chats = $state(inside.chats);
  // Off by default: a chat by invitation can't be joined again.
  let ticked = $state<string[]>([]);
  let busy = $state(false);
  let error = $state<string | null>(null);

  // One switch for all of them; those that another space has too stay as they are.
  const own = $derived(chats.filter((c) => !c.alsoIn));
  const all = $derived(own.length > 0 && own.every((c) => ticked.includes(c.id)));
  const groups = $derived([...new Set(chats.map((c) => c.category))].map((name) => ({ name, chats: chats.filter((c) => c.category === name) })));

  async function leave() {
    if (busy) return;
    busy = true;
    error = null;
    try {
      const leaving = chats.filter((c) => ticked.includes(c.id));
      const ours = await Promise.all(leaving.map((c) => members(c.id).then(onlyAdmin, () => false)));
      const orphans = leaving.filter((_, i) => ours[i]);
      if (
        orphans.length &&
        (await confirm.ask({
          title: tr("Leave chats without an admin?"),
          text: tr("You're the only admin of: {names}. If you leave, nobody can manage them or choose another admin.", { names: orphans.map((c) => c.name).join(", ") }),
          action: tr("Leave anyway"),
          danger: true,
        })) !== true
      )
        return;
      for (const c of leaving) {
        await leaveRoom(c.id);
        // If a later one fails, trying again continues from there.
        chats = chats.filter((x) => x.id !== c.id);
      }
      for (const id of [...inside.categories]) {
        await leaveRoom(id);
        inside.categories = inside.categories.filter((x) => x !== id);
      }
      await leaveRoom(spaceId);
      onLeft();
    } catch (e) {
      error = tr("Couldn't leave: {e}", { e: friendlyError(e) });
    } finally {
      busy = false;
    }
  }
</script>

<Dialog {title} {text} onClose={() => !busy && onClose()}>
  {#if chats.length}
    <label class="m-row">
      <span class="m-text">
        <strong>{trn(own.length || chats.length, "Leave its chat too", "Leave its {n} chats too")}</strong>
        <small>{all ? tr("You may need a new invite to come back to them.") : tr("Chats you keep move to Chats.")}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={all}
        disabled={busy || !own.length}
        onchange={(e) => {
          const others = ticked.filter((id) => !own.some((c) => c.id === id));
          ticked = e.currentTarget.checked ? [...others, ...own.map((c) => c.id)] : others;
        }}
      />
    </label>
    <div class="list">
      {#each groups as g (g.name)}
        {#if g.name}<h4>{g.name}</h4>{/if}
        {#each g.chats as c (c.id)}
          <label class="m-row">
            <span class="m-text"><span>{c.name}</span>{#if c.alsoIn}<small>{tr("Also in {name}", { name: c.alsoIn })}</small>{/if}</span>
            <input type="checkbox" bind:group={ticked} value={c.id} disabled={busy} />
          </label>
        {/each}
      {/each}
    </div>
  {/if}
  {#if error}<p class="m-error" role="alert">{error}</p>{/if}
  {#snippet buttons()}
    {#if other}<button class="m-btn plain other" disabled={busy} onclick={onOther}>{other}</button>{/if}
    <button class="m-btn plain" disabled={busy} onclick={onClose}>{tr("Cancel")}</button>
    <button class="m-btn danger" disabled={busy} onclick={leave}>{busy ? tr("Leaving…") : other ? tr("Leave anyway") : tr("Leave")}</button>
  {/snippet}
</Dialog>

<style>
  .list {
    max-height: 34vh;
    overflow-y: auto;
    padding-left: 12px;
  }
  .list input {
    flex: none;
    width: 20px;
    height: 20px;
    accent-color: var(--accent-a);
  }
  h4 {
    margin: 10px 6px 2px;
    color: var(--muted);
    font-size: 0.85rem;
    font-weight: 600;
  }
  .other {
    margin-right: auto;
  }
</style>
