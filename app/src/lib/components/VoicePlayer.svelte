<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import { eventMediaUrl } from "$lib/media";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import Pause from "@lucide/svelte/icons/pause";
  import Play from "@lucide/svelte/icons/play";
  import RotateCw from "@lucide/svelte/icons/rotate-cw";
  import { playback, type Track } from "$lib/playback.svelte";
  import { onDestroy, untrack } from "svelte";

  // The controls of one sound; the sound itself plays in `playback`, which outlives the bubble.
  let {
    media,
    recording,
    durationMs,
    waveform,
    own,
    name = null,
    who = "",
    id = null,
    place = null,
  }: {
    /** The message, to come back to where it was left. */
    id?: string | null;
    media?: string;
    /** A recording not sent yet, instead of a message's `media`. */
    recording?: Blob;
    durationMs: number | null;
    waveform: number[];
    own: boolean;
    /** Shown above the player: an audio file's name (voice messages have none). */
    name?: string | null;
    /** Who's talking. */
    who?: string;
    /** The chat or thread it's in. */
    place?: string | null;
  } = $props();

  const BARS = 28;

  let wave = $state<HTMLDivElement>();
  const key = $derived(id ?? media ?? "");
  const track = $derived<Track>({ key, source: recording ?? eventMediaUrl(media!), durationMs, title: name ?? who, voice: !name, place });
  /** This is the sound in the player (playing or paused). */
  const active = $derived(playback.track?.key === key);
  const paused = $derived(!active || playback.paused);
  const busy = $derived(active && playback.busy);
  const failed = $derived(active && playback.failed);
  const speed = $derived(playback.speed(track));

  // Nothing is downloaded until the first tap, the same way on every system: a chat full of
  // voice messages used to fetch them all as soon as they were on screen.
  /** Chosen on the waveform before the first play (share of the length, 0–1). */
  let chosen = $state<number | null>(null);
  const total = $derived(active ? playback.total : (durationMs ?? 0) / 1000);
  const current = $derived(active ? playback.current : chosen !== null ? chosen * total : (playback.positions.get(key) ?? 0));
  const progress = $derived(active ? playback.progress : (chosen ?? (total ? Math.min(1, current / total) : 0)));

  let was = untrack(() => key);
  $effect(() => {
    if (key !== was) playback.renamed(was, key);
    was = key;
  });
  onDestroy(() => playback.left(was));

  /** The sender's waveform squeezed to BARS bars (0–1); a gentle placeholder if there's none. */
  const bars = $derived.by(() => {
    if (!waveform.length) return Array.from({ length: BARS }, (_, i) => 0.25 + 0.2 * Math.abs(Math.sin(i * 0.7)));
    const out = Array.from({ length: BARS }, (_, i) => {
      const from = Math.floor((i * waveform.length) / BARS);
      const to = Math.max(from + 1, Math.floor(((i + 1) * waveform.length) / BARS));
      const slice = waveform.slice(from, to);
      return slice.reduce((a, b) => a + b, 0) / slice.length;
    });
    const max = Math.max(...out, 1);
    return out.map((v) => Math.max(0.08, v / max));
  });

  function toggle(event: MouseEvent) {
    event.stopPropagation();
    const from = active ? null : chosen;
    chosen = null;
    playback.toggle(track, from);
  }

  function cycleSpeed(event: MouseEvent) {
    event.stopPropagation();
    playback.nextSpeed(track);
  }

  function seekAt(event: PointerEvent) {
    if (!wave) return;
    const rect = wave.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    if (active) playback.seek(ratio);
    else chosen = ratio;
  }

  // Tap or drag along the waveform to jump (before the first play too: it then starts there).
  // The message's swipe to reply, its time peek and its long-press menu stay out of it, but a
  // finger that moves up or down scrolls the chat (`touch-action: pan-y`): a touch only jumps
  // once it moves sideways, or lifts without having moved.
  let scrub: { x: number; y: number; seeking: boolean } | null = null;
  function scrubStart(event: PointerEvent) {
    event.stopPropagation();
    if (event.button > 0 || !event.isPrimary) return;
    scrub = { x: event.clientX, y: event.clientY, seeking: event.pointerType !== "touch" };
    wave?.setPointerCapture(event.pointerId);
    if (scrub.seeking) seekAt(event);
  }
  function scrubMove(event: PointerEvent) {
    event.stopPropagation();
    if (!scrub) return;
    const dx = Math.abs(event.clientX - scrub.x);
    if (dx > 6 && dx > Math.abs(event.clientY - scrub.y)) scrub.seeking = true;
    if (scrub.seeking) seekAt(event);
  }
  function scrubEnd(event: PointerEvent) {
    event.stopPropagation();
    if (scrub && !scrub.seeking && Math.hypot(event.clientX - scrub.x, event.clientY - scrub.y) < 10) seekAt(event);
    scrub = null;
  }
  /** The chat took the finger to scroll. */
  function scrubCancel(event: PointerEvent) {
    event.stopPropagation();
    scrub = null;
  }

  const clock = (s: number) => {
    const sec = Math.max(0, Math.round(s));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };
</script>

{#if name}<span class="name" title={name}>{name}</span>{/if}
<div class="voice" class:own>
  <button
    class="play"
    onclick={toggle}
    aria-label={failed ? tr("Couldn't load · Tap to retry") : busy ? tr("Loading…") : paused ? (name ? tr("Play") : tr("Play voice message")) : tr("Pause")}
    title={failed ? tr("Couldn't load · Tap to retry") : undefined}
  >
    {#if busy}<span class="spin"><LoaderCircle size={18} /></span>
    {:else if failed}<RotateCw size={16} />
    {:else if paused}<Play size={16} fill="currentColor" />
    {:else}<Pause size={16} fill="currentColor" />{/if}
  </button>
  {#if failed}
    <button class="failed" onclick={toggle}>{tr("Couldn't load · Tap to retry")}</button>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div
      class="wave"
      bind:this={wave}
      onpointerdown={scrubStart}
      onpointermove={scrubMove}
      onpointerup={scrubEnd}
      onpointercancel={scrubCancel}
      onclick={(e) => e.stopPropagation()}
      style:--progress={progress}
    >
      {#each bars as b, i (i)}
        <span class:done={i / BARS < progress} style:height="{Math.round(b * 100)}%"></span>
      {/each}
    </div>
    <span class="time">{clock(paused && current === 0 ? total : current)}</span>
    <button class="speed" onclick={cycleSpeed} aria-label={tr("Playback speed")} title={tr("Playback speed")}>{speed}×</button>
  {/if}
</div>

<style>
  .voice {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 240px;
    max-width: 100%;
    padding: 2px 0;
  }
  .name {
    display: block;
    max-width: 240px;
    margin-bottom: 2px;
    overflow: hidden;
    font-size: 0.8rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.9;
  }
  .spin {
    display: grid;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .play {
    display: grid;
    place-items: center;
    padding: 0;
    flex: none;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 50%;
    background: var(--accent);
    color: white;
    font-size: 0.85rem;
    cursor: pointer;
    transition: transform 0.15s var(--ease);
  }
  .own .play {
    background: rgb(255 255 255 / 0.95);
    color: var(--accent-a);
  }
  .play:active {
    transform: scale(0.9);
  }
  .wave {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px;
    height: 30px;
    overflow: hidden;
    cursor: pointer;
    touch-action: pan-y;
  }
  .wave span {
    flex: 1 1 0;
    min-width: 1px;
    max-width: 4px;
    border-radius: 2px;
    background: color-mix(in srgb, currentColor 35%, transparent);
    transition: background 0.1s linear;
  }
  .wave span.done {
    background: currentColor;
  }
  .time {
    flex: none;
    min-width: 2.2em;
    text-align: right;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    opacity: 0.85;
  }
  .failed {
    flex: 1;
    min-width: 0;
    padding: 6px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    font-size: 0.8rem;
    line-height: 1.25;
    text-align: left;
    cursor: pointer;
  }
  .speed {
    position: relative;
    flex: none;
    padding: 2px 7px;
    border: none;
    border-radius: 999px;
    background: color-mix(in srgb, currentColor 15%, transparent);
    color: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
  }
  /* A finger-sized target; on the left only up to the time beside it, never the waveform. */
  .speed::after {
    content: "";
    position: absolute;
    inset: -11px -8px -11px -8px;
  }
</style>
