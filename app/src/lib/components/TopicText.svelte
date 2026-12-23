<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import { openExternal } from "$lib/backend";

  /** A chat's topic: its links open, and a long one is folded after four lines. */
  let { topic }: { topic: string } = $props();

  // Raw text written by others: cut into pieces, never put in the page as HTML.
  const pieces = $derived(topic.split(/(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]}])/g));

  let node = $state<HTMLElement>();
  let open = $state(false);
  let long = $state(false);
  $effect(() => {
    void topic;
    if (node && !open) long = node.scrollHeight > node.clientHeight + 2;
  });
</script>

<div class="topic">
  <p bind:this={node} class:folded={!open}>
    {#each pieces as piece, i (i)}{#if i % 2}<a href={piece} onclick={(e) => (e.preventDefault(), void openExternal(piece))}>{piece}</a>{:else}{piece}{/if}{/each}
  </p>
  {#if long}<button onclick={() => (open = !open)}>{open ? tr("Show less") : tr("Show more")}</button>{/if}
</div>

<style>
  .topic {
    max-width: 100%;
    color: var(--muted);
  }
  p {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  p.folded {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
    line-clamp: 4;
  }
  a {
    color: inherit;
    text-decoration: underline;
  }
  button {
    padding: 8px 12px;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 0.9rem;
    font-weight: 600;
    cursor: pointer;
  }
</style>
