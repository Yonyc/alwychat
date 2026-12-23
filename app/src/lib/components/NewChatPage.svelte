<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import Bookmark from "@lucide/svelte/icons/bookmark";
  import Hash from "@lucide/svelte/icons/hash";
  import LayoutGrid from "@lucide/svelte/icons/layout-grid";
  import Users from "@lucide/svelte/icons/users";
  import { onDestroy } from "svelte";
  import { joinAddress, openDm, roomSummary, type UserResult } from "$lib/backend";
  import { friendlyError } from "$lib/errors";
  import { parseAddress } from "$lib/address";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { spaces } from "$lib/stores/spaces.svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import CreateRoomPage from "./CreateRoomPage.svelte";
  import Page from "./Page.svelte";
  import UserPicker from "./UserPicker.svelte";

  /** "New chat": a 1:1 with someone, a new group or space, or joining by address. */
  let { onClose, onOpen }: { onClose: () => void; onOpen: (roomId: string, isSpace?: boolean) => void } = $props();

  let creating = $state<"group" | "space" | null>(null);
  let joining = $state(false);
  let address = $state("");
  /** Under the address field: why it didn't work. */
  let joinError = $state<string | null>(null);
  /** What we're opening: a person's ID, "saved" or "join". One at a time. */
  let opening = $state<string | null>(null);
  let closed = false;
  onDestroy(() => (closed = true));

  /** Until a new chat reaches the chat list. True = it's a space (those never do). */
  async function arrived(id: string): Promise<boolean> {
    const started = Date.now();
    for (let turn = 0; Date.now() - started < 10_000; turn++) {
      if (chatList.rooms.some((r) => r.id === id)) return false;
      if (spaces.list.some((s) => s.id === id)) return true;
      // A space inside another one isn't listed anywhere: ask what it is (not known at once).
      if (turn % 4 === 0 && (await roomSummary(id).catch(() => null))?.is_space) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  }

  async function open(what: string, get: () => Promise<string>, failed: (reason: string) => void) {
    if (opening) return;
    opening = what;
    try {
      const id = await get();
      const isSpace = await arrived(id);
      // Gone elsewhere meanwhile: don't pull us out of what we're doing.
      if (!closed) onOpen(id, isSpace);
    } catch (e) {
      failed(friendlyError(e));
    } finally {
      opening = null;
    }
  }

  const message = (user: UserResult) =>
    open(user.user_id, () => openDm(user.user_id), (reason) =>
      contextMenu.flash(tr("Couldn't start the chat: {e}", { e: reason }), closed ? undefined : { label: tr("Try again"), run: () => message(user) }),
    );

  const openSaved = () =>
    open("saved", () => saved.open(), (reason) => contextMenu.flash(tr("Couldn't open Saved messages: {e}", { e: reason })));

  function join() {
    if (!address.trim()) return;
    joinError = null;
    if (!parseAddress(address)) {
      joinError = tr("That's not a chat address. It looks like #name:server, or a link someone sent you.");
      return;
    }
    const id = parseAddress(address)!.id;
    void open("join", () => joinAddress(address), (reason) => {
      joinError = /not found|no chat has this address/i.test(reason) || reason === tr("No chat has this address. Check the spelling.")
        ? tr("No chat found at {address}. Check the spelling, or ask for the link again.", { address: id })
        : tr("Couldn't join: {e}", { e: reason });
      if (closed) contextMenu.flash(joinError);
    });
  }

  /** A group's link pasted in the people search. */
  function joinPasted(text: string) {
    address = text;
    joining = true;
    join();
  }
</script>

<Page title={tr("New chat")} {onClose}>
  <button class="m-row" onclick={() => (creating = "group")}>
    <span class="m-icon"><Users size={20} /></span><span class="m-text"><strong>{tr("New group")}</strong></span>
  </button>
  <button class="m-row" onclick={() => (creating = "space")}>
    <span class="m-icon"><LayoutGrid size={20} /></span
    ><span class="m-text"><strong>{tr("New space")}</strong><small>{tr("Group chats and voice channels together")}</small></span>
  </button>
  <button class="m-row" onclick={openSaved} disabled={!!opening}>
    <span class="m-icon"><Bookmark size={20} /></span
    ><span class="m-text"><strong>{tr("Saved messages")}</strong><small>{tr("Notes and things to keep, only you see them")}</small></span>
  </button>
  <button class="m-row" onclick={() => (joining = !joining)} aria-expanded={joining}>
    <span class="m-icon"><Hash size={20} /></span
    ><span class="m-text"><strong>{tr("Join with an address")}</strong><small>{tr("#name:server, or a matrix.to link")}</small></span>
  </button>
  {#if joining}
    <form class="join" onsubmit={(e) => (e.preventDefault(), join())}>
      <input class="m-input" bind:value={address} placeholder={tr("#name:server or https://matrix.to/#/…")} aria-label={tr("Address")} aria-invalid={!!joinError} oninput={() => (joinError = null)} autocapitalize="off" spellcheck="false" />
      <button class="m-btn" disabled={!address.trim() || !!opening}>{opening === "join" ? tr("Joining…") : tr("Join")}</button>
    </form>
    {#if joinError}<p class="m-error" role="alert" {@attach (node) => node.scrollIntoView({ block: "center", behavior: "smooth" })}>{joinError}</p>{/if}
  {/if}

  <h3 class="m-section">{tr("Message someone")}</h3>
  <UserPicker {opening} onPick={message} onAddress={joinPasted} />
</Page>

{#if creating}
  <CreateRoomPage
    kind={creating}
    onClose={() => (creating = null)}
    onCreated={(id) => onOpen(id, creating === "space")}
  />
{/if}

<style>
  .join {
    display: flex;
    gap: 8px;
    margin: 4px 0 8px;
  }
</style>
