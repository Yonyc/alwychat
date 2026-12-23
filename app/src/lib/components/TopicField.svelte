<script lang="ts" module>
  /** Longest topic we save. Nothing is cut while typing or pasting: the counter says it's too long. */
  export const TOPIC_MAX = 2000;
</script>

<script lang="ts">
  /** The topic's text field: as tall as its text, with a counter near the limit. */
  let { value = $bindable(""), placeholder, disabled = false }: { value?: string; placeholder: string; disabled?: boolean } = $props();

  let node = $state<HTMLTextAreaElement>();
  $effect(() => {
    void value;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight + 2}px`;
  });
</script>

<textarea class="m-input" bind:this={node} bind:value {placeholder} {disabled} aria-label={placeholder}></textarea>
{#if value.length > TOPIC_MAX * 0.9}<small class:over={value.length > TOPIC_MAX}>{value.length}/{TOPIC_MAX}</small>{/if}

<style>
  textarea {
    max-height: 40vh;
    resize: none;
  }
  small {
    align-self: flex-end;
    display: block;
    color: var(--muted);
    text-align: right;
  }
  .over {
    color: var(--danger);
    font-weight: 600;
  }
</style>
