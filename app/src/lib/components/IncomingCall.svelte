<script lang="ts">
  import { tr, trn } from "$lib/i18n/index.svelte";
  import { fade, fly } from "svelte/transition";
  import Phone from "@lucide/svelte/icons/phone";
  import PhoneOff from "@lucide/svelte/icons/phone-off";
  import Video from "@lucide/svelte/icons/video";
  import VideoOff from "@lucide/svelte/icons/video-off";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import BellOff from "@lucide/svelte/icons/bell-off";
  import { call } from "$lib/stores/call.svelte";
  import { ringState, touchKeyboard } from "$lib/backend";
  import { untrack } from "svelte";
  import { onBack } from "$lib/back.svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { appLock } from "$lib/stores/applock.svelte";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import { focusTrap } from "$lib/focusTrap";
  import { takeKeys } from "$lib/keyGuard";
  import { toBody } from "$lib/toBody";
  import Avatar from "./Avatar.svelte";

  const ring = $derived(call.incoming);
  const room = $derived(ring ? (chatList.rooms.find((r) => r.id === ring.room_id) ?? null) : null);

  // Hidden into a banner at the top (`call.ringSmall`): the app stays usable while it rings. A
  // new ring shows full screen again, except during a call or while a message is being written.
  /** We're in another call: answering ends that one. */
  const busy = $derived(!!ring && call.active);

  // No key reaches the chat behind, wherever the cursor was. Escape shrinks it to the banner.
  let screen = $state<HTMLElement>();
  const covers = $derived(!!call.incoming && (!call.ringSmall || appLock.locked));
  $effect(() => {
    if (covers) return takeKeys(() => screen, (e) => e.key === "Escape" && !appLock.locked && (call.ringSmall = true), 1);
  });
  // A message at the bottom ("Missed call from …", when they try again at once) would cover the
  // buttons to answer.
  $effect(() => {
    if (covers) untrack(() => contextMenu.dismissToast());
  });
  // Phones: back does the same, and a keyboard left open would sit over the buttons.
  const shrinks = $derived(covers && !appLock.locked);
  $effect(() => {
    if (shrinks) return onBack(() => (call.ringSmall = true), { escape: false });
  });
  $effect(() => {
    if (covers && touchKeyboard && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  // Stop ringing once the caller hung up or we answered or declined on another device. Asked of the
  // server (whenever the room's call members change here, and every 3 s): the chat list's copy
  // lags, and right after a call it still showed the previous one ending, which stopped the
  // new ring at once (a call back only showed "1 in the call").
  let checking = false;
  async function check() {
    const current = ring;
    if (!current || checking) return;
    checking = true;
    try {
      const state = await ringState(current.room_id, current.notification_id);
      if (state && state !== "ringing" && call.incoming?.notification_id === current.notification_id) call.ringGone(current);
    } catch {
      // Unknown: keep ringing (it ends at its deadline anyway).
    } finally {
      checking = false;
    }
  }
  $effect(() => {
    if (!ring) return;
    void room?.in_call; // re-check when the members change
    void untrack(check);
  });
  $effect(() => {
    if (!ring) return;
    const timer = setInterval(() => void check(), 3000);
    return () => clearInterval(timer);
  });
</script>

{#if ring && call.ringSmall && !appLock.locked}
  <!-- Over the call screen: dark like it. -->
  <div class="banner" class:always-dark={busy && !call.minimized} class:busy use:toBody role="dialog" aria-label={tr("Incoming call")} transition:fly={{ y: -40, duration: 200 }}>
    <button class="open" onclick={() => (call.ringSmall = false)} aria-label={tr("Show the call")}>
      <Avatar name={ring.caller_name} mxc={ring.caller_avatar} size={40} />
      <span class="text">
        <strong>{ring.caller_name}</strong>
        <small>
          {#if room && !room.is_dm}{tr("Calls you into {name}", { name: room.name })}{#if room.in_call.length} · {trn(room.in_call.length, "{n} in the call", "{n} in the call")}{/if}{:else}{ring.video ? tr("Incoming video call") : tr("Incoming call")}{/if}
        </small>
        {#if busy}<small>{tr("Answering ends your current call")}</small>{/if}
      </span>
    </button>
    {#if !call.ringSilenced}
      <button class="mini quiet" onclick={() => call.silenceRing()} aria-label={tr("Silence")} title={tr("Silence")}><BellOff size={18} /></button>
    {/if}
    <button class="mini decline" onclick={() => call.decline()} aria-label={tr("Decline")} title={tr("Decline")}><PhoneOff size={18} /></button>
    <button class="mini accept" onclick={() => room && call.accept(room)} disabled={!room} aria-label={busy ? tr("Leave the call and answer") : tr("Answer")} title={busy ? tr("Leave the call and answer") : tr("Answer")}>
      {#if ring.video}<Video size={18} />{:else}<Phone size={18} />{/if}
    </button>
    {#if ring.video}
      <button class="unseen" onclick={() => room && call.accept(room, false)} disabled={!room}><VideoOff size={16} />{tr("Answer without video")}</button>
    {/if}
  </div>
{:else if ring}
  <!-- Also over the app lock: who calls, Answer and Decline, nothing else of the app. -->
  <div class="incoming always-dark" class:over={appLock.locked} use:toBody use:focusTrap role="alertdialog" aria-modal="true" aria-label={ring.video ? tr("Video call from {name}", { name: ring.caller_name }) : tr("Call from {name}", { name: ring.caller_name })} bind:this={screen} transition:fade={{ duration: 180 }}>
    {#if !appLock.locked}<button class="hide" onclick={() => (call.ringSmall = true)} aria-label={tr("Hide")} title={tr("Hide")}><ChevronDown size={24} /></button>{/if}
    <div class="who" in:fly={{ y: 20, duration: 260 }}>
      <div class="pulse"><Avatar name={ring.caller_name} mxc={ring.caller_avatar} size={120} /></div>
      <strong>{ring.caller_name}</strong>
      {#if room && !room.is_dm}
        <!-- Rung into a group call or a voice channel. -->
        <span>{tr("Calls you into {name}", { name: room.name })}</span>
        {#if room.in_call.length}
          <!-- Who's already there. -->
          <div class="present" aria-label={tr("In the call")}>
            <span class="label">{tr("In the call")}</span>
            <ul>
              {#each room.in_call.slice(0, 8) as m (m.user_id)}
                <li><Avatar name={m.name} mxc={m.avatar} size={36} /><span>{m.name}</span></li>
              {/each}
            </ul>
            {#if room.in_call.length > 8}<span class="more">{trn(room.in_call.length - 8, "+{n} more", "+{n} more")}</span>{/if}
          </div>
        {/if}
      {:else}
        <span>{ring.video ? tr("Incoming video call") : tr("Incoming call")}</span>
      {/if}
      {#if busy}<span>{tr("Answering ends your current call")}</span>{/if}
      {#if ring.video && appLock.locked}<span>{tr("Your camera stays off until you unlock")}</span>{/if}
    </div>
    <!-- (Locked: the camera stays off anyway, said above.) -->
    {#if ring.video && !appLock.locked}
      <button class="unseen" onclick={() => room && call.accept(room, false)} disabled={!room}><VideoOff size={18} />{tr("Answer without video")}</button>
    {/if}
    <div class="buttons">
      <button class="decline" onclick={() => call.decline()} aria-label={tr("Decline")} title={tr("Decline")}>
        <PhoneOff size={28} />
      </button>
      <button class="accept" onclick={() => room && call.accept(room)} disabled={!room} aria-label={tr("Answer")} title={tr("Answer")}>
        {#if ring.video}<Video size={28} />{:else}<Phone size={28} />{/if}
      </button>
    </div>
  </div>
{/if}

<style>
  .hide {
    position: absolute;
    top: calc(16px + var(--edge-top));
    left: calc(16px + var(--edge-left));
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: none;
    border-radius: 50%;
    background: color-mix(in srgb, var(--text) 10%, transparent);
    color: var(--text);
    cursor: pointer;
  }
  .banner {
    position: fixed;
    top: 10px;
    left: 50%;
    /* Over a call's full-screen picture (80) and a person's menu (90). */
    z-index: 95;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    width: min(480px, calc(100% - 20px));
    padding: 8px 10px 8px 8px;
    transform: translateX(-50%);
    border-radius: 22px;
    background: var(--surface, var(--bg));
    box-shadow: 0 8px 28px rgb(0 0 0 / 0.35);
  }
  .banner .open {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .banner .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .banner .text strong,
  .banner .text small {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .banner .text small {
    color: var(--muted);
  }
  .banner.busy .text small {
    white-space: normal;
  }
  .mini {
    display: grid;
    flex: none;
    place-items: center;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    color: white;
    cursor: pointer;
  }
  /* Answering a video call without being seen: smaller than Decline and Answer. */
  .unseen {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 40px;
    padding: 0 16px;
    border: none;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 12%, transparent);
    color: var(--text);
    font: inherit;
    font-size: 0.9rem;
    cursor: pointer;
  }
  .unseen:hover {
    background: color-mix(in srgb, var(--text) 20%, transparent);
  }
  .incoming .unseen {
    margin: auto 0 32px;
  }
  /* On a line of its own under the caller and the round buttons. */
  .banner .unseen {
    flex: 1 0 100%;
  }
  .mini.quiet {
    background: color-mix(in srgb, var(--text) 14%, transparent);
    color: var(--text);
  }
  /* Above the lock screen. */
  .incoming.over {
    z-index: 1001;
  }
  .incoming {
    position: fixed;
    /* Under the phone's bars too (the body stops at them, see app.css). */
    inset: calc(-1 * var(--edge-top)) calc(-1 * var(--edge-right)) calc(-1 * var(--edge-bottom)) calc(-1 * var(--edge-left));
    z-index: 95;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: calc(16vh + var(--edge-top)) 24px calc(8vh + var(--edge-bottom));
    background: radial-gradient(circle at 50% 30%, color-mix(in srgb, var(--accent-a) 35%, var(--bg)), var(--bg) 75%);
  }
  .who {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
  }
  .who strong {
    margin-top: 16px;
    font-size: 1.6rem;
  }
  .who span {
    color: var(--muted);
  }
  .present {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    margin-top: 18px;
  }
  .present .label,
  .present .more {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .present ul {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px 14px;
    max-width: min(420px, 90vw);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .present li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 64px;
  }
  .present li span {
    max-width: 100%;
    overflow: hidden;
    font-size: 0.78rem;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .pulse {
    border-radius: 50%;
    animation: pulse 1.6s ease-out infinite;
  }
  @keyframes pulse {
    from {
      box-shadow: 0 0 0 0 rgb(49 209 88 / 0.5);
    }
    to {
      box-shadow: 0 0 0 36px rgb(49 209 88 / 0);
    }
  }
  .buttons {
    display: flex;
    gap: 72px;
  }
  .buttons button {
    display: grid;
    place-items: center;
    width: 72px;
    height: 72px;
    border: none;
    border-radius: 50%;
    color: white;
    cursor: pointer;
    transition: transform 0.12s var(--ease);
  }
  .buttons button:active {
    transform: scale(0.9);
  }
  .decline {
    background: var(--danger);
  }
  .accept {
    background: #31d158;
  }
</style>
