<script lang="ts">
  // "Report Léa?": what's wrong, for the administrators of our server. Opened with
  // `contextMenu.reporting = {…}` from someone's page or menu, drawn by ContextMenu.svelte.
  import { tr } from "$lib/i18n/index.svelte";
  import { members, reportUser } from "$lib/backend";
  import { friendlyError } from "$lib/errors";
  import { chat } from "$lib/stores/chat.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import Dialog from "./Dialog.svelte";

  let { person }: { person: { userId: string; name: string; roomId: string | null } } = $props();

  let reason = $state("");
  let busy = $state(false);
  let error = $state<string | null>(null);
  const close = () => (contextMenu.reporting = null);

  /** A chat they're in: servers without reports about people get one about it, naming them. Their
   * page opened from a message doesn't say which chat: the open one, if they're really in it. */
  async function metIn() {
    if (person.roomId || !chat.roomId) return person.roomId;
    const list = await members(chat.roomId).catch(() => []);
    return list.some((m) => m.user_id === person.userId) ? chat.roomId : null;
  }

  async function send() {
    if (busy || !reason.trim()) return;
    busy = true;
    error = null;
    try {
      await reportUser(person.userId, await metIn(), reason.trim());
      close();
      contextMenu.flash(tr("Reported, thanks"));
    } catch (e) {
      // The question stays, with what was typed.
      error = friendlyError(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog
  title={tr("Report {name}?", { name: person.name })}
  text={tr("The administrators of your server will see who you're reporting and what you write here. {name} isn't told.", { name: person.name })}
  onClose={close}
>
  <textarea class="m-input" rows="3" bind:value={reason} placeholder={tr("What's wrong?")} aria-label={tr("What's wrong?")}></textarea>
  {#if error}<p class="m-error" role="alert">{error}</p>{/if}
  {#snippet buttons()}
    <button class="m-btn plain" onclick={close}>{tr("Cancel")}</button>
    <button class="m-btn danger" disabled={busy || !reason.trim()} onclick={send}>{busy ? tr("Sending…") : tr("Report")}</button>
  {/snippet}
</Dialog>

<style>
  textarea {
    box-sizing: border-box;
    width: 100%;
    resize: vertical;
  }
  .m-error {
    margin: 10px 0 0;
  }
</style>
