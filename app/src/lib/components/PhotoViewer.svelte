<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import X from "@lucide/svelte/icons/x";
  import { fade, scale } from "svelte/transition";
  import { mediaUrl, plainFileUrl } from "$lib/media";
  import { onBack } from "$lib/back.svelte";
  import { onMount } from "svelte";
  import { viewerRotation } from "$lib/backend";
  import { prefs } from "$lib/stores/prefs.svelte";
  import { focusTrap } from "$lib/focusTrap";
  import { calm } from "$lib/motion";

  /** One profile photo full screen (someone's avatar, a chat's photo): the small version at once,
   * the original over it once loaded. Tap anywhere or back to close. */
  let { mxc, name, onClose }: { mxc: string; name: string; onClose: () => void } = $props();

  let full = $state(false);
  /** The original couldn't be loaded; each try has its own address, so it's really asked again. */
  let failed = $state(false);
  let attempt = $state(0);
  const url = $derived(`${plainFileUrl(mxc)}${attempt ? `&retry=${attempt}` : ""}`);
  $effect(() => onBack(onClose));
  // Phones stay upright except while a photo or video is open.
  onMount(() => {
    void viewerRotation(true);
    prefs.setDarkBars(true, "viewer");
    return () => {
      void viewerRotation(false);
      prefs.setDarkBars(false, "viewer");
    };
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="viewer" use:focusTrap transition:fade={{ duration: calm(150) }} onclick={onClose} role="dialog" aria-modal="true" aria-label={name} tabindex="-1">
  <button class="close" onclick={onClose} aria-label={tr("Close")}><X size={22} /></button>
  <div class="photo" transition:scale={{ start: 0.85, duration: calm(180) }}>
    <img class="small" src={mediaUrl(mxc, 320)} alt="" class:hidden={full} />
    <img src={url} alt={name} onload={() => (full = true)} onerror={() => (failed = true)} class:hidden={!full} />
  </div>
  <p>{name}</p>
  {#if failed}
    <div class="note">
      <span>{tr("Couldn't load the full photo")}</span>
      <button onclick={(e) => (e.stopPropagation(), (failed = false), attempt++)}>{tr("Try again")}</button>
    </div>
  {/if}
</div>

<style>
  .viewer {
    position: fixed;
    /* The whole screen, under the phone's bars too. */
    inset: calc(-1 * var(--edge-top)) calc(-1 * var(--edge-right)) calc(-1 * var(--edge-bottom)) calc(-1 * var(--edge-left));
    z-index: 80;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 16px;
    background: rgb(0 0 0 / 0.92);
    color: #fff;
  }
  .close {
    position: absolute;
    top: calc(12px + var(--safe-top) + var(--edge-top));
    right: calc(12px + var(--edge-right) + var(--window-controls));
    display: grid;
    place-items: center;
    width: 42px;
    height: 42px;
    border: none;
    border-radius: 50%;
    background: rgb(255 255 255 / 0.14);
    color: #fff;
    cursor: pointer;
  }
  .photo {
    display: grid;
    width: min(88vw, 70vh, 640px);
    aspect-ratio: 1;
  }
  img {
    grid-area: 1 / 1;
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: 18px;
  }
  .small {
    filter: blur(2px);
  }
  .hidden {
    visibility: hidden;
  }
  .note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 14px;
  }
  .note button {
    min-height: 40px;
    padding: 8px 18px;
    border: none;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.16);
    color: #fff;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  p {
    margin: 0;
    font-weight: 600;
    font-size: 1.1rem;
  }
</style>
