<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import type { Snippet } from "svelte";
  import { onBack } from "$lib/back.svelte";
  import { focusTrap } from "$lib/focusTrap";

  /** A question that needs more than words (a reason to type, chats to tick), in the middle of
   * the screen. For a plain "are you sure?" use `confirm.ask`, which looks the same. */
  let {
    title,
    text = "",
    onClose,
    children,
    buttons,
  }: {
    title: string;
    text?: string;
    /** Back, Escape and a tap outside. */
    onClose: () => void;
    children?: Snippet;
    buttons: Snippet;
  } = $props();

  $effect(() => onBack(() => onClose()));
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" transition:fade={{ duration: 120 }} onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="ask" role="alertdialog" aria-modal="true" aria-label={title} use:focusTrap transition:scale={{ start: 0.96, duration: 140 }}>
    <h3>{title}</h3>
    {#if text}<p>{text}</p>{/if}
    {@render children?.()}
    <div class="buttons">{@render buttons()}</div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 80;
    display: grid;
    padding: 20px;
    place-items: center;
    background: rgb(0 0 0 / 0.55);
  }
  .ask {
    box-sizing: border-box;
    width: min(420px, 100%);
    max-height: 100%;
    overflow-y: auto;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 18px;
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.45);
  }
  h3 {
    margin: 0 0 8px;
    font-size: 1.12rem;
    overflow-wrap: anywhere;
  }
  p {
    margin: 0 0 12px;
    color: var(--muted);
    line-height: 1.45;
    white-space: pre-line;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 18px;
  }
</style>
