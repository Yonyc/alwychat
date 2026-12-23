<script lang="ts">
  import { untrack } from "svelte";
  import { peek } from "$lib/cache";
  import { tr, trc } from "$lib/i18n/index.svelte";
  import type { UserResult } from "$lib/backend";
  import { onBack } from "$lib/back.svelte";
  import { friendlyError } from "$lib/errors";
  import { blocked } from "$lib/stores/blocked.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import Avatar from "./Avatar.svelte";
  import Page from "./Page.svelte";
  import UserPicker from "./UserPicker.svelte";

  /** Blocked (ignored) people: their messages and invites are hidden, on every device. */
  let { onClose }: { onClose: () => void } = $props();

  let loaded = $state(!!peek<UserResult[]>("blocked"));
  let adding = $state(false);
  let busy = $state<string | null>(null);
  let failed = $state(false);
  function load() {
    failed = false;
    void blocked.refresh().then((ok) => (ok ? (loaded = true) : (failed = !loaded)));
  }
  $effect(() => untrack(load));
  $effect(() => {
    if (adding) return onBack(() => (adding = false));
  });

  async function set(user: UserResult, on: boolean) {
    busy = user.user_id;
    adding = false;
    try {
      await blocked.set(user, on);
      // One tap in a list of close friends: easy to undo.
      if (on) contextMenu.flash(tr("{name} is blocked", { name: user.name }), { label: trc("toast", "Undo"), run: () => set(user, false) });
    } catch (e) {
      contextMenu.flash(friendlyError(e));
    } finally {
      busy = null;
    }
  }
</script>

<Page title={tr("Blocked people")} {onClose}>
  <p class="m-hint">{tr("You don't see messages or invites from people you block. They aren't told.")}</p>
  {#each blocked.list as u (u.user_id)}
    <div class="m-row">
      <Avatar name={u.name} mxc={u.avatar} size={40} />
      <span class="m-text"><strong>{u.name}</strong><small>{u.user_id}</small></span>
      <button class="m-btn plain" disabled={busy === u.user_id} onclick={() => set(u, false)}>{tr("Unblock")}</button>
    </div>
  {:else}
    {#if failed}
      <p class="m-error" role="alert">{tr("Couldn't load the list. Check your connection.")}</p>
      <button class="m-btn plain" onclick={load}>{tr("Try again")}</button>
    {:else}<p class="m-hint">{loaded ? tr("Nobody is blocked.") : tr("Loading…")}</p>{/if}
  {/each}
  {#if adding}
    <div class="head">
      <h3 class="m-section">{tr("Block someone")}</h3>
      <button class="m-btn plain" onclick={() => (adding = false)}>{tr("Cancel")}</button>
    </div>
    <UserPicker exclude={blocked.list.map((u) => u.user_id)} onPick={(u) => set(u, true)} />
  {:else}
    <button class="m-btn plain wide" onclick={() => (adding = true)}>{tr("Block someone")}</button>
  {/if}
</Page>

<style>
  .head {
    display: flex;
    align-items: end;
    justify-content: space-between;
    margin-top: 12px;
  }
  .wide {
    width: 100%;
    margin-top: 12px;
  }
</style>
