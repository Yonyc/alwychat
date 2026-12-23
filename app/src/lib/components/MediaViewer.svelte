<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import X from "@lucide/svelte/icons/x";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import { onMount, untrack } from "svelte";
  import { fade, scale } from "svelte/transition";
  import { eventMediaUrl, playableUrl } from "$lib/media";
  import { saveToGallery } from "$lib/save";
  import { onBack } from "$lib/back.svelte";
  import { viewerRotation } from "$lib/backend";
  import { prefs } from "$lib/stores/prefs.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { copyImage } from "$lib/menus";
  import Download from "@lucide/svelte/icons/download";
  import Images from "@lucide/svelte/icons/images";
  import ImageIcon from "@lucide/svelte/icons/image";
  import Forward from "@lucide/svelte/icons/forward";
  import MessageSquare from "@lucide/svelte/icons/message-square";
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import Play from "@lucide/svelte/icons/play";
  import ChevronUp from "@lucide/svelte/icons/chevron-up";
  import { focusTrap } from "$lib/focusTrap";
  import { clockTime, messageStamp, shortTime } from "$lib/format";
  import { calm } from "$lib/motion";
  import { claim } from "$lib/playback.svelte";

  /** "Today, 14:03", "Tue, 14:03", "12 Mar, 14:03": short, it shares the top with the buttons. */
  const stamp = (ms: number) => (Date.now() - ms < 86_400_000 ? messageStamp(ms) : `${shortTime(ms)}, ${clockTime(ms)}`);

  type Item = {
    media: string;
    kind: "image" | "video";
    caption: string | null;
    event_id?: string;
    /** Who sent it, and when. */
    sender?: string;
    timestamp?: number;
  };
  let {
    items,
    index: start = 0,
    onClose,
    onShow,
    onSeen,
    roomId,
    locked = false,
  }: {
    items: Item[];
    index?: number;
    onClose: () => void;
    /** The chat the items come from (Forward). */
    roomId?: string;
    /** View once: nothing to keep or pass on (no Save, Forward, Copy, menu…). */
    locked?: boolean;
    /** A photo or video is really on screen (view once: now it counts as opened). */
    onSeen?: (index: number) => void;
    /** "Show in chat" for the photo on screen (shared media: jump to its message). */
    onShow?: (index: number) => void;
  } = $props();

  // The album position starts where the user clicked, then the viewer owns it.
  let index = $state(untrack(() => start));
  const item = $derived(items[index]);
  /** Shown full size (until then: the small version and a loading ring). */
  const ready = $state<Record<number, boolean>>({});
  /** Couldn't be loaded: the small version stays, with "Try again". */
  const failed = $state<Record<number, boolean>>({});
  /** Tries so far; each has its own address, so the system really asks again. */
  const attempts = $state<Record<number, number>>({});
  const fullUrl = (media: string, attempt = 0) => `${eventMediaUrl(media)}${attempt ? `?retry=${attempt}` : ""}`;
  /** Where a video was when it broke off (it goes on from there). */
  const resumeAt: Record<number, number> = {};

  function shown(i: number) {
    if (i === index) onSeen?.(i);
  }
  function fail(i: number, video?: HTMLVideoElement) {
    if (video?.currentTime) resumeAt[i] = video.currentTime;
    ready[i] = false;
    failed[i] = true;
    if (i === index) showButtons();
  }
  function tryAgain(i: number) {
    failed[i] = false;
    attempts[i] = (attempts[i] ?? 0) + 1;
    // The button is gone: the keyboard stays with the viewer.
    if (document.activeElement?.closest(".not-loaded")) viewer?.focus({ preventScroll: true });
  }
  function videoReady(i: number, video: HTMLVideoElement) {
    ready[i] = true;
    if (resumeAt[i]) video.currentTime = resumeAt[i];
    delete resumeAt[i];
  }

  function step(delta: number) {
    const next = Math.max(0, Math.min(items.length - 1, index + delta));
    if (next === index) return;
    // A video starts over when it's shown again.
    if (item.kind === "video") ready[index] = false;
    index = next;
    showButtons();
    wholeCaption = false;
    resetZoom();
  }

  // Zoom (photos and videos): pinch, wheel, double tap / double click; drag to move around when zoomed.
  // Coordinates are relative to the screen's centre, where the photo is centred.
  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let height = $state(1);
  let zooming = $state(false);
  const MAX_ZOOM = 5;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { dist: number; zoom: number; midX: number; midY: number; panX: number; panY: number } | null = null;
  let pan: { id: number; x: number; y: number; panX: number; panY: number } | null = null;

  function resetZoom() {
    zoom = 1;
    panX = panY = 0;
    pinch = pan = null;
  }
  /** The photo or video on screen. */
  const shownMedia = () => viewer?.querySelector<HTMLElement>(".slide.current :is(img:not(.preview), video)");
  /** The photo's edges stop at the screen's; a side shorter than the screen stays centred. */
  function clampPan() {
    const el = shownMedia();
    if (!el) return;
    const pad = getComputedStyle(el.closest(".slide")!);
    // The slide leaves unequal room above and below: its middle isn't quite the screen's.
    const off = (parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom)) / 2;
    const maxX = Math.max(0, (el.offsetWidth * zoom - width) / 2);
    const maxY = Math.max(0, (el.offsetHeight * zoom - height) / 2);
    panX = Math.max(-maxX, Math.min(maxX, panX));
    panY = maxY ? Math.max(-maxY - off, Math.min(maxY - off, panY)) : 0;
  }
  // The phone was turned, or the window resized.
  $effect(() => {
    void [width, height];
    untrack(() => zoom > 1 && clampPan());
  });
  /** Screen position → px from the viewer's centre (it covers the phone's bars too). */
  function fromCentre(clientX: number, clientY: number) {
    const r = viewer!.getBoundingClientRect();
    return { x: clientX - r.left - width / 2, y: clientY - r.top - height / 2 };
  }
  /** Zoom to `next` keeping the screen point (x, y) where it is. */
  function zoomAt(next: number, x: number, y: number) {
    next = Math.max(1, Math.min(MAX_ZOOM, next));
    const at = fromCentre(x, y);
    const k = next / zoom;
    panX = at.x - (at.x - panX) * k;
    panY = at.y - (at.y - panY) * k;
    zoom = next;
    if (zoom === 1) panX = panY = 0;
    clampPan();
  }
  const onCaption = (e: Event) => !!(e.target as Element).closest?.(".footer");
  function wheel(e: WheelEvent) {
    // An unfolded caption scrolls by itself.
    if (!item || onCaption(e)) return;
    e.preventDefault();
    zoomAt(zoom * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }
  // Svelte's wheel listeners are passive (can't stop the page scrolling): add our own.
  let viewer = $state<HTMLElement>();
  $effect(() => {
    const el = viewer;
    if (!el) return;
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });
  function toggleZoom(e: MouseEvent) {
    e.stopPropagation();
    clearTimeout(tapTimer);
    if (zoom > 1) resetZoom();
    else zoomAt(2.5, e.clientX, e.clientY);
  }

  // Phones: a tap on the picture hides the buttons and the caption, or brings them back. It waits
  // to be sure no second tap follows (that one zooms, at once).
  let bare = $state(false);
  let touched = false;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  function showButtons() {
    clearTimeout(tapTimer);
    bare = false;
  }
  function tapped() {
    tapTimer = setTimeout(() => (bare = !bare), 280);
  }
  function photoTap(e: MouseEvent) {
    e.stopPropagation();
    clearTimeout(tapTimer);
    // (The second click of a double tap; a finger that swiped or moved a zoomed photo.)
    if (touched && !swiped && e.detail < 2) tapped();
  }
  // A player with its own controls gets no click from a finger (Android): its taps are read here.
  let videoTap = { x: 0, y: 0, t: 0, last: 0 };
  function videoDown(e: PointerEvent) {
    videoTap = { ...videoTap, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }
  function videoUp(e: PointerEvent & { currentTarget: HTMLVideoElement }) {
    if (e.pointerType !== "touch") return;
    const { x, y, t, last } = videoTap;
    if (pinch || Math.hypot(e.clientX - x, e.clientY - y) > 10 || e.timeStamp - t > 400) return;
    clearTimeout(tapTimer);
    videoTap.last = e.timeStamp;
    // A double tap (the player skips with it), or the player's own buttons at the bottom…
    if (t - last < 280 || e.clientY > e.currentTarget.getBoundingClientRect().bottom - 64) return;
    tapped();
  }
  /** …and in its middle: that tap played, paused or skipped, it wasn't for us. */
  const playerTap = () => clearTimeout(tapTimer);
  onMount(() => playerTap);

  /** Saving: how many are done, of how many. */
  let saving = $state<{ done: number; of: number } | null>(null);
  async function save(all: boolean) {
    if (saving) return;
    const media = all ? items.map((i) => i.media) : [item.media];
    saving = { done: 0, of: media.length };
    const message = await saveToGallery(media, (done) => (saving = { done, of: media.length }));
    saving = null;
    contextMenu.flash(message);
  }

  function openMenu(e: MouseEvent) {
    if (locked) return void e.preventDefault();
    const it = item;
    contextMenu.show(e, [
      { label: tr("Save"), icon: Download, run: () => void save(false) },
      items.length > 1 && { label: tr("Save all ({length})", { length: items.length }), icon: Images, run: () => void save(true) },
      it.kind === "image" && { label: tr("Copy photo"), icon: ImageIcon, run: () => copyImage(it.media) },
      "-",
      roomId && it.event_id && { label: tr("Forward"), icon: Forward, run: forward },
      onShow && { label: tr("Show in chat"), icon: MessageSquare, run: () => onShow(index) },
    ]);
  }
  /** The same menu from its button: under it (Enter on the button has no pointer position). */
  function menuFromButton(e: MouseEvent) {
    const r = (e.currentTarget as Element).getBoundingClientRect();
    openMenu({ clientX: r.left, clientY: r.bottom + 6, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() } as MouseEvent);
  }
  function forward() {
    const id = item.event_id;
    const from = roomId;
    if (!from || !id) return;
    // Closing takes the items away.
    onClose();
    contextMenu.forward(from, [id]);
  }

  // A long caption: two lines, the rest on demand (it would cover the picture).
  let wholeCaption = $state(false);
  let captionCut = $state(false);
  let caption = $state<HTMLElement>();
  $effect(() => {
    void [item?.caption, width];
    if (caption && !untrack(() => wholeCaption)) captionCut = caption.scrollHeight > caption.clientHeight + 1;
  });

  // Swipe: sideways to the previous/next photo, up or down to close.
  let width = $state(1);
  let dx = $state(0);
  let dy = $state(0);
  let dragging = $state(false);
  let drag: { id: number; x: number; y: number; t: number; axis: "x" | "y" | null } | null = null;
  /** A swipe ends with a click on the backdrop: don't let it close the viewer. */
  let swiped = false;

  function down(e: PointerEvent) {
    touched = e.pointerType === "touch";
    if ((e.pointerType === "mouse" && e.button !== 0) || onCaption(e)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (item && pointers.size === 2) {
      // Two fingers: pinch, never a swipe.
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom, midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, panX, panY };
      drag = null;
      dx = dy = 0;
      dragging = false;
      zooming = swiped = true;
      return;
    }
    if (zoom > 1) {
      // Zoomed: one finger (or the mouse) moves the photo around.
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, panX, panY };
      zooming = true;
      swiped = false;
      return;
    }
    // Leave the video's own controls (seek bar) alone.
    if (e.target instanceof HTMLVideoElement && e.clientY > e.target.getBoundingClientRect().bottom - 64) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null };
    swiped = false;
  }

  function move(e: PointerEvent) {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const next = Math.max(1, Math.min(MAX_ZOOM, pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.dist)));
      const at = fromCentre((a.x + b.x) / 2, (a.y + b.y) / 2);
      const from = fromCentre(pinch.midX, pinch.midY);
      const k = next / pinch.zoom;
      zoom = next;
      panX = at.x - (from.x - pinch.panX) * k;
      panY = at.y - (from.y - pinch.panY) * k;
      clampPan();
      return;
    }
    if (pan && e.pointerId === pan.id) {
      if (Math.hypot(e.clientX - pan.x, e.clientY - pan.y) > 6) swiped = true;
      panX = pan.panX + e.clientX - pan.x;
      panY = pan.panY + e.clientY - pan.y;
      clampPan();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const mx = e.clientX - drag.x;
    const my = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(mx, my) < 10) return;
      drag.axis = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      dragging = swiped = true;
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    }
    if (drag.axis === "x") {
      const pastEnd = (mx > 0 && index === 0) || (mx < 0 && index === items.length - 1);
      dx = pastEnd ? mx / 3 : mx;
    } else {
      dy = my;
    }
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pinch || pan) {
      if (pointers.size < 2) pinch = null;
      if (pan?.id === e.pointerId) pan = null;
      if (!pinch && !pan) {
        zooming = false;
        if (zoom < 1.05) resetZoom();
      }
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const { axis, t } = drag;
    drag = null;
    dragging = false;
    const flick = e.timeStamp - t < 250;
    if (axis === "x") {
      if ((dx < -width * 0.2 || (flick && dx < -30)) && index < items.length - 1) step(1);
      else if ((dx > width * 0.2 || (flick && dx > 30)) && index > 0) step(-1);
    } else if (axis === "y" && (Math.abs(dy) > 120 || (flick && Math.abs(dy) > 40))) {
      return onClose();
    }
    dx = 0;
    dy = 0;
  }

  function backdropClick() {
    if (swiped) swiped = false;
    // Everything hidden: a tap beside the picture brings it back rather than closing.
    else if (bare) showButtons();
    else onClose();
  }

  // Android back closes the viewer, wherever it was opened from (chat, shared media…).
  onMount(() => onBack(() => onClose()));
  // Phones stay upright except while a photo or video is open.
  onMount(() => {
    void viewerRotation(true);
    prefs.setDarkBars(true, "viewer");
    return () => {
      void viewerRotation(false);
      prefs.setDarkBars(false, "viewer");
    };
  });

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === " " && !(e.target as Element)?.closest?.("video, button")) {
        // Space plays and pauses, as in the player itself once it has the focus.
        const video = viewer?.querySelector<HTMLVideoElement>(".slide.current video");
        if (!video) return;
        e.preventDefault();
        if (video.paused) void video.play().catch(() => {});
        else video.pause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
</script>

{#snippet preview(it: Item)}
  <!-- The small version (already on screen in the chat); never for view once: a glimpse of it
       before it counts as opened. -->
  {#if !locked}
    <img class="preview" src={eventMediaUrl(it.media, true)} alt="" draggable="false" onerror={(e) => ((e.currentTarget as HTMLElement).style.visibility = "hidden")} />
  {/if}
{/snippet}

{#snippet notLoaded(it: Item, i: number)}
  {@render preview(it)}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="not-loaded" onclick={(e) => e.stopPropagation()}>
    <span>{it.kind === "video" ? tr("Couldn't load the video") : tr("Couldn't load the full photo")}</span>
    <button onclick={() => tryAgain(i)}>{tr("Try again")}</button>
  </div>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
  class="viewer"
  class:bare
  role="dialog"
  aria-modal="true"
  aria-label={item?.kind === "video" ? tr("Video") : tr("Photo")}
  tabindex="-1"
  use:focusTrap
  transition:fade={{ duration: calm(160) }}
  style:background-color="rgb(0 0 0 / {0.92 * Math.max(0.2, 1 - Math.abs(dy) / 400)})"
  bind:clientWidth={width}
  bind:clientHeight={height}
  bind:this={viewer}
  onclick={backdropClick}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
>
  <div class="stage" transition:scale={{ duration: calm(200), start: 0.92 }}>
    <div
      class="track"
      class:dragging
      style:transform="translate3d(calc({-index * 100}% + {dx}px), {dy}px, 0)"
    >
      {#each items as it, i (i)}
        <div class="slide" class:current={i === index}>
          {#if Math.abs(i - index) <= 1}
            {#if failed[i]}
              {@render notLoaded(it, i)}
            {:else if it.kind === "image"}
              {#if !ready[i]}
                {@render preview(it)}
                <span class="ring" aria-label={tr("Loading…")}></span>
              {/if}
              <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
              <img
                src={fullUrl(it.media, attempts[i])}
                alt={it.caption ?? ""}
                draggable="false"
                class:pending={!ready[i]}
                onload={() => ((ready[i] = true), shown(i))}
                onerror={() => fail(i)}
                class:zooming
                style:transform={i === index && zoom > 1 ? `translate(${panX}px, ${panY}px) scale(${zoom})` : undefined}
                onclick={photoTap}
                oncontextmenu={openMenu}
                ondblclick={toggleZoom}
              />
            {:else if i === index}
              <!-- Its own value: the list may be refreshed meanwhile, the video goes on. -->
              {@const src = fullUrl(it.media, attempts[i])}
              {#await playableUrl(src)}
                {@render preview(it)}
                <span class="ring" aria-label={tr("Loading…")}></span>
              {:then url}
                {#if !ready[i]}
                  {@render preview(it)}
                  <span class="ring" aria-label={tr("Loading…")}></span>
                {/if}
                <!-- No zoom on a double click: the browser's player goes full screen with it.
                     View once: no Download or picture-in-picture in the player's own menu. -->
                <!-- svelte-ignore a11y_media_has_caption -->
                <video
                  src={url}
                  controls
                  autoplay
                  controlslist={locked ? "nodownload noremoteplayback" : undefined}
                  disablepictureinpicture={locked}
                  class:pending={!ready[i]}
                  class:zooming
                  style:transform={zoom > 1 ? `translate(${panX}px, ${panY}px) scale(${zoom})` : undefined}
                  onloadedmetadata={(e) => videoReady(i, e.currentTarget)}
                  onloadeddata={() => shown(i)}
                  onplay={(e) => (playerTap(), claim(e.currentTarget))}
                  onpause={playerTap}
                  onseeking={playerTap}
                  onvolumechange={playerTap}
                  onplaying={() => shown(i)}
                  onerror={(e) => fail(i, e.currentTarget as HTMLVideoElement)}
                  onpointerdown={videoDown}
                  onpointerup={videoUp}
                  onclick={(e) => e.stopPropagation()}
                  oncontextmenu={openMenu}
                ></video>
              {:catch}
                {@render notLoaded(it, i)}
              {/await}
            {:else}
              <div class="video-placeholder"><Play size={40} fill="currentColor" /></div>
            {/if}
          {/if}
        </div>
      {/each}
    </div>
  </div>

  <div class="top">
    {#if items.length > 1 || item.timestamp}
      <span class="counter">
        {#if item.sender}<strong>{item.sender}</strong>{/if}
        <span>{[items.length > 1 && `${index + 1} / ${items.length}`, item.timestamp && stamp(item.timestamp)].filter(Boolean).join(" · ")}</span>
      </span>
    {/if}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="bar" onclick={(e) => e.stopPropagation()}>
      {#if !locked}
        {#if onShow}<button onclick={() => onShow(index)} aria-label={tr("Show in chat")} title={tr("Show in chat")}><MessageSquare size={20} /></button>{/if}
        <button class:wide={saving && saving.of > 1} onclick={() => save(false)} disabled={!!saving} aria-label={saving ? tr("Saving…") : tr("Save")} title={saving ? tr("Saving…") : tr("Save")}>
          {#if saving}<span class="spin"><LoaderCircle size={20} /></span>{#if saving.of > 1}{saving.done} / {saving.of}{/if}{:else}<Download size={20} />{/if}
        </button>
        {#if roomId && item.event_id}<button onclick={forward} aria-label={tr("Forward")} title={tr("Forward")}><Forward size={20} /></button>{/if}
        {#if items.length > 1 || item.kind === "image"}<button onclick={menuFromButton} aria-label={tr("More")} title={tr("More")}><Ellipsis size={20} /></button>{/if}
      {/if}
      <button onclick={onClose} aria-label={tr("Close")} title={tr("Close")}><X size={20} /></button>
    </div>
  </div>

  {#if items.length > 1}
    {#if index > 0}
      <button class="nav prev" onclick={(e) => (e.stopPropagation(), step(-1))} aria-label={tr("Previous")}><ChevronLeft size={28} /></button>
    {/if}
    {#if index < items.length - 1}
      <button class="nav next" onclick={(e) => (e.stopPropagation(), step(1))} aria-label={tr("Next")}><ChevronRight size={28} /></button>
    {/if}
  {/if}

  {#if item.caption}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="footer" onclick={(e) => e.stopPropagation()} class:video={item.kind === "video"} class:whole={wholeCaption}>
      <p class="caption" bind:this={caption}>{item.caption}</p>
      {#if captionCut}
        <button
          class="more"
          onclick={() => (wholeCaption = !wholeCaption)}
          aria-expanded={wholeCaption}
          aria-label={wholeCaption ? tr("Show less") : tr("Show the whole text")}
          title={wholeCaption ? tr("Show less") : tr("Show the whole text")}><ChevronUp size={20} /></button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .viewer {
    position: fixed;
    /* The whole screen: black under the phone's bars too (0 where there are none). */
    inset: calc(-1 * var(--edge-top)) calc(-1 * var(--edge-right)) calc(-1 * var(--edge-bottom)) calc(-1 * var(--edge-left));
    z-index: 60;
    overflow: hidden;
    touch-action: none;
    user-select: none;
  }
  .stage {
    position: absolute;
    inset: 0;
  }
  .top,
  .footer {
    transition:
      opacity 0.18s,
      visibility 0.18s;
  }
  .bare :is(.top, .footer) {
    visibility: hidden;
    opacity: 0;
  }
  .track {
    display: flex;
    height: 100%;
    transition: transform 0.28s var(--ease, ease-out);
    will-change: transform;
  }
  .track.dragging {
    transition: none;
  }
  .slide {
    flex: 0 0 100%;
    display: grid;
    /* A definite cell, so the image's max-height has something to measure: without it, a tall
       screenshot kept its full height and ran off the screen. */
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    min-width: 0;
    height: 100%;
    box-sizing: border-box;
    padding: calc(64px + var(--edge-top)) 4vw calc(72px + var(--edge-bottom));
  }
  /* A phone on its side: every pixel for the picture, the buttons float over it. */
  @media (max-height: 500px) {
    .slide {
      padding: var(--edge-top) var(--edge-right) var(--edge-bottom) var(--edge-left);
    }
  }
  img,
  video {
    transition: transform 0.2s var(--ease, ease-out);
    will-change: transform;
  }
  img.zooming,
  video.zooming {
    transition: none;
  }
  img,
  video {
    max-width: 100%;
    max-height: 100%;
    border-radius: 8px;
    object-fit: contain;
    -webkit-user-drag: none;
    -webkit-touch-callout: none;
  }
  .slide > :global(*) {
    grid-area: 1 / 1;
  }
  img.preview {
    width: 100%;
    height: 100%;
    filter: blur(6px);
    opacity: 0.85;
  }
  .pending {
    opacity: 0;
  }
  .ring {
    z-index: 1;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 4px solid rgb(255 255 255 / 0.25);
    border-top-color: #fff;
    animation: spin 0.8s linear infinite;
    filter: drop-shadow(0 1px 4px rgb(0 0 0 / 0.5));
    pointer-events: none;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .video-placeholder {
    display: grid;
    place-items: center;
    width: min(60vw, 320px);
    aspect-ratio: 16 / 9;
    border-radius: 8px;
    background: rgb(255 255 255 / 0.08);
    color: white;
  }
  .not-loaded {
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    max-width: 280px;
    padding: 16px 20px;
    border-radius: 18px;
    background: rgb(0 0 0 / 0.7);
    color: white;
    text-align: center;
  }
  .not-loaded button {
    min-height: 40px;
    padding: 8px 18px;
    border: none;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.18);
    color: white;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }
  /* Who and when on the left (shortened when there's no room), round buttons on the right. */
  .top {
    position: absolute;
    top: calc(12px + var(--edge-top));
    left: calc(12px + var(--edge-left));
    right: calc(12px + var(--edge-right) + var(--window-controls));
    z-index: 1;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    pointer-events: none;
  }
  .bar {
    flex: none;
    margin-left: auto;
    display: flex;
    gap: 6px;
    pointer-events: auto;
  }
  /* Dark frosted pills: readable over a bright or zoomed-in photo too. */
  .bar button,
  .nav,
  .counter {
    background: rgb(0 0 0 / 0.55);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1);
  }
  .bar button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 40px;
    height: 40px;
    padding: 0;
    border: none;
    border-radius: 999px;
    color: white;
    cursor: pointer;
  }
  .bar button.wide {
    padding: 0 12px;
    font-variant-numeric: tabular-nums;
  }
  .spin {
    display: grid;
    animation: spin 0.8s linear infinite;
  }
  .bar button:hover,
  .nav:hover {
    background: rgb(0 0 0 / 0.75);
  }
  .footer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 4px;
    padding: 12px 20px calc(12px + var(--edge-bottom));
    background: linear-gradient(transparent, rgb(0 0 0 / 0.6));
    pointer-events: none;
  }
  /* Two lines fit in the room the picture leaves at the bottom. */
  .caption {
    display: -webkit-box;
    overflow: hidden;
    max-width: 720px;
    margin: 0;
    color: rgb(255 255 255 / 0.95);
    line-height: 1.4;
    text-align: center;
    text-shadow: 0 1px 3px rgb(0 0 0 / 0.9);
    white-space: pre-line;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  .footer.whole {
    background: rgb(0 0 0 / 0.75);
  }
  .whole .caption {
    display: block;
    max-height: 45vh;
    overflow-y: auto;
    pointer-events: auto;
    touch-action: pan-y;
  }
  .more {
    display: grid;
    flex: none;
    width: 40px;
    height: 40px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: rgb(0 0 0 / 0.55);
    color: white;
    cursor: pointer;
    pointer-events: auto;
  }
  .whole .more :global(svg) {
    rotate: 180deg;
  }
  /* On its side the picture reaches the bottom: stay above the video's own controls. */
  @media (max-height: 500px) {
    .footer.video {
      bottom: 64px;
      background: none;
    }
    .footer.video.whole {
      background: rgb(0 0 0 / 0.75);
    }
  }
  .nav {
    position: absolute;
    top: 50%;
    z-index: 1;
    width: 48px;
    height: 48px;
    border: none;
    border-radius: 50%;
    color: white;
    display: grid;
    place-items: center;
    cursor: pointer;
    translate: 0 -50%;
  }
  /* Phones swipe instead. */
  @media (hover: none) {
    .nav {
      display: none;
    }
  }
  .prev {
    left: 16px;
  }
  .next {
    right: 16px;
  }
  .counter {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    min-height: 40px;
    padding: 4px 14px;
    border-radius: 20px;
    color: white;
    font-size: 0.85rem;
    line-height: 1.25;
    pointer-events: none;
  }
  .counter > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
