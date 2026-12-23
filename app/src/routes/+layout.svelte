<script lang="ts">
  import "../app.css";
  import { prefs } from "$lib/stores/prefs.svelte";
  import { emojiStyle } from "$lib/stores/emojiStyle.svelte";
  import { appLock } from "$lib/stores/applock.svelte";
  import LockScreen from "$lib/components/LockScreen.svelte";
  import Overlays from "$lib/components/Overlays.svelte";
  import EdgeBack from "$lib/components/EdgeBack.svelte";
  import TitleBar from "$lib/components/TitleBar.svelte";
  import { hasTitlebar, isIOS, isTauri } from "$lib/backend";
  import { watchAway } from "$lib/away";
  import { takeKeys } from "$lib/keyGuard";
  import { watchTouchHold } from "$lib/touchHold";

  prefs.load().catch(() => {});
  emojiStyle.start();
  appLock.start().catch(() => {});
  watchAway();
  watchTouchHold();

  let { children } = $props();

  /** The iPhone app, or the web version on its home screen: no system gesture goes back there. */
  const swipesBack =
    isIOS && (isTauri || matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true);

  // Until we know whether the app is locked, keys go nowhere either (the lock screen then takes them).
  $effect(() => {
    if (appLock.checking) return takeKeys(() => null);
  });

  /** The webview's own menu (Back, Forward, Reload…) means nothing in the app: only text
   * fields keep it (copy, paste, spelling). Shift + right-click still shows it. */
  function noBrowserMenu(e: MouseEvent) {
    // (Our own long-press event on iPhone: "prevented" there means a menu opened, see touchHold.ts.)
    if (e.shiftKey || !e.isTrusted) return;
    const t = e.target as Element | null;
    if (t?.closest?.("input, textarea, [contenteditable]:not([contenteditable=false])")) return;
    e.preventDefault();
  }

  /** A file dropped where nothing takes it: the webview would leave the app to show it. */
  function noDrop(e: DragEvent) {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
  }
</script>

<svelte:window oncontextmenu={noBrowserMenu} ondragover={noDrop} ondrop={noDrop} />

<!-- Locked: nothing in the app can be clicked, typed in or focused (a call ringing is outside,
     see toBody). -->
<div style:display="contents" inert={appLock.locked || appLock.checking}>
  {@render children()}
  <Overlays />
</div>
{#if appLock.checking}
  <div class="cover"></div>
{:else if appLock.locked}
  <LockScreen />
{/if}
{#if hasTitlebar}<TitleBar />{/if}
{#if swipesBack}<EdgeBack />{/if}

<style>
  /* Until we know whether the app is locked, nothing shows. */
  .cover {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: var(--bg);
  }
</style>
