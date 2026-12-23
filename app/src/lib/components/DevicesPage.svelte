<script lang="ts">
  import { peek, remember } from "$lib/cache";
  import { locale, tr, trc, trn } from "$lib/i18n/index.svelte";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import Laptop from "@lucide/svelte/icons/laptop";
  import Pencil from "@lucide/svelte/icons/pencil";
  import ShieldAlert from "@lucide/svelte/icons/shield-alert";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import { accountUrl, devices as loadDevices, openExternal, renameDevice, type DeviceInfo } from "$lib/backend";
  import { friendlyError } from "$lib/errors";
  import { onBack } from "$lib/back.svelte";
  import Smartphone from "@lucide/svelte/icons/smartphone";
  import Page from "./Page.svelte";

  /** Where we're signed in. Signing a session out happens on the account page (OAuth). */
  let { onClose }: { onClose: () => void } = $props();

  const known = peek<DeviceInfo[]>("devices");
  let list = $state<DeviceInfo[]>(known ?? []);
  let loaded = $state(!!known);
  let renaming = $state<{ id: string; name: string } | null>(null);
  let error = $state<string | null>(null);
  const editing = $derived(renaming !== null);
  $effect(() => {
    if (editing) return onBack(() => (renaming = null));
  });
  /** Known by the name apps give themselves ("AlwyChat on Android", "Element X iOS"). */
  const isPhone = (d: DeviceInfo) => /android|ios|iphone|ipad|phone/i.test(d.name ?? "");

  function load() {
    loadDevices()
      .then((d) => ((list = remember("devices", d)), (loaded = true)))
      .catch((e) => ((error = friendlyError(e)), (loaded = true)));
  }
  $effect(load);
  // Back from the browser: the list may have changed.
  $effect(() => {
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  });

  const seen = (d: DeviceInfo) => {
    if (d.is_current) return tr("This device");
    if (!d.last_seen_ts) return tr("Never seen");
    const days = Math.floor((Date.now() - d.last_seen_ts) / 86_400_000);
    const when = days < 1 ? tr("today") : days === 1 ? tr("yesterday") : days < 30 ? trn(days, "{n} day ago", "{n} days ago") : new Date(d.last_seen_ts).toLocaleDateString(locale);
    return tr("Active {when}{value}", { when: when, value: d.last_seen_ip ? ` · ${d.last_seen_ip}` : "" });
  };

  async function open(action: string) {
    error = null;
    try {
      await openExternal(await accountUrl(action));
    } catch (e) {
      error = friendlyError(e);
    }
  }

  async function saveName() {
    const r = renaming!;
    renaming = null;
    try {
      await renameDevice(r.id, r.name);
      load();
    } catch (e) {
      error = friendlyError(e);
    }
  }

  const unverified = $derived(list.filter((d) => d.verified === false && !d.is_current).length);
</script>

<Page title={tr("Devices")} {onClose}>
  {#if unverified}
    <p class="m-hint warn"><ShieldAlert size={14} /> {trn(unverified, "{n} device isn't confirmed. If you don't recognise it, sign it out.", "{n} devices aren't confirmed. If you don't recognise one, sign it out.")}</p>
  {/if}
  {#each list as d (d.device_id)}
    <div class="device">
      <div class="m-row">
        <span class="m-icon">{#if isPhone(d)}<Smartphone size={20} />{:else}<Laptop size={20} />{/if}</span>
        <span class="m-text">
          <strong>{d.name ?? tr("Unnamed device ({id})", { id: d.device_id })}</strong>
          <small title={d.device_id}>{seen(d)}</small>
          {#if d.verified === true}<small class="ok"><ShieldCheck size={14} /> {tr("Confirmed")}</small>
          {:else if d.verified === false}<small class="bad"><ShieldAlert size={14} /> {tr("Not confirmed")}</small>{/if}
        </span>
      </div>
      {#if renaming?.id === d.device_id}
        <form class="rename" onsubmit={(e) => (e.preventDefault(), saveName())}>
          <input class="m-input" bind:value={renaming.name} maxlength="60" aria-label={tr("Device name")} />
          <button class="m-btn">{tr("Save")}</button>
        </form>
      {:else}
        <div class="actions">
          <button onclick={() => (renaming = { id: d.device_id, name: d.name ?? "" })}><Pencil size={14} /> {tr("Rename")}</button>
          {#if !d.is_current}<button class="danger" title={tr("Opens your account page")} onclick={() => open(`sign_out:${d.device_id}`)}><ExternalLink size={14} /> {trc("device", "Sign out")}</button>{/if}
        </div>
      {/if}
    </div>
  {/each}
  {#if !loaded}<p class="m-hint">{tr("Loading…")}</p>{/if}
  <button class="m-row" onclick={() => open("devices")}>
    <span class="m-icon"><ExternalLink size={20} /></span>
    <span class="m-text"><strong>{tr("Manage on your account page")}</strong><small>{tr("Signing out another device opens your server's account page")}</small></span>
  </button>
  {#if error}<p class="m-error" role="alert">{error}</p>{/if}
</Page>

<style>
  .device {
    padding: 4px 0 8px;
    border-bottom: 1px solid var(--border);
  }
  .device small.ok {
    color: var(--ok);
  }
  .device small.bad {
    color: var(--warning);
  }
  small.ok,
  small.bad {
    display: flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
  }
  .device .m-row {
    cursor: default;
  }
  .warn {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--warning);
  }
  .actions {
    display: flex;
    gap: 8px;
    padding-left: 42px;
  }
  .actions button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 36px;
    padding: 5px 14px;
    border: none;
    border-radius: 999px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .actions .danger {
    color: var(--danger);
  }
  .rename {
    display: flex;
    gap: 8px;
    padding-left: 42px;
  }
</style>
