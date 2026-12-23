<script lang="ts">
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { friendlyError } from "$lib/errors";
  import Delete from "@lucide/svelte/icons/delete";
  import Fingerprint from "@lucide/svelte/icons/fingerprint";
  import ScanFace from "@lucide/svelte/icons/scan-face";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";

  /**
   * A PIN keypad (also typed on a keyboard). `onSubmit` returns an error to show, null when
   * accepted, or `{ wait }` = no PIN is taken for that many seconds; the dots clear either way.
   */
  type Answer = string | null | { wait: number };
  let {
    title,
    hint = null,
    biometry = null,
    onBiometric,
    onSubmit,
  }: {
    title: string;
    hint?: string | null;
    /** Shows the fingerprint / face key. */
    biometry?: "fingerprint" | "face" | null;
    onBiometric?: () => void;
    onSubmit: (pin: string) => Promise<Answer> | Answer;
  } = $props();

  let pad = $state<HTMLElement>();
  const MAX = 12;
  let pin = $state("");
  let error = $state<string | null>(null);
  let busy = $state(false);
  let shake = $state(false);

  const useBiometry = $derived(biometry === "face" ? tr("Use your face") : tr("Use your fingerprint"));
  /** Too many wrong PINs: when the next one is taken, and what's left of it. */
  let waitUntil = $state(0);
  let left = $state(0);
  $effect(() => {
    if (!waitUntil) return;
    const count = () => {
      left = Math.max(0, Math.ceil((waitUntil - Date.now()) / 1000));
      if (!left) waitUntil = 0;
    };
    count();
    const timer = setInterval(count, 500);
    return () => clearInterval(timer);
  });
  const waiting = $derived(waitUntil > 0);
  const wait = $derived(left < 90 ? tr("{n} s", { n: left }) : tr("{n} min", { n: Math.ceil(left / 60) }));

  function press(digit: string) {
    if (busy || waiting || pin.length >= MAX) return;
    error = null;
    pin += digit;
  }

  async function submit() {
    if (busy || waiting || pin.length < 4) return;
    busy = true;
    const tried = pin;
    pin = "";
    try {
      const answer = await onSubmit(tried);
      if (answer && typeof answer === "object") {
        left = answer.wait;
        waitUntil = Date.now() + answer.wait * 1000;
      } else error = answer;
    } catch (e) {
      error = friendlyError(e);
    } finally {
      busy = false;
    }
    if (error || waiting) {
      shake = true;
      setTimeout(() => (shake = false), 400);
      navigator.vibrate?.(60);
    }
  }

  /** A key press (the lock screen, which takes every key itself, passes them on). */
  export function onKeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
    // Enter or Space on another button on the screen presses that one.
    const button = (e.target as Element | null)?.closest?.("button");
    if (button && !pad?.contains(button)) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === "Backspace") pin = pin.slice(0, -1);
    else if (e.key === "Enter") void submit();
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="pad" bind:this={pad}>
  <h2>{title}</h2>
  <p class="hint" class:error={!!error || waiting} role="status">
    {waiting ? tr("Too many tries. Try again in {time}.", { time: wait }) : (error ?? hint ?? "\u00a0")}
  </p>
  <div class="dots" class:shake aria-label={trn(pin.length, "{n} digit entered", "{n} digits entered")}>
    {#each Array(Math.max(4, pin.length)) as _, i (i)}
      <span class:on={i < pin.length}></span>
    {/each}
  </div>
  <div class="keys">
    {#each ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as d (d)}
      <button onclick={() => press(d)} disabled={waiting}>{d}</button>
    {/each}
    {#if biometry && onBiometric}
      <button class="icon" onclick={onBiometric} aria-label={useBiometry} title={useBiometry}>
        {#if biometry === "face"}<ScanFace size={26} />{:else}<Fingerprint size={26} />{/if}
      </button>
    {:else}
      <button class="icon" onclick={() => (pin = pin.slice(0, -1))} aria-label={tr("Delete")} disabled={!pin}><Delete size={24} /></button>
    {/if}
    <button onclick={() => press("0")} disabled={waiting}>0</button>
    {#if pin.length >= 4}
      <button class="icon go" onclick={submit} aria-label={tr("OK")} disabled={busy}><ArrowRight size={24} /></button>
    {:else if biometry && onBiometric}
      <button class="icon" onclick={() => (pin = pin.slice(0, -1))} aria-label={tr("Delete")} disabled={!pin}><Delete size={24} /></button>
    {:else}
      <span></span>
    {/if}
  </div>
</div>

<style>
  .pad {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    width: min(320px, 90vw);
  }
  h2 {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 600;
  }
  .hint {
    margin: 0;
    min-height: 1.3em;
    color: var(--muted);
    font-size: 0.9rem;
    text-align: center;
  }
  .hint.error {
    color: var(--danger);
  }
  .dots {
    display: flex;
    gap: 14px;
    margin: 6px 0 18px;
  }
  .dots span {
    width: 14px;
    height: 14px;
    border: 2px solid var(--muted);
    border-radius: 50%;
    transition: background 0.12s var(--ease), border-color 0.12s var(--ease);
  }
  .dots span.on {
    border-color: transparent;
    background: var(--accent);
  }
  .shake {
    animation: shake 0.35s;
  }
  @keyframes shake {
    20%,
    60% {
      transform: translateX(-8px);
    }
    40%,
    80% {
      transform: translateX(8px);
    }
  }
  .keys {
    display: grid;
    grid-template-columns: repeat(3, 72px);
    gap: 16px 28px;
  }
  .keys button,
  .keys span {
    width: 72px;
    height: 72px;
  }
  .keys button {
    display: grid;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: var(--surface);
    color: inherit;
    font-size: 1.6rem;
    cursor: pointer;
    transition: transform 0.1s var(--ease), background 0.15s var(--ease);
  }
  .keys button:active {
    transform: scale(0.92);
    background: var(--surface-2);
  }
  .keys button.icon {
    background: none;
  }
  .keys button.go {
    background: var(--accent);
    color: white;
  }
  .keys button:disabled {
    opacity: 0.35;
  }
  /* A low window (or a phone on its side): everything still fits. */
  @media (max-height: 600px) {
    .pad {
      gap: 8px;
    }
    .dots {
      margin: 2px 0 8px;
    }
    .keys {
      grid-template-columns: repeat(3, 52px);
      gap: 8px 24px;
    }
    .keys button,
    .keys span {
      width: 52px;
      height: 52px;
      font-size: 1.3rem;
    }
  }
</style>
