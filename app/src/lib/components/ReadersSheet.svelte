<script lang="ts">
  // Who read a message: everyone whose read receipt is on it or on a later message, with when
  // they last read. Opened from the small read avatars under a message.
  import { fade, fly } from "svelte/transition";
  import type { Reader } from "$lib/backend";
  import { onBack } from "$lib/back.svelte";
  import { tr } from "$lib/i18n/index.svelte";
  import { messageStamp } from "$lib/format";
  import Avatar from "./Avatar.svelte";
  import { portal } from "$lib/portal";
  import { focusTrap } from "$lib/focusTrap";
  import { pullToClose } from "$lib/pullToClose";
  import { nameInChat } from "$lib/nickname";

  let {
    readers,
    onClose,
    title = tr("Seen by"),
    sections = null,
  }: {
    readers: Reader[];
    onClose: () => void;
    title?: string;
    /** Grouped instead (poll votes: one group per answer). */
    sections?: { label: string; readers: Reader[] }[] | null;
  } = $props();
  $effect(() => onBack(onClose));
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" use:portal transition:fade={{ duration: 140 }} onclick={onClose}></div>
<div
  class="sheet"
  use:portal
  use:focusTrap
  use:pullToClose={{ onClose }}
  role="dialog"
  aria-label={title}
  transition:fly={{ y: 40, duration: 200 }}
>
  <div class="grip"></div>
  <h2>{title} <span>{readers.length}</span></h2>
  <ul>
    {#each sections ?? [{ label: "", readers }] as group, g (g)}
      {#if group.label}<li class="section"><strong>{group.label}</strong><span>{group.readers.length}</span></li>{/if}
      {#each group.readers as r, i (r.user_id ?? `${r.name}|${i}`)}
        <li>
          <Avatar name={nameInChat(r.user_id, r.name)} mxc={r.avatar} size={36} />
          <span class="who"><strong>{nameInChat(r.user_id, r.name)}</strong><small>{r.user_id}</small></span>
          {#if r.ts}<span class="when">{messageStamp(r.ts)}</span>{/if}
        </li>
      {/each}
    {/each}
  </ul>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgb(0 0 0 / 0.45);
  }
  .sheet {
    position: fixed;
    left: 50%;
    bottom: 0;
    z-index: 71;
    display: flex;
    flex-direction: column;
    width: min(480px, 100%);
    max-height: min(70vh, calc(var(--app-height, 100dvh) - 16px));
    padding: 8px 12px calc(14px + var(--safe-bottom));
    border-top: 1px solid var(--border);
    border-radius: 22px 22px 0 0;
    background: var(--surface);
    box-shadow: 0 -12px 40px rgb(0 0 0 / 0.4);
    translate: -50% var(--drag, 0px);
    transition: translate 0.18s var(--ease);
  }
  .sheet:global(.dragging) {
    transition: none;
  }
  /* A computer: a card in the middle rather than a sheet from the bottom. */
  @media (pointer: fine) and (min-width: 700px) {
    .sheet {
      top: 50%;
      bottom: auto;
      border: 1px solid var(--border);
      border-radius: 18px;
      translate: -50% -50%;
    }
    .grip {
      display: none;
    }
  }
  .grip {
    width: 36px;
    height: 4px;
    margin: 0 auto 10px;
    border-radius: 2px;
    background: var(--border);
  }
  h2 {
    margin: 0 4px 6px;
    font-size: 1rem;
  }
  h2 span {
    color: var(--muted);
    font-weight: normal;
  }
  ul {
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 4px;
  }
  li.section {
    justify-content: space-between;
    padding: 12px 4px 2px;
    font-size: 0.85rem;
  }
  li.section span {
    color: var(--muted);
  }
  .who {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .who strong,
  .who small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .who small,
  .when {
    color: var(--muted);
    font-size: 0.78rem;
  }
  .when {
    flex: none;
  }
</style>
