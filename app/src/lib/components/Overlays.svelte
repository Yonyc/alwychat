<script lang="ts">
  // Above everything else in the app: questions (stores/confirm) and short messages
  // (contextMenu.flash). Mounted once, in the root layout.
  import { tr } from "$lib/i18n/index.svelte";
  import { confirm } from "$lib/stores/confirm.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { onBack } from "$lib/back.svelte";
  import { focusTrap } from "$lib/focusTrap";
  import { calm } from "$lib/motion";
  import { fade, scale } from "svelte/transition";

  const q = $derived(confirm.question);
  const asking = $derived(!!q);
  $effect(() => {
    if (asking) return onBack(() => confirm.answer(false));
  });
</script>

{#if q}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" transition:fade={{ duration: 120 }} onclick={(e) => e.target === e.currentTarget && confirm.answer(false)}>
    <div class="ask" role="alertdialog" aria-modal="true" aria-label={q.title} use:focusTrap transition:scale={{ start: 0.96, duration: calm(140) }}>
      <h3>{q.title}</h3>
      {#if q.text}<p>{q.text}</p>{/if}
      <div class="buttons">
        {#if q.other}<button class="m-btn plain other" onclick={() => confirm.answer("other")}>{q.other}</button>{/if}
        <button class="m-btn plain" onclick={() => confirm.answer(false)}>{tr("Cancel")}</button>
        <button class="m-btn" class:danger={q.danger} onclick={() => confirm.answer(true)}>{q.action}</button>
      </div>
    </div>
  </div>
{/if}

{#if contextMenu.toast}
  {@const t = contextMenu.toast}
  <div class="toast" role="status" transition:fade={{ duration: 150 }}>
    <span>{t.message}</span>
    {#if t.action}
      <button
        onclick={() => {
          // Taken first: dismissing empties `t`.
          const run = t.action?.run;
          contextMenu.dismissToast();
          run?.();
        }}>{t.action.label}</button
      >
    {/if}
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 900;
    display: grid;
    padding: 20px;
    place-items: center;
    background: rgb(0 0 0 / 0.55);
  }
  .ask {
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
  }
  p {
    margin: 0;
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
  .other {
    margin-right: auto;
  }
  .toast {
    position: fixed;
    /* Clear of what sits at the bottom: the message field, the tabs, a call's buttons. */
    bottom: calc(92px + var(--safe-bottom));
    left: 50%;
    z-index: 901;
    display: flex;
    align-items: center;
    gap: 14px;
    width: max-content;
    max-width: calc(100vw - 32px);
    padding: 10px 16px;
    border: 1px solid var(--border);
    border-radius: 20px;
    background: var(--surface-2);
    color: var(--text);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
    font-size: 0.88rem;
    transform: translateX(-50%);
  }
  .toast button {
    padding: 4px 6px;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
