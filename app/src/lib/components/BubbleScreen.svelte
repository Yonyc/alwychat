<script lang="ts">
  // Android chat bubble: one chat, alone in a small floating window (BubbleActivity). The app
  // itself may be running in its own window meanwhile: nothing here takes over what only one
  // window can have (the chat list, encryption status, calls, push); the core's one open chat
  // goes to whichever window is on screen (chat.svelte.ts).
  import ChatView from "./ChatView.svelte";
  import { tr } from "$lib/i18n/index.svelte";
  import { bubbleRoom, leaveBubble, roomSummary, type Account, type RoomSummary } from "$lib/backend";
  import { drafts } from "$lib/stores/drafts.svelte";
  import { saved } from "$lib/stores/saved.svelte";
  import { me } from "$lib/stores/me.svelte";
  import { viewOnce } from "$lib/stores/viewOnce.svelte";
  import { chat } from "$lib/stores/chat.svelte";
  import { chatList } from "$lib/stores/chatList.svelte";
  import { encryption } from "$lib/stores/encryption.svelte";
  import { nav } from "$lib/stores/nav.svelte";
  import { call } from "$lib/stores/call.svelte";
  import { themeById } from "$lib/themes";
  import ContextMenu from "./ContextMenu.svelte";
  import { lazy } from "$lib/lazy.svelte";
  import { onMount } from "svelte";

  // Same props as ChatsScreen (the page loads either).
  let { account }: { account: Account; onSignOut: () => void } = $props();

  let room = $state<RoomSummary | null>(null);
  let error = $state<string | null>(null);

  async function load() {
    try {
      room = await roomSummary(bubbleRoom!);
      chatList.useKept(account.user_id, room);
      error = null;
    } catch (e) {
      error = String(e);
    }
  }

  /** The chat's colours (its scenery stays in the app: too much drawing for a small window). */
  const theme = $derived(themeById(chat.style?.theme));

  // Unlocking old messages happens in the app.
  $effect(() => {
    if (!encryption.sheetOpen) return;
    encryption.sheetOpen = false;
    void leaveBubble({ roomId: bubbleRoom! });
  });

  onMount(() => {
    void load();
    void me.refresh();
    void drafts.start();
    saved.start(account.user_id);
    // "Go to the new chat", a profile's "Message"…: the app's own window has the other chats.
    nav.attach(
      (roomId) => (roomId === bubbleRoom ? (call.profile = null) : void leaveBubble({ roomId })),
      () => void leaveBubble({}),
    );
    void viewOnce.load();
    // Name, photo, unread count may have changed while folded.
    const refresh = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      chat.close();
    };
  });
</script>

{#if room}
  <div class="bubble-chat" style:--accent-a={theme.a} style:--accent-b={theme.b}>
    <ChatView {room} onBack={() => void leaveBubble({})} />
  </div>
  {#if call.profile && lazy.UserPage.C}
    <lazy.UserPage.C userId={call.profile} onClose={() => (call.profile = null)} onOpenChat={(id) => nav.openChat(id)} />
  {/if}
  <ContextMenu />
{:else if error}
  <div class="state">
    <p>{tr("This chat can't be opened here.")}</p>
    <button onclick={() => void leaveBubble({ roomId: bubbleRoom! })}>{tr("Open in AlwyChat")}</button>
  </div>
{/if}

<style>
  .bubble-chat {
    /* Worked out again here from the chat's colours (as in ChatsScreen). */
    --accent: linear-gradient(135deg, var(--accent-a), var(--accent-b));
    --bubble: linear-gradient(to bottom, var(--accent-a), var(--accent-b));
    display: flex;
    flex-direction: column;
    height: 100dvh;
    overflow: hidden;
    background: var(--bg);
  }
  .state {
    display: grid;
    gap: 12px;
    place-content: center;
    height: 100dvh;
    padding: 24px;
    color: var(--muted);
    text-align: center;
  }
  .state button {
    padding: 10px 18px;
    border: none;
    border-radius: 999px;
    background: var(--accent);
    color: white;
    font: inherit;
    cursor: pointer;
  }
</style>
