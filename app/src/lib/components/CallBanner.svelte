<script lang="ts">
  // In a call while reading a chat (wide screens; phones have the call controls above the
  // composer): one click back to the call screen. Sits under the chat header.
  import { slide } from "svelte/transition";
  import { tr } from "$lib/i18n/index.svelte";
  import { call } from "$lib/stores/call.svelte";
</script>

{#if call.active && call.minimized && call.docked}
  <button class="call-banner" onclick={() => (call.minimized = false)} transition:slide={{ duration: 160 }}>
    <span class="call-dot"></span>
    <span class="call-what">{call.duration ? `${tr("In a call: {name}", { name: call.roomName })} · ${call.duration}` : tr("In a call: {name}", { name: call.roomName })}</span>
    <span class="call-back">{tr("Return to call")}</span>
  </button>
{/if}

<style>
  .call-banner {
    position: relative;
    z-index: 2;
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px 16px;
    border: none;
    border-radius: 0;
    background: #248046;
    color: #fff;
    font: inherit;
    font-size: 0.9rem;
    text-align: left;
    cursor: pointer;
  }
  .call-banner:hover {
    background: #1f6f3d;
  }
  .call-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #fff;
    animation: call-pulse 1.6s ease-in-out infinite;
  }
  @keyframes call-pulse {
    50% {
      opacity: 0.35;
    }
  }
  .call-what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .call-back {
    flex: none;
    padding: 3px 10px;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.18);
    font-weight: 600;
  }
</style>
