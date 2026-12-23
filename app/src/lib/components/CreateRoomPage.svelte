<script lang="ts" module>
  import type { UserResult } from "$lib/backend";

  type Access = "private" | "space" | "public";
  interface Draft {
    name: string;
    topic: string;
    access: Access;
    encrypted: boolean;
    photo: string | null;
    invite: UserResult[];
    at: number;
  }
  /** Half-filled forms: going back by mistake doesn't lose the name and the people picked.
   * Kept a few minutes, one per kind and place, for the account that wrote it. */
  const drafts = new Map<string, Draft>();
  const KEEP = 10 * 60_000;
</script>

<script lang="ts">
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { onDestroy, untrack } from "svelte";
  import { createRoom, setRoomAvatar } from "$lib/backend";
  import { friendlyError } from "$lib/errors";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { me } from "$lib/stores/me.svelte";
  import { nav } from "$lib/stores/nav.svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import AvatarEdit from "./AvatarEdit.svelte";
  import Page from "./Page.svelte";
  import TopicField, { TOPIC_MAX } from "./TopicField.svelte";
  import UserPicker from "./UserPicker.svelte";

  /** New group chat or space; `parent`: created inside that space. */
  let {
    kind,
    parent = null,
    parentName = "",
    onClose,
    onCreated,
  }: {
    kind: "group" | "space";
    parent?: string | null;
    parentName?: string;
    onClose: () => void;
    onCreated: (roomId: string) => void;
  } = $props();

  const draftKey = untrack(() => `${me.profile?.user_id}:${kind}:${parent}`);
  const old = drafts.get(draftKey);
  const kept = old && Date.now() - old.at < KEEP ? old : null;
  let name = $state(kept?.name ?? "");
  let topic = $state(kept?.topic ?? "");
  let access = $state<Access>(untrack(() => kept?.access ?? (parent ? "space" : "private")));
  let encrypted = $state(kept?.encrypted ?? true);
  let photo = $state<string | null>(kept?.photo ?? null);
  let invite = $state<UserResult[]>(kept?.invite ?? []);
  let created = false;
  let closed = false;
  onDestroy(() => {
    closed = true;
    if (created || !(name.trim() || topic.trim() || photo || invite.length)) drafts.delete(draftKey);
    else drafts.set(draftKey, { name, topic, access, encrypted, photo, invite: $state.snapshot(invite), at: Date.now() });
  });

  let busy = $state(false);
  let error = $state<string | null>(null);

  const ready = $derived(!!name.trim() && topic.length <= TOPIC_MAX);

  async function create() {
    if (!ready || busy) return;
    busy = true;
    error = null;
    try {
      const id = await createRoom({
        kind,
        name,
        topic,
        access,
        encrypted: kind === "group" && encrypted && access !== "public",
        parent,
        invite: invite.map((u) => u.user_id),
      });
      created = true;
      drafts.delete(draftKey);
      // The photo needs the room to exist (and us to be in it).
      if (photo) await setRoomAvatar(id, photo).catch((e) => contextMenu.flash(tr("Created, but without its photo: {e}", { e: friendlyError(e) })));
      // Spaces don't show in the chat list; chats do once the sync brings them.
      if (kind === "group") {
        const started = Date.now();
        while (!chatList.rooms.some((r) => r.id === id) && Date.now() - started < 10_000) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      if (!closed) return onCreated(id);
      // We went somewhere else meanwhile: say so rather than jump there.
      contextMenu.flash(tr("{name} was created", { name: name.trim() }), {
        label: tr("Open"),
        run: () => (kind === "space" ? nav.openSpace(id) : nav.openChat(id)),
      });
    } catch (e) {
      error = friendlyError(e);
      if (closed) contextMenu.flash(error);
    } finally {
      busy = false;
    }
  }
</script>

<Page title={kind === "space" ? tr("New space") : parent ? tr("New chat in {parentName}", { parentName: parentName }) : tr("New group")} {onClose}>
  <AvatarEdit name={name || "?"} mxc={null} initial={photo} square={kind === "space"} onPicked={(data) => void (photo = data)} />
  <h3 class="m-section">{tr("Name")}</h3>
  <input class="m-input" bind:value={name} maxlength="80" placeholder={kind === "space" ? tr("My space") : tr("Group name")} />
  {#if kind === "group" && !parent}{@render people()}{/if}
  <h3 class="m-section">{tr("Topic")} <small>{tr("(optional)")}</small></h3>
  <TopicField bind:value={topic} placeholder={tr("What is it about?")} />

  <h3 class="m-section">{tr("Who can join")}</h3>
  <div class="m-seg">
    <button class:on={access === "private"} aria-pressed={access === "private"} onclick={() => (access = "private")}>{tr("Invite only")}</button>
    {#if parent}<button class:on={access === "space"} aria-pressed={access === "space"} onclick={() => (access = "space")}>{tr("Space members")}</button>{/if}
    <button class:on={access === "public"} aria-pressed={access === "public"} onclick={() => (access = "public")}>{tr("Anyone with the link")}</button>
  </div>
  <p class="m-hint">
    {#if access === "private"}{tr("Only people you invite can join.")}
    {:else if access === "space"}{tr("Everyone in {parentName} can find and join it.", { parentName: parentName })}
    {:else}{tr("Anyone who has the link (or finds the address) can join.")}{/if}
  </p>

  {#if kind === "group"}
    <label class="m-row">
      <span class="m-text"
        ><strong>{tr("End-to-end encrypted")}</strong><small
          >{access === "public"
            ? tr("Not for chats anyone can join: new members couldn't read the history.")
            : tr("Only members can read messages. It can't be turned off later.")}</small
        ></span
      >
      <!-- Shows what will be created; our own choice comes back with "Invite only". -->
      <input
        type="checkbox"
        role="switch"
        checked={encrypted && access !== "public"}
        disabled={access === "public"}
        onchange={(e) => (encrypted = e.currentTarget.checked)}
      />
    </label>
  {:else}
    <p class="m-hint">{tr("A space groups chats together, like a Discord server. You can add chats and voice channels once it's created.")}</p>
  {/if}

  {#if kind === "space" || parent}{@render people()}{/if}

  <div class="sticky">
    {#if error}<p class="m-error" role="alert">{error}</p>{/if}
    <button class="m-btn" disabled={!ready || busy} onclick={create}>
      {#if busy}{tr("Creating…")}
      {:else}
        {kind === "space" ? tr("Create space") : tr("Create group")}{invite.length ? ` · ${trn(invite.length, "{n} person", "{n} people")}` : ""}
      {/if}
    </button>
  </div>
</Page>

{#snippet people()}
  <h3 class="m-section">{tr("Invite people")} <small>{tr("(optional)")}</small></h3>
  <UserPicker multiple bind:picked={invite} recentMax={5} />
{/snippet}

<style>
  small {
    font-weight: 400;
    text-transform: none;
    letter-spacing: 0;
  }
  .sticky {
    position: sticky;
    bottom: 0;
    padding: 12px 0 6px;
    background: var(--bg);
  }
  .sticky .m-btn {
    width: 100%;
  }
  .sticky .m-error {
    margin-top: 0;
  }
</style>
