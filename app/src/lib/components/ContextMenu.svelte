<script lang="ts">
  // Draws the app's right-click menu (stores/menu.svelte.ts), kept inside the window.
  import { bodySize } from "$lib/layout";
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { forwardMessages, type RoomSummary } from "$lib/backend";
  import { friendlyError } from "$lib/errors";
  import { onBack } from "$lib/back.svelte";
  import { focusTrap } from "$lib/focusTrap";
  import { nav } from "$lib/stores/nav.svelte";
  import { fade } from "svelte/transition";
  import ForwardPage from "./ForwardPage.svelte";
  import ReportPerson from "./ReportPerson.svelte";

  const menu = $derived(contextMenu.open);
  let box = $state<HTMLElement>();
  const left = $derived(menu ? Math.max(8, Math.min(menu.x, bodySize().width - (box?.offsetWidth ?? 220) - 8)) : 0);
  const top = $derived(menu ? Math.max(8, Math.min(menu.y, bodySize().height - (box?.offsetHeight ?? 240) - 8)) : 0);

  // Whether, not which: a menu opened over another keeps one layer.
  const isOpen = $derived(!!menu);
  $effect(() => {
    if (isOpen) return onBack(() => contextMenu.close());
  });

  /** Arrow keys, Home and End move through the items (Enter and Space press them). */
  function onKey(e: KeyboardEvent) {
    const items = [...(box?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined || !items.length) return;
    e.preventDefault();
    items.at(to % items.length)?.focus();
  }

  const forwarding = $derived(!!contextMenu.forwarding);
  $effect(() => {
    if (forwarding) return onBack(() => (contextMenu.forwarding = null));
  });

  /** One chat after the other. Closing the page doesn't stop it: what failed is then said in a
   * short message. */
  async function forwardTo(rooms: RoomSummary[], onSent: (room: RoomSummary) => void) {
    const f = contextMenu.forwarding;
    const failed: { room: RoomSummary; reason: string }[] = [];
    if (!f) return failed;
    for (const room of rooms) {
      try {
        if (await forwardMessages(f.roomId, f.eventIds, room.id)) onSent(room);
        else failed.push({ room, reason: f.eventIds.length > 1 ? tr("These messages can't be forwarded.") : tr("This message can't be forwarded.") });
      } catch (e) {
        failed.push({ room, reason: friendlyError(e) });
      }
    }
    const open = contextMenu.forwarding === f;
    const name = (r: RoomSummary) => saved.title(r.id, r.name);
    if (!failed.length) {
      if (open) contextMenu.forwarding = null;
      if (rooms.length === 1) {
        const [to] = rooms;
        contextMenu.flash(tr("Forwarded to {name}", { name: name(to) }), { label: tr("Open"), run: () => nav.openChat(to.id) });
      } else contextMenu.flash(trn(rooms.length, "Forwarded to {n} chat.", "Forwarded to {n} chats."));
    } else if (!open) {
      contextMenu.flash(tr("Not sent to {name}: {e}", { name: failed.map((x) => name(x.room)).join(", "), e: failed[0].reason }));
    }
    return failed;
  }
</script>

<svelte:window onresize={() => contextMenu.close()} />

{#if menu}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="catcher" onclick={() => contextMenu.close()} oncontextmenu={(e) => (e.preventDefault(), contextMenu.close())}></div>
  <div class="menu" role="menu" tabindex="-1" bind:this={box} use:focusTrap onkeydown={onKey} style:left="{left}px" style:top="{top}px" transition:fade={{ duration: 100 }}>
    {#if menu.title}<div class="title">{menu.title}</div>{/if}
    {#each menu.items as item, i (i)}
      {#if item === "-"}
        <hr />
      {:else}
        <button role="menuitem" class:danger={item.danger} onclick={() => contextMenu.run(item)}>
          {#if item.icon}<item.icon size={16} />{/if}<span>{item.label}</span>
        </button>
      {/if}
    {/each}
  </div>
{/if}

{#if contextMenu.forwarding}
  <ForwardPage onSend={forwardTo} onClose={() => (contextMenu.forwarding = null)} />
{/if}

{#if contextMenu.reporting}<ReportPerson person={contextMenu.reporting} />{/if}

<style>
  .catcher {
    position: fixed;
    inset: 0;
    z-index: 190;
  }
  .menu {
    position: fixed;
    z-index: 191;
    display: flex;
    flex-direction: column;
    min-width: 200px;
    max-width: min(320px, calc(100vw - 16px));
    /* Many folders, large text: it scrolls rather than running off the screen. */
    max-height: calc(100% - 16px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--text);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
  }
  .title {
    overflow: hidden;
    padding: 6px 10px 4px;
    color: var(--muted);
    font-size: 0.75rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border: none;
    border-radius: 8px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  button span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  button :global(svg) {
    flex: none;
  }
  @media (pointer: coarse) {
    button {
      min-height: 42px;
    }
  }
  button:focus-visible,
  button:hover {
    background: var(--surface-hover);
  }
  button.danger {
    color: var(--danger);
  }
  hr {
    flex: none;
    width: 100%;
    margin: 4px 0;
    border: none;
    border-top: 1px solid var(--border);
  }
</style>
