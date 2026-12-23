<script lang="ts">
  import { tr } from "$lib/i18n/index.svelte";
  import { fade, fly, scale } from "svelte/transition";
  import {
    acceptVerification,
    beginIdentityReset,
    cancelIdentityReset,
    cancelVerification,
    finishIdentityReset,
    openExternal,
    confirmEmojis,
    confirmQrScanned,
    recover,
    startEmojiVerification,
    verifyThisDevice,
  } from "$lib/backend";
  import { encryption } from "$lib/stores/encryption.svelte";
  import { onBack } from "$lib/back.svelte";
  import { friendlyError, stoppedReason } from "$lib/errors";
  import { focusTrap } from "$lib/focusTrap";
  import { verificationEmojiName } from "$lib/verificationEmoji";
  import DevicesPage from "./DevicesPage.svelte";
  import X from "@lucide/svelte/icons/x";
  import QrScanner from "./QrScanner.svelte";
  import Smartphone from "@lucide/svelte/icons/smartphone";
  import KeyRound from "@lucide/svelte/icons/key-round";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import Camera from "@lucide/svelte/icons/camera";

  let scanning = $state(false);

  type Mode = "choose" | "key" | "fresh" | "approve" | "stranger" | "devices";

  let mode = $state<Mode>(encryption.sheetOnKey ? "key" : "choose");
  encryption.sheetOnKey = false;
  let key = $state("");
  let busy = $state(false);
  let error = $state<string | null>(null);

  const v = $derived(encryption.verification);
  const status = $derived(encryption.status);
  const withDevice = $derived(!!status?.can_verify_with_device);
  /** A verification is on screen (anything but a finished/idle one). */
  const verifying = $derived(!!v && v.state !== "cancelled" && v.state !== "done");

  async function run(action: () => Promise<void>) {
    busy = true;
    error = null;
    try {
      await action();
    } catch (e) {
      error = friendlyError(e);
    } finally {
      busy = false;
    }
  }

  async function submitKey(event: SubmitEvent) {
    event.preventDefault();
    const typed = key.replace(/\s+/g, "");
    await run(async () => {
      await recover(key);
      key = "";
      mode = "choose";
    });
    // A hint only: a passphrase (other apps have those) can be any length.
    if (error === friendlyError("secret storage key") && /^E[st]/i.test(typed) && typed.length < 48) {
      error += ` ${tr("It looks incomplete: a recovery key is 12 groups of 4 characters.")}`;
    }
  }

  /** "Start fresh": the server's approval page, once asked for. */
  let approvalUrl = $state<string | null>(null);
  let waiting = $state(false);

  async function startFresh() {
    await run(async () => {
      approvalUrl = await beginIdentityReset();
      if (approvalUrl) mode = "approve";
      // No approval needed: already done.
      else finished();
    });
  }
  /** Opened from the click itself (browsers block pages opened later), then waits for the
   * approval (the SDK gives up after 2 minutes: the button then tries again). */
  async function approve() {
    if (!approvalUrl) return;
    openExternal(approvalUrl);
    waiting = true;
    await run(finishIdentityReset);
    waiting = false;
    if (!error) finished();
  }

  /** Started fresh: nothing left to say here (the recovery key screen comes next, and "older
   * messages will unlock" would be wrong). */
  function finished() {
    mode = "choose";
    close();
  }

  // The other device never answers: say what to do about it.
  let slow = $state(false);
  const asking = $derived(v?.state === "requested");
  $effect(() => {
    if (!asking) return;
    const timer = setTimeout(() => (slow = true), 20_000);
    return () => {
      clearTimeout(timer);
      slow = false;
    };
  });
  /** Then its "cancelled" is no news. */
  let stoppedByUs = $state(false);
  /** Give up on the other device; back to the choice, or straight to the key. */
  function insteadOfDevice() {
    stoppedByUs = true;
    cancelVerification().catch(() => {});
    encryption.verification = null;
    mode = status?.recovery === "disabled" ? "choose" : "key";
  }

  /** "It's not me": refuse, then point at the devices list. */
  function refuse() {
    if (!encryption.helping) return close();
    cancelVerification().catch(() => {});
    encryption.verification = null;
    mode = "stranger";
  }

  // Back gesture and Escape: one step back, else like the ✕.
  $effect(() =>
    onBack(() => {
      if (!verifying && (mode === "key" || mode === "fresh") && !busy) {
        mode = "choose";
        error = null;
      } else close();
    }),
  );
  /** A tap beside the sheet closes it, except in the middle of something: it would stop the
   * verification on both devices. */
  function outside() {
    if ((verifying && !asking) || mode === "approve" || busy) return;
    close();
  }

  function close() {
    if (verifying) cancelVerification().catch(() => {});
    if (mode === "approve") cancelIdentityReset().catch(() => {});
    approvalUrl = null;
    waiting = false;
    encryption.sheetOpen = false;
    encryption.verification = null;
    mode = "choose";
    error = null;
  }
</script>

{#if mode === "devices"}
  <DevicesPage onClose={close} />
{:else}
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" transition:fade={{ duration: 150 }} onclick={outside}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="unlock-title" use:focusTrap transition:fly={{ y: 24, duration: 220 }}>
  <button class="close" onclick={close} aria-label={tr("Close")} title={tr("Close")}><X size={20} /></button>

  {#if mode === "stranger"}
    <h2 id="unlock-title">{tr("Refused")}</h2>
    <p>{tr("Someone else may have your password. Look at the devices signed in to your account, and sign out the one you don't know.")}</p>
    <div class="buttons">
      <button class="secondary" onclick={close}>{tr("Close")}</button>
      <button class="primary" onclick={() => (mode = "devices")}>{tr("See my devices")}</button>
    </div>
  {:else if v?.state === "incoming" && encryption.helping}
    <!-- We'd be letting the other device in: whoever holds it reads everything. -->
    <h2 id="unlock-title">{tr("Is this you signing in?")}</h2>
    <p>{tr("{device} wants to read your encrypted messages. Accept only if you're signing in on it right now.", { device: v.from })}</p>
    <div class="buttons">
      <button class="secondary" disabled={busy} onclick={refuse}>{tr("It's not me")}</button>
      <button class="primary" disabled={busy} onclick={() => run(acceptVerification)}>{tr("It's me")}</button>
    </div>
  {:else if v?.state === "incoming"}
    <h2 id="unlock-title">{tr("Confirm this device?")}</h2>
    <p>{tr("{device} wants to confirm this device.", { device: v.from })}</p>
    <div class="buttons">
      <button class="secondary" onclick={close}>{tr("Decline")}</button>
      <button class="primary" disabled={busy} onclick={() => run(acceptVerification)}>{tr("Accept")}</button>
    </div>
  {:else if v?.state === "requested"}
    <h2 id="unlock-title">{tr("Check your other device")}</h2>
    <p>{tr("Open AlwyChat (or Element) on a device where you're already signed in, and accept the request there.")}</p>
    <div class="spinner"></div>
    {#if slow}<p class="advice">{tr("Nothing on the other device? Open AlwyChat there and keep it on screen, or go back and ask again.")}</p>{/if}
    <div class="buttons">
      <button class="secondary" onclick={insteadOfDevice}>{status?.recovery === "disabled" ? tr("Back") : tr("Use my recovery key instead")}</button>
    </div>
  {:else if v?.state === "ready"}
    <h2 id="unlock-title">{tr("Getting the emoji ready…")}</h2>
    <div class="spinner"></div>
  {:else if v?.state === "choose"}
    <h2 id="unlock-title">{tr("Confirm with a QR code")}</h2>
    {#if v.qr}
      <p>{tr("Scan this code with your other device. In Element, it's called “Scan with this device”.")}</p>
      <!-- Our own core's SVG: only the code's squares. -->
      <div class="qr">{@html v.qr}</div>
    {/if}
    {#if v.can_scan}
      <button class="option wide" disabled={busy} onclick={() => (scanning = true)}>
        <span class="icon"><Camera size={20} /></span>
        <span><strong>{tr("Scan the other device's code")}</strong><small>{tr("If it shows a QR code")}</small></span>
      </button>
    {/if}
    <div class="buttons">
      <button class="secondary" disabled={busy} onclick={() => run(startEmojiVerification)}>{tr("Compare emoji instead")}</button>
    </div>
  {:else if v?.state === "qr_scanned"}
    <h2 id="unlock-title">{tr("Your other device scanned the code")}</h2>
    <p>{tr("Does it say the verification worked?")}</p>
    <div class="buttons">
      <button class="secondary" disabled={busy} onclick={() => run(() => confirmQrScanned(false))}>{tr("No")}</button>
      <button class="primary" disabled={busy} onclick={() => run(() => confirmQrScanned(true))}>{tr("Yes")}</button>
    </div>
  {:else if v?.state === "emojis"}
    <h2 id="unlock-title">{tr("Do these emoji match?")}</h2>
    <p>{tr("Compare them with the ones shown on your other device, in the same order.")}</p>
    {#if encryption.helping}<p>{tr("Not signing in on another device right now? Then choose “They don't match”.")}</p>{/if}
    <div class="emojis">
      {#each v.emojis as e, i (i)}
        <div class="emoji" in:scale={{ delay: i * 50, duration: 200, start: 0.5 }}>
          <span>{e.symbol}</span>
          <small>{verificationEmojiName(e.description)}</small>
        </div>
      {/each}
    </div>
    <div class="buttons">
      <button class="secondary" disabled={busy} onclick={() => run(() => confirmEmojis(false))}>{tr("They don't match")}</button>
      <button class="primary" disabled={busy} onclick={() => run(() => confirmEmojis(true))}>{tr("They match")}</button>
    </div>
  {:else if v?.state === "confirmed"}
    <h2 id="unlock-title">{tr("Waiting for your other device…")}</h2>
    <div class="spinner"></div>
  {:else if v?.state === "cancelled" && !encryption.locked}
    <!-- Before "all set": on an already verified device, a stopped verification fell through to
         it and looked like success. -->
    <h2 id="unlock-title">{tr("Not confirmed")}</h2>
    <p>{stoppedReason(v.reason)}</p>
    <div class="buttons">
      <button class="primary" onclick={close}>{tr("Close")}</button>
    </div>
  {:else if v?.state === "done" && encryption.helping}
    <h2 id="unlock-title">{tr("Confirmed ✨")}</h2>
    <p>{tr("Your other device is confirmed: it can now read your encrypted messages.")}</p>
    <div class="buttons">
      <button class="primary" onclick={close}>{tr("Done")}</button>
    </div>
  {:else if v?.state === "done" || (status && !encryption.locked && !encryption.backupMissing)}
    <h2 id="unlock-title">{tr("You're all set ✨")}</h2>
    <p>{tr("This device is confirmed. Older messages will unlock as their keys arrive.")}</p>
    <div class="buttons">
      <button class="primary" onclick={close}>{tr("Done")}</button>
    </div>
  {:else if mode === "fresh"}
    <h2 id="unlock-title">{tr("Start fresh on this device?")}</h2>
    <p>{tr("This device gets new encryption keys and is trusted right away. Encrypted messages from before stay locked here, and your other devices will need to be confirmed again.")}</p>
    <div class="buttons">
      <button class="secondary" disabled={busy} onclick={() => (mode = "choose")}>{tr("Back")}</button>
      <button class="primary" disabled={busy} onclick={startFresh}>{busy ? tr("Preparing…") : tr("Start fresh")}</button>
    </div>
  {:else if mode === "approve"}
    <h2 id="unlock-title">{tr("Approve on your account page")}</h2>
    <p>{tr("For your safety, your server asks you to confirm this. Open the page, approve, then come back here.")}</p>
    {#if waiting}<div class="spinner"></div>{/if}
    <div class="buttons">
      <button class="primary" disabled={waiting} onclick={approve}>{waiting ? tr("Waiting for approval…") : tr("Open account page")}</button>
    </div>
  {:else if mode === "key"}
    <h2 id="unlock-title">{tr("Enter your recovery key")}</h2>
    <p>{tr("The key you saved when you created your account or set up recovery. A recovery passphrase works too.")}</p>
    <form onsubmit={submitKey}>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea
        bind:value={key}
        rows="2"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        placeholder="EsT1 aBcD …"
        autofocus
        aria-label={tr("Recovery key")}
      ></textarea>
      <div class="buttons">
        <button type="button" class="secondary" onclick={() => ((mode = "choose"), (error = null))}>{tr("Back")}</button>
        <button class="primary" disabled={busy || !key.trim()}>{busy ? tr("Unlocking…") : tr("Unlock")}</button>
      </div>
    </form>
  {:else}
    <h2 id="unlock-title">{status?.recovery === "disabled" ? tr("Confirm this device") : tr("Unlock your messages")}</h2>
    {#if v?.state === "cancelled" && !stoppedByUs}
      <p class="error">{tr("Stopped: {reason}", { reason: stoppedReason(v.reason) })}</p>
    {/if}
    {#if status?.recovery === "disabled"}
      <p>{withDevice
          ? tr("Your account has no recovery key, so confirm this device from one where you're already signed in, or start fresh here.")
          : tr("Your account has no recovery key, and no other device of yours can confirm this one: start fresh here.")}</p>
    {:else}
      <p>{withDevice
          ? tr("This device can't read older encrypted messages yet. Choose how to unlock it:")
          : tr("This device can't read older encrypted messages yet. Your recovery key unlocks them.")}</p>
    {/if}
    <!-- What can't work goes last, and says why. -->
    <div class="options" class:reverse={!withDevice}>
      <button class="option" disabled={busy || !withDevice} onclick={() => ((stoppedByUs = false), run(verifyThisDevice))}>
        <span class="icon"><Smartphone size={20} /></span>
        <span><strong>{tr("Use another device")}</strong><small>{withDevice ? tr("Compare emoji or scan a QR code") : tr("No other device of yours can confirm this one")}</small></span>
      </button>
      {#if status?.recovery !== "disabled"}
        <button class="option" disabled={busy} onclick={() => ((mode = "key"), (error = null))}>
          <span class="icon"><KeyRound size={20} /></span>
          <span><strong>{tr("Enter recovery key")}</strong><small>{tr("The key you saved when setting up recovery")}</small></span>
        </button>
      {:else}
        <!-- No recovery key exists on this account: nothing to type, but a way out when no
             other device is at hand. -->
        <button class="option" disabled={busy} onclick={() => ((mode = "fresh"), (error = null))}>
          <span class="icon"><Sparkles size={20} /></span>
          <span><strong>{tr("Start fresh here")}</strong><small>{tr("No other device? Use this one from now on")}</small></span>
        </button>
      {/if}
    </div>
  {/if}

  {#if error}<p class="error" role="alert">{error}</p>{/if}
</div>
{#if scanning && v?.state === "choose"}
  <QrScanner onDone={() => (scanning = false)} onClose={() => (scanning = false)} />
{/if}
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    background: rgb(0 0 0 / 0.55);
  }
  .sheet {
    position: fixed;
    left: 50%;
    top: 50%;
    z-index: 51;
    width: min(440px, calc(100vw - 32px));
    padding: 24px;
    border: 1px solid var(--border);
    border-radius: 22px;
    background: var(--surface);
    box-shadow: 0 24px 64px rgb(0 0 0 / 0.5);
    translate: -50% -50%;
    max-height: calc(100% - 24px);
    overflow-y: auto;
  }
  h2 {
    margin: 0 36px 8px 0;
    font-size: 1.3rem;
  }
  p {
    margin: 0 0 16px;
    color: var(--muted);
    line-height: 1.4;
  }
  .close {
    position: absolute;
    top: 10px;
    right: 10px;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .options.reverse {
    flex-direction: column-reverse;
  }
  .advice {
    margin: 12px 0 0;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-2);
    text-align: left;
    cursor: pointer;
    transition: background 0.15s var(--ease);
  }
  .option:hover:not(:disabled) {
    background: var(--surface-hover);
  }
  .option:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .option span:last-child {
    display: flex;
    flex-direction: column;
  }
  .option small {
    color: var(--muted);
  }
  .icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent-a) 20%, transparent);
    color: var(--accent-a);
  }
  .option.wide {
    width: 100%;
    margin-top: 4px;
  }
  .qr {
    width: min(240px, 70vw);
    margin: 0 auto 16px;
    padding: 0;
    border-radius: 12px;
    overflow: hidden;
    background: #fff;
  }
  .qr :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  textarea {
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-2);
    color: inherit;
    font: 0.95rem ui-monospace, monospace;
    resize: none;
    outline: none;
  }
  textarea:focus {
    border-color: var(--accent-a);
  }
  .emojis {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px 6px;
    margin-bottom: 20px;
  }
  .emoji {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .emoji span {
    font-size: 2.2rem;
  }
  .emoji small {
    font-size: 0.75rem;
    color: var(--muted);
    text-align: center;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }
  .buttons button {
    padding: 10px 18px;
    border: none;
    border-radius: 999px;
    cursor: pointer;
    transition: transform 0.12s var(--ease), opacity 0.12s var(--ease);
  }
  .buttons button:active {
    transform: scale(0.96);
  }
  .buttons button:disabled {
    opacity: 0.5;
  }
  .primary {
    background: var(--accent);
    color: white;
  }
  .secondary {
    background: var(--surface-2);
  }
  .spinner {
    width: 32px;
    height: 32px;
    margin: 8px auto 4px;
    border-radius: 50%;
    border: 3px solid var(--border);
    border-top-color: var(--accent-b);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .error {
    margin: 12px 0 0;
    color: var(--danger);
  }
</style>
