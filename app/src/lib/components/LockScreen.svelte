<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import { isAndroid, leaveApp, unlockApp, unlockBiometric } from "$lib/backend";
  import { onBack } from "$lib/back.svelte";
  import { friendlyError } from "$lib/errors";
  import { focusTrap } from "$lib/focusTrap";
  import { takeKeys } from "$lib/keyGuard";
  import { signOutWarning } from "$lib/signOut";
  import { appLock } from "$lib/stores/applock.svelte";
  import { prefs } from "$lib/stores/prefs.svelte";
  import Mic from "@lucide/svelte/icons/mic";
  import MicOff from "@lucide/svelte/icons/mic-off";
  import PhoneOff from "@lucide/svelte/icons/phone-off";
  import Video from "@lucide/svelte/icons/video";
  import PinPad from "./PinPad.svelte";

  /** Covers everything until the PIN (or fingerprint / face) is given. */
  const biometry = $derived(prefs.settings?.app_lock_biometric !== false ? appLock.state.biometry : null);
  let node = $state<HTMLElement>();
  let pad = $state<ReturnType<typeof PinPad>>();
  /** "Forgot your PIN?": the only way in is to sign out, which takes the PIN away. */
  let forgot = $state(false);
  let leaving = $state(false);
  let error = $state<string | null>(null);

  // A call goes on (or was answered from here) while the app is locked: its sound does, so
  // it must be possible to hang up. Loaded apart: the sign-in screen doesn't need the calls.
  let calls = $state<typeof import("$lib/stores/call.svelte") | null>(null);
  const call = $derived(calls?.call.active ? calls.call : null);

  async function biometric() {
    if (await unlockBiometric().catch(() => false)) appLock.unlock();
  }

  async function submit(pin: string) {
    const r = await unlockApp(pin);
    if (r.result === "ok") {
      appLock.unlock();
      return null;
    }
    if (r.result === "wait") return { wait: r.seconds };
    return tr("Wrong PIN");
  }

  async function signOut() {
    if (leaving) return;
    leaving = true;
    error = null;
    try {
      await appLock.signOut?.();
    } catch (e) {
      error = friendlyError(e);
    } finally {
      leaving = false;
    }
  }

  // Every key stays here: nothing reaches the chat behind.
  $effect(() =>
    takeKeys(
      () => node,
      (e) => {
        if (!forgot) pad?.onKeydown(e);
        else if (e.key === "Escape" && !leaving) forgot = false;
      },
    ),
  );
  // Android's back gesture: like any other app, away from it (not closing pages behind).
  $effect(() =>
    onBack(() => {
      if (forgot) forgot = false;
      else if (isAndroid) leaveApp().catch(() => {});
    }),
  );

  onMount(() => {
    if (biometry) void biometric();
    void import("$lib/stores/call.svelte").then((m) => (calls = m));
  });
</script>

<div class="lock" bind:this={node} use:focusTrap role="dialog" aria-modal="true" aria-label={tr("AlwyChat is locked")} out:fade={{ duration: 160 }}>
  {#if forgot}
    <div class="forgot">
      <h2>{tr("Forgot your PIN?")}</h2>
      <p>{tr("Nobody can look it up. The way out is to sign out of AlwyChat on this device and sign in again: that removes the PIN.")}</p>
      <p>{signOutWarning().text}</p>
      {#if error}<p class="m-error">{error}</p>{/if}
      <button class="m-btn danger" disabled={leaving} onclick={signOut}>{leaving ? tr("Signing out…") : tr("Sign out")}</button>
      <button class="m-btn plain" disabled={leaving} onclick={() => (forgot = false)}>{tr("Back")}</button>
    </div>
  {:else}
    <div class="box">
      <PinPad bind:this={pad} title={tr("AlwyChat is locked")} hint={tr("Enter your PIN")} {biometry} onBiometric={biometric} onSubmit={submit} />
      <button class="link" onclick={() => (forgot = true)}>{tr("Forgot your PIN?")}</button>
    </div>
  {/if}
  {#if call}
    <div class="call">
      <span class="text">
        <strong>{call.roomName}</strong>
        <small>{call.duration ? tr("In a call · {time}", { time: call.duration }) : tr("Connecting…")}</small>
        {#if call.camOn}<small class="filming">{tr("Your camera is on")}</small>{/if}
      </span>
      <!-- Only off from here: turning it on needs the call screen, where we see ourselves. -->
      {#if call.camOn}
        <button class="camera" onclick={() => call.toggleCamera()} aria-label={tr("Turn camera off")} title={tr("Turn camera off")}><Video size={20} /></button>
      {/if}
      {#if call.prefs.pushToTalk}
        <button
          class="talk"
          onpointerdown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), call.talk(true))}
          onpointerup={() => call.talk(false)}
          onpointercancel={() => call.talk(false)}
          oncontextmenu={(e) => e.preventDefault()}
          aria-label={tr("Hold to talk")}
          title={tr("Hold to talk")}
        >
          {#if call.talking}<Mic size={20} />{:else}<MicOff size={20} />{/if}
        </button>
      {:else}
        <button onclick={() => call.toggleMic()} aria-label={call.micOn ? tr("Mute") : tr("Unmute")} title={call.micOn ? tr("Mute") : tr("Unmute")}>
          {#if call.micOn}<Mic size={20} />{:else}<MicOff size={20} />{/if}
        </button>
      {/if}
      <button class="end" onclick={() => call.leave()} aria-label={tr("Hang up")} title={tr("Hang up")}><PhoneOff size={20} /></button>
    </div>
  {/if}
</div>

<style>
  .lock {
    position: fixed;
    /* Under the phone's bars too: nothing of the app shows around the edges. */
    inset: calc(-1 * var(--edge-top, 0px)) calc(-1 * var(--edge-right, 0px)) calc(-1 * var(--edge-bottom, 0px)) calc(-1 * var(--edge-left, 0px));
    z-index: 1000;
    display: grid;
    place-items: safe center;
    overflow-y: auto;
    padding: calc(var(--safe-top) + var(--edge-top, 0px) + 12px) 0 calc(var(--safe-bottom) + var(--edge-bottom, 0px) + 12px);
    background: var(--bg);
  }
  .box,
  .forgot {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
  }
  .link {
    min-height: 40px;
    padding: 6px 12px;
    border: none;
    background: none;
    color: var(--muted);
    font: inherit;
    font-size: 0.9rem;
    text-decoration: underline;
    cursor: pointer;
  }
  .forgot {
    align-items: stretch;
    width: min(380px, calc(100vw - 40px));
    text-align: center;
  }
  .forgot h2 {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 600;
  }
  .forgot p {
    margin: 0;
    color: var(--muted);
    line-height: 1.45;
  }
  .call {
    position: fixed;
    top: calc(var(--safe-top) + var(--edge-top, 0px) + 10px);
    left: 50%;
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(380px, calc(100vw - 20px));
    padding: 8px 8px 8px 18px;
    border-radius: 999px;
    background: var(--surface-2);
    transform: translateX(-50%);
  }
  .call .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .call strong {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .call small {
    color: var(--muted);
  }
  .call button {
    display: grid;
    flex: none;
    place-items: center;
    width: 42px;
    height: 42px;
    border: none;
    border-radius: 50%;
    background: var(--surface-hover);
    color: var(--text);
    cursor: pointer;
  }
  .call .filming {
    color: var(--danger);
  }
  .call .camera {
    background: #31d158;
    color: white;
  }
  .call .talk {
    touch-action: none;
  }
  .call .end {
    background: var(--danger);
    color: white;
  }
</style>
