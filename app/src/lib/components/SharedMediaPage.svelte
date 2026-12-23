<script lang="ts">
  import { timers } from "$lib/stores/timers.svelte";
  import { peek, remember } from "$lib/cache";
  import { tr } from "$lib/i18n/index.svelte";
  import { onMount } from "svelte";
  import FileText from "@lucide/svelte/icons/file-text";
  import Download from "@lucide/svelte/icons/download";
  import LoaderCircle from "@lucide/svelte/icons/loader-circle";
  import Play from "@lucide/svelte/icons/play";
  import Link from "@lucide/svelte/icons/link";
  import MessageSquare from "@lucide/svelte/icons/message-square";
  import Search from "@lucide/svelte/icons/search";
  import X from "@lucide/svelte/icons/x";
  import { openExternal, searchStatus, sharedMedia, type KindFilter, type SharedItem } from "$lib/backend";
  import { formatDuration, formatSize, shortTime } from "$lib/format";
  import { eventMediaUrl } from "$lib/media";
  import { friendlyError } from "$lib/errors";
  import { runFileAction } from "$lib/save";
  import { contextMenu } from "$lib/stores/menu.svelte";
  import FileSheet from "./FileSheet.svelte";
  import MediaImage from "./MediaImage.svelte";
  import VoicePlayer from "./VoicePlayer.svelte";
  import MediaViewer from "./MediaViewer.svelte";
  import Page from "./Page.svelte";
  import { onBack } from "$lib/back.svelte";
  import { sharedItemMenu } from "$lib/menus";

  let {
    roomId,
    onShow,
    onClose,
  }: { roomId: string; onShow: (eventId: string) => void; onClose: () => void } = $props();

  const TABS: { id: KindFilter; label: string }[] = [
    { id: "media", label: tr("Media") },
    { id: "files", label: tr("Files") },
    { id: "links", label: tr("Links") },
  ];
  const PAGE = 60;

  let tab = $state<KindFilter>("media");
  let items = $state<SharedItem[]>([]);
  let loading = $state(false);
  let done = $state(false);
  /** The chat's whole history is indexed (else older items are still coming); null: not known yet. */
  let complete = $state<boolean | null>(null);
  let error = $state<string | null>(null);
  /** The photos as they were when one was opened: new ones arriving don't change it. */
  let viewer = $state<{ items: SharedItem[]; index: number } | null>(null);
  let fileFor = $state<SharedItem | null>(null);
  let generation = 0;
  /** Search in the links' text and file names (Files and Links tabs), over the whole history. */
  let searching = $state(false);
  let query = $state("");
  let queryInput = $state<HTMLInputElement>();
  // Focused (keyboard up) as soon as the field appears: `autofocus` didn't on Android.
  $effect(() => {
    if (searching && queryInput) queryInput.focus();
  });
  let queryTimer: ReturnType<typeof setTimeout> | undefined;
  const filter = $derived(searching && tab !== "media" && query.trim() ? query.trim() : null);
  function onQuery() {
    clearTimeout(queryTimer);
    queryTimer = setTimeout(() => void load(true), 250);
  }
  function closeSearch() {
    searching = false;
    query = "";
    void load(true);
  }

  // Android back closes the file sheet before the page.
  const sheetOpen = $derived(!!fileFor);
  $effect(() => {
    if (sheetOpen) return onBack(() => (fileFor = null));
  });

  async function load(reset: boolean) {
    if (!reset && (done || loading)) return;
    const g = reset ? ++generation : generation;
    const kind = tab;
    loading = true;
    error = null;
    try {
      const before = reset ? null : (items.at(-1)?.timestamp ?? null);
      const searched = filter;
      const page = await sharedMedia(roomId, kind, before, searched);
      if (g !== generation) return;
      // Search results aren't kept as the tab's cached first page.
      items = reset ? (searched ? page : remember(`shared:${roomId}:${kind}`, page)) : [...items, ...page];
      done = page.length < PAGE;
    } catch (e) {
      if (g === generation) error = friendlyError(e);
    } finally {
      if (g === generation) loading = false;
    }
  }

  function show(kind: KindFilter) {
    tab = kind;
    items = filter ? [] : (peek<SharedItem[]>(`shared:${roomId}:${kind}`) ?? []);
    done = false;
    void load(true);
  }

  onMount(() => {
    items = peek<SharedItem[]>(`shared:${roomId}:${tab}`) ?? [];
    void load(true);
    // History is indexed in the background: refresh the first page until this chat is done.
    const look = async () => (complete = (await searchStatus(roomId).catch(() => null))?.chat_done ?? true);
    void look();
    const timer = setInterval(async () => {
      if (!(await look()) && items.length < PAGE) void load(true);
    }, 4_000);
    return () => clearInterval(timer);
  });

  let sentinel = $state<HTMLElement>();
  $effect(() => {
    if (!sentinel) return;
    const observer = new IntersectionObserver((e) => e[0].isIntersecting && load(false));
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  /** Without what disappears while the page is open. */
  const shown = $derived(items.filter((i) => !timers.gone(roomId, i.timestamp)));
  const visual = $derived(shown.filter((i) => i.media && (i.kind === "image" || i.kind === "video")));

  async function onFile(item: SharedItem, action: "open" | "save_as" | "downloads") {
    if (!item.media) return;
    contextMenu.flash(action === "open" ? tr("Opening…") : tr("Saving…"));
    const message = await runFileAction(item.media, action);
    if (message) contextMenu.flash(message);
    // Opened, or Android's picker was cancelled.
    else contextMenu.dismissToast();
  }

  const host = (url: string) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };
</script>

<Page title={tr("Shared media")} {onClose}>
  {#snippet actions()}
    {#if tab !== "media"}
      <button class="search-toggle" class:on={searching} onclick={() => (searching ? closeSearch() : (searching = true))} aria-label={tr("Search")} title={tr("Search")} aria-pressed={searching}>
        <Search size={20} />
      </button>
    {/if}
  {/snippet}
  <nav class="tabs">
    {#each TABS as t (t.id)}
      <button class:active={tab === t.id} onclick={() => show(t.id)}>{t.label}</button>
    {/each}
  </nav>
  {#if searching && tab !== "media"}
    <div class="search-box">
      <Search size={16} />
      <input
        type="text"
        enterkeyhint="search"
        placeholder={tab === "files" ? tr("File name") : tr("Link or text")}
        bind:value={query}
        bind:this={queryInput}
        oninput={onQuery}
      />
      <button onclick={closeSearch} aria-label={tr("Close search")}><X size={16} /></button>
    </div>
  {/if}

  {#if error}
    <div class="note">
      <p>{tr("Couldn't load this: {error}", { error })}</p>
      <button class="m-btn" onclick={() => void load(true)}>{tr("Try again")}</button>
    </div>
  {:else if tab === "media"}
    <div class="grid">
      {#each visual as item, i (item.event_id)}
        <button class="cell" onclick={() => (viewer = { items: visual, index: i })} oncontextmenu={(e) => sharedItemMenu(e, roomId, item, onShow)} aria-label={item.kind === "video" ? tr("Play video") : tr("Open photo")}>
          <MediaImage src={eventMediaUrl(item.media!, true)} lazy />
          {#if item.kind === "video"}
            <span class="badge"><Play size={11} fill="currentColor" />{formatDuration(item.duration_ms)}</span>
          {/if}
        </button>
      {/each}
    </div>
  {:else}
    <ul class="list">
      {#each shown as item (item.event_id)}
        <li>
          {#if tab === "files" && item.media && (item.kind === "voice" || item.kind === "audio")}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="main sound" oncontextmenu={(e) => sharedItemMenu(e, roomId, item, onShow)}>
              <VoicePlayer media={item.media} durationMs={item.duration_ms} waveform={[]} own={false} id={item.event_id} name={item.kind === "audio" ? item.filename : null} who={item.sender_name} place={roomId} />
              <small>{item.sender_name} · {shortTime(item.timestamp)}</small>
            </div>
            <button class="show" onclick={() => void onFile(item, "downloads")} aria-label={tr("Save")} title={tr("Save")}><Download size={18} /></button>
          {:else if tab === "files"}
            <button class="main" onclick={() => (fileFor = item)} oncontextmenu={(e) => sharedItemMenu(e, roomId, item, onShow)}>
              <span class="icon"><FileText size={20} /></span>
              <span class="text">
                <strong>{item.kind === "voice" ? tr("Voice message") : (item.filename ?? tr("File"))}</strong>
                <small>{[formatSize(item.size), item.sender_name, shortTime(item.timestamp)].filter(Boolean).join(" · ")}</small>
              </span>
            </button>
          {:else}
            <button class="main" onclick={() => item.url && openExternal(item.url)} oncontextmenu={(e) => sharedItemMenu(e, roomId, item, onShow)}>
              <span class="icon"><Link size={20} /></span>
              <span class="text">
                <strong>{item.url ? host(item.url) : tr("Link")}</strong>
                <small class="clamp">{item.text}</small>
                <small>{item.sender_name} · {shortTime(item.timestamp)}</small>
              </span>
            </button>
          {/if}
          <button class="show" onclick={() => onShow(item.event_id)} aria-label={tr("Show in chat")} title={tr("Show in chat")}><MessageSquare size={18} /></button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if loading && !error && shown.length === 0}
    <p class="note loading" aria-label={tr("Loading…")}><LoaderCircle size={28} /></p>
  {/if}
  <!-- (Not "none" while older messages are still being read.) -->
  {#if !loading && !error && shown.length === 0 && complete}
    <p class="note">
      {filter ? tr("Nothing matches “{query}”.", { query: filter }) : tab === "media" ? tr("No photos or videos yet.") : tab === "files" ? tr("No files yet.") : tr("No links yet.")}
    </p>
  {/if}
  {#if complete === false}
    <p class="note small">{tr("Still reading older messages: more may appear.")}</p>
  {/if}
  <div bind:this={sentinel} class="sentinel"></div>
</Page>

{#if viewer}
  {@const open = viewer}
  <MediaViewer
    items={open.items.map((i) => ({ media: i.media!, kind: i.kind as "image" | "video", caption: null, event_id: i.event_id, sender: i.sender_name, timestamp: i.timestamp }))}
    {roomId}
    index={open.index}
    onClose={() => (viewer = null)}
    onShow={(i) => {
      const id = open.items[i]?.event_id;
      viewer = null;
      if (id) onShow(id);
    }}
  />
{/if}
{#if fileFor}
  {@const item = fileFor}
  <FileSheet filename={item.filename ?? tr("File")} onPick={(action) => onFile(item, action)} onClose={() => (fileFor = null)} />
{/if}

<style>
  .tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    padding: 10px 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    border: none;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .search-toggle {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: none;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .search-toggle.on {
    color: var(--accent-a);
  }
  .search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: -4px 0 12px;
    padding: 0 6px 0 12px;
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--muted);
  }
  .search-box input {
    flex: 1;
    min-width: 0;
    padding: 10px 0;
    border: none;
    background: none;
    color: var(--text);
    font: inherit;
    outline: none;
  }
  .search-box button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .tabs button.active {
    border-bottom-color: var(--accent-a);
    color: var(--text);
    font-weight: 600;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(110px, 30%), 1fr));
    gap: 3px;
  }
  .cell {
    position: relative;
    aspect-ratio: 1;
    padding: 0;
    overflow: hidden;
    border: none;
    background: var(--surface-2);
    cursor: pointer;
  }
  .badge {
    position: absolute;
    right: 4px;
    bottom: 4px;
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 2px 6px;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.6);
    color: white;
    font-size: 0.733rem;
  }
  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list li {
    display: flex;
    align-items: center;
  }
  .main {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 10px 8px;
    border: none;
    border-radius: 12px;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .main:hover,
  .show:hover {
    background: var(--surface-hover);
  }
  .sound {
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    cursor: default;
  }
  .sound:hover {
    background: none;
  }
  /* Under the waveform, past the play button. */
  .sound small {
    padding-left: 44px;
    color: var(--muted);
  }
  .icon {
    display: grid;
    flex: none;
    width: 42px;
    height: 42px;
    place-items: center;
    border-radius: 12px;
    background: var(--surface-2);
    color: var(--accent-a);
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .text strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .text small {
    color: var(--muted);
  }
  .clamp {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow-wrap: anywhere;
  }
  .show {
    display: grid;
    width: 40px;
    height: 40px;
    place-items: center;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .note {
    padding: 16px 8px;
    color: var(--muted);
    text-align: center;
  }
  .note.small {
    font-size: 0.867rem;
  }
  .note p {
    margin: 0 0 12px;
  }
  .loading :global(svg) {
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .sentinel {
    height: 1px;
  }
</style>
