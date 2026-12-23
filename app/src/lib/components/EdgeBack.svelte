<script lang="ts">
  // iPhone: a swipe from the left edge goes back, as in Apple's own apps: it closes what Android's
  // back gesture would (back.svelte.ts). An arrow follows the finger, and fills once letting go
  // goes back. Mounted once, in the root layout. (In mobile Safari the browser has its own.)
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import { topLayer } from "$lib/back.svelte";
  import { appLock } from "$lib/stores/applock.svelte";
  import { inBody } from "$lib/layout";
  import { calm } from "$lib/motion";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";

  /** The gesture starts this close to the edge, and goes back past FAR (or FLICK, when fast). */
  const EDGE = 24;
  const FAR = 70;
  const FLICK = 30;
  /** px per ms. */
  const FAST = 0.4;

  /** Following a finger: its height on the page and how far it is from where it started. */
  let shown = $state<{ y: number; dx: number } | null>(null);
  const far = $derived(!!shown && shown.dx >= FAR);

  /** What keeps a finger that starts at the edge: sliders, places to draw or move a photo, and
   * rows already scrolled sideways (they go back to their start first). */
  function keepsIt(target: Element | null) {
    if (target?.closest?.("input[type=range], [role=slider], [data-keeps-edge]")) return true;
    for (let el = target; el; el = el.parentElement)
      if (el.scrollLeft > 0 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    return false;
  }

  onMount(() => {
    let start: { id: number; x: number; y: number; t: number; target: Element } | null = null;
    let claimed = false;
    const reset = () => {
      start = null;
      claimed = false;
      shown = null;
    };

    // Ahead of every component (capture): while the finger may be ours, they don't see it move
    // (swipe to reply, a sideways viewer…); a vertical one is given back to them.
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (!e.isPrimary) return reset();
      reset();
      const top = topLayer();
      if (e.clientX > EDGE || !top || appLock.locked) return;
      // Two panes (an iPad): the open chat isn't on top of anything.
      if (!top.escape && innerWidth > 720) return;
      const target = e.target as Element;
      if (!keepsIt(target)) start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, target };
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id || !e.isTrusted) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!claimed && Math.hypot(dx, dy) >= 6) {
        if (dx <= Math.abs(dy) * 1.2) return reset();
        claimed = true;
        // A long press waiting there, or a drag just started, is over.
        start.target.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: e.pointerId, pointerType: "touch", isPrimary: true, clientX: start.x, clientY: start.y }));
      }
      e.stopPropagation();
      if (claimed) follow(e);
    };
    const follow = (at: { clientX: number; clientY: number }) => {
      const dx = Math.max(0, at.clientX - start!.x);
      if ((shown?.dx ?? 0) < FAR && dx >= FAR) navigator.vibrate?.(8);
      shown = { y: inBody(at).y, dx };
    };
    // Scrolling started under the finger ends pointer events, not touch events: those tell the rest.
    const touchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) return reset();
      if (claimed && start) follow(e.touches[0]);
    };
    const touchEnd = (e: TouchEvent) => {
      if (!start) return;
      const at = e.changedTouches[0];
      const dx = at.clientX - start.x;
      const goes = claimed && e.type === "touchend" && (dx >= FAR || (dx >= FLICK && dx / Math.max(1, e.timeStamp - start.t) > FAST));
      reset();
      if (goes) topLayer()?.close();
    };
    const opts = { capture: true, passive: true };
    window.addEventListener("pointerdown", down, opts);
    window.addEventListener("pointermove", move, opts);
    window.addEventListener("touchmove", touchMove, opts);
    window.addEventListener("touchend", touchEnd, opts);
    window.addEventListener("touchcancel", touchEnd, opts);
    return () => {
      window.removeEventListener("pointerdown", down, opts);
      window.removeEventListener("pointermove", move, opts);
      window.removeEventListener("touchmove", touchMove, opts);
      window.removeEventListener("touchend", touchEnd, opts);
      window.removeEventListener("touchcancel", touchEnd, opts);
    };
  });
</script>

{#if shown}
  <span
    class="arrow"
    class:far
    aria-hidden="true"
    style:top="{shown.y}px"
    style:transform="translate({Math.min(shown.dx, FAR + (shown.dx - FAR) * 0.15) * 0.75 - 44}px, -50%)"
    style:opacity={Math.min(1, shown.dx / 40)}
    out:fade={{ duration: calm(120) }}><ChevronLeft size={24} /></span
  >
{/if}

<style>
  .arrow {
    position: fixed;
    left: 0;
    z-index: 950;
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--surface-2);
    color: var(--text);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.35);
    pointer-events: none;
  }
  .arrow.far {
    border-color: transparent;
    background: var(--accent);
    color: white;
  }
</style>
