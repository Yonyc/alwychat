<script lang="ts">
  import { tr, trc } from "$lib/i18n/index.svelte";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import KeyRound from "@lucide/svelte/icons/key-round";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import {
    accountUrl,
    openExternal,
    securityStatus,
    type SecurityStatus,
  } from "$lib/backend";
  import { untrack } from "svelte";
  import { peek, remember } from "$lib/cache";
  import { friendlyError } from "$lib/errors";
  import { connection } from "$lib/stores/connection.svelte";
  import { encryption } from "$lib/stores/encryption.svelte";
  import Page from "./Page.svelte";

  /** Encryption: this device's verification, key backup, the recovery key. */
  let { onClose }: { onClose: () => void } = $props();

  let status = $state<SecurityStatus | null>(peek<SecurityStatus>("security") ?? null);
  let error = $state<string | null>(null);

  const load = () =>
    securityStatus()
      .then((s) => ((status = remember("security", s)), (error = null)))
      .catch((e) => (error = friendlyError(e)));
  // Read again when this device's state changes (unlocked, a key made) and when the connection is
  // back: without it, whether a recovery key exists can't be known.
  $effect(() => {
    void encryption.status;
    void connection.status;
    if (!encryption.recoveryOpen) void untrack(load);
  });

  async function resetIdentity() {
    try {
      await openExternal(await accountUrl("reset_identity"));
    } catch (e) {
      error = friendlyError(e);
    }
  }

  // Three answers, and "not known yet" is none of them: offering to set recovery up when a key
  // exists would replace it, and lose the older messages it opens.
  const recovery = $derived(status?.recovery ?? "unknown");
  const offline = $derived(connection.status === "offline" || connection.status === "error");
  const checking = $derived(offline ? tr("Can't check without a connection") : tr("Checking…"));
  const backup = $derived.by(() => {
    if (!status) return checking;
    if (status.backup === "enabled" || status.backup === "downloading") return trc("backup", "On");
    if (status.backup === "creating" || status.backup === "enabling" || status.backup === "resuming") return tr("Getting ready…");
    if (status.backup_on_server === null) return checking;
    return status.backup_on_server ? tr("Not on this device yet") : trc("backup", "Off");
  });
</script>

<Page title={tr("Security & recovery")} {onClose}>
  <h3 class="m-section">{tr("This device")}</h3>
  <div class="m-row still">
    <span class="m-icon" class:ok={status?.cross_signed}><ShieldCheck size={20} /></span>
    <span class="m-text">
      <strong>{!status ? tr("Checking…") : status.cross_signed ? tr("Confirmed") : tr("Not confirmed")}</strong>
      {#if status}
        <small>{status.cross_signed ? tr("Your other devices trust this one: it can read your encrypted messages.") : tr("Confirm it with another device or your recovery key to read your older messages.")}</small>
      {/if}
    </span>
  </div>
  {#if status && !status.cross_signed}
    <button class="m-btn wide" onclick={() => ((encryption.sheetOpen = true), onClose())}>{tr("Confirm this device")}</button>
  {/if}

  <h3 class="m-section">{tr("Key backup")}</h3>
  <div class="m-row still">
    <span class="m-icon"><KeyRound size={20} /></span>
    <span class="m-text">
      <strong>{backup}</strong>
      <small>{tr("When it's on, the keys to your messages are kept on the server, locked with your recovery key, so a new device can read old messages.")}</small>
    </span>
  </div>

  <h3 class="m-section">{tr("Recovery key")}</h3>
  {#if recovery === "unknown"}
    <p class="m-hint">{checking}</p>
  {:else if recovery === "incomplete"}
    <p class="m-hint">{tr("You have a recovery key, but this device hasn't used it yet, so some older messages may stay locked.")}</p>
    <button class="m-btn wide" class:plain={!status?.cross_signed} onclick={() => (encryption.enterKey(), onClose())}>{tr("Enter recovery key")}</button>
    <p class="m-hint">{tr("Lost it? Confirm this device with another one of yours first: a new key made now wouldn't open your older messages.")}</p>
  {:else}
    <p class="m-hint">
      {recovery === "enabled"
        ? tr("Your recovery key is set up. If you lost it, make a new one: the old one stops working.")
        : tr("You don't have a recovery key: if you lose your devices, you lose your encrypted messages.")}
    </p>
    {#if status?.cross_signed}
      <button class="m-btn wide" class:plain={recovery === "enabled"} onclick={() => (encryption.recoveryOpen = true)}>
        {recovery === "enabled" ? tr("Make a new recovery key") : tr("Create my recovery key")}
      </button>
    {:else}
      <p class="m-hint">{tr("Confirm this device first to make one.")}</p>
    {/if}
  {/if}

  <h3 class="m-section">{tr("Lost everything?")}</h3>
  <button class="m-row danger" onclick={resetIdentity}>
    <span class="m-icon"><ExternalLink size={20} /></span>
    <span class="m-text"><strong>{tr("Start fresh")}</strong><small>{tr("Last resort, on your account page: you lose access to your older encrypted messages, and confirm all your devices again.")}</small></span>
  </button>
  {#if error}<p class="m-error" role="alert">{error}</p>{/if}
</Page>

<style>
  .ok {
    color: var(--ok) !important;
  }
  .still {
    cursor: default;
  }
  .wide {
    width: 100%;
    margin-top: 6px;
  }
</style>
