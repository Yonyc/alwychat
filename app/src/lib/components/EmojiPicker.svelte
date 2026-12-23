<script lang="ts">
  import { tr, trc } from "$lib/i18n/index.svelte";
  import { asList, stored } from "$lib/stored";
  import Clock from "@lucide/svelte/icons/clock";
  import Smile from "@lucide/svelte/icons/smile";
  import Hand from "@lucide/svelte/icons/hand";
  import Heart from "@lucide/svelte/icons/heart";
  import Leaf from "@lucide/svelte/icons/leaf";
  import Pizza from "@lucide/svelte/icons/pizza";
  import Trophy from "@lucide/svelte/icons/trophy";
  import Plane from "@lucide/svelte/icons/plane";
  import Lightbulb from "@lucide/svelte/icons/lightbulb";
  import type { Component } from "svelte";

  import type { Emote, EmotePack } from "$lib/backend";
  import { mediaUrl } from "$lib/media";
  import { matches } from "$lib/fold";
  import { onMount } from "svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import Search from "@lucide/svelte/icons/search";
  import X from "@lucide/svelte/icons/x";
  import Sticker from "@lucide/svelte/icons/sticker";

  /**
   * The composer's emoji panel (Messenger style): recent ones first, then by category, then the
   * custom emoji packs (one tab each) and their stickers, and finding any of them by its name.
   * Without `onCustom` / `onSticker` (reactions), only standard emoji.
   */
  let {
    onPick,
    packs = [],
    onCustom,
    onSticker,
    onAdd,
  }: {
    onPick: (emoji: string) => void;
    packs?: EmotePack[];
    onCustom?: (emote: Emote) => void;
    onSticker?: (emote: Emote) => void;
    /** "+": the page where our own emoji and stickers are added. */
    onAdd?: () => void;
  } = $props();

  const emojiPacks = $derived(onCustom ? packs.filter((p) => p.emotes.some((e) => e.emoticon)) : []);
  /** (Ours has a fixed English name in the core.) */
  const packName = (p: EmotePack) => (p.editable ? tr("My emoji & stickers") : p.name);
  const stickerPacks = $derived(
    onSticker ? packs.map((p) => ({ id: p.id, name: packName(p), stickers: p.emotes.filter((e) => e.sticker) })).filter((p) => p.stickers.length) : [],
  );

  const split = (s: string) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment).filter((x) => x.trim());
  const CATEGORIES: { id: string; label: string; icon: Component<{ size?: number }>; emoji: string[] }[] = [
    { id: "Smileys", label: trc("emoji", "Smileys"), icon: Smile, emoji: split("😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😗😚😙🥲😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬😮‍💨🤥😌😔😪🤤😴😷🤒🤕🤢🤮🥵🥶🥴😵🤯🤠🥳🥸😎🤓🧐😕😟🙁😮😯😲😳🥺🥹😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬😈👿💀💩🤡👻👽🤖😺😸😹😻😼😽🙀😿😾") },
    { id: "People", label: trc("emoji", "People"), icon: Hand, emoji: split("👋🤚🖐✋🖖👌🤌🤏✌️🤞🫰🤟🤘🤙👈👉👆👇☝️👍👎✊👊🤛🤜👏🙌🫶👐🤲🤝🙏💪🦾👀👁👅👄🫦🧠👶🧒👦👧🧑👱👨🧔👩🧓👴👵🙍🙎🙅🙆💁🙋🧏🙇🤦🤷👮🕵️💂🥷👷🤴👸👳👲🧕🤵👰🤰🤱👼🎅🤶🦸🦹🧙🧚🧛🧜🧝🧞🧟💆💇🚶🧍🧎🏃💃🕺👯🧖🧗🤺🏇⛷🏂🏌️🏄🚣🏊⛹️🏋️🚴🚵🤸🤼🤽🤾🤹🧘🛀🛌👭👫👬💏💑👪") },
    { id: "Hearts", label: trc("emoji", "Hearts"), icon: Heart, emoji: split("❤️🧡💛💚💙💜🖤🤍🤎💔❤️‍🔥❤️‍🩹❣️💕💞💓💗💖💘💝💟💌💋💯💢💥💫💦💨🕳💬🗨🗯💭💤✨🌟⭐🔥🎉🎊") },
    { id: "Nature", label: trc("emoji", "Nature"), icon: Leaf, emoji: split("🐶🐱🐭🐹🐰🦊🐻🐼🐻‍❄️🐨🐯🦁🐮🐷🐸🐵🙈🙉🙊🐒🐔🐧🐦🐤🦆🦅🦉🦇🐺🐗🐴🦄🐝🪱🐛🦋🐌🐞🐜🪰🐢🐍🦎🦖🦕🐙🦑🦐🦞🦀🐡🐠🐟🐬🐳🐋🦈🐊🐅🐆🦓🦍🦧🐘🦛🦏🐪🐫🦒🦘🐃🐂🐄🐎🐖🐏🐑🦙🐐🦌🐕🐩🐈🐓🦃🦚🦜🦢🦩🕊🐇🦝🦨🦡🦫🦦🦥🐁🐀🐿🦔🌵🎄🌲🌳🌴🌱🌿☘️🍀🎍🎋🍃🍂🍁🍄🐚🌾💐🌷🌹🥀🌺🌸🌼🌻🌞🌝🌛🌜🌚🌕🌙🌎🪐💫⭐🌟⚡☄️💥🔥🌪🌈☀️🌤⛅🌥☁️🌦🌧⛈🌩🌨❄️☃️⛄🌬💨💧💦☔☂️🌊🌫") },
    { id: "Food", label: trc("emoji", "Food"), icon: Pizza, emoji: split("🍏🍎🍐🍊🍋🍌🍉🍇🍓🫐🍈🍒🍑🥭🍍🥥🥝🍅🍆🥑🥦🥬🥒🌶🫑🌽🥕🧄🧅🥔🍠🥐🥯🍞🥖🥨🧀🥚🍳🧈🥞🧇🥓🥩🍗🍖🌭🍔🍟🍕🫓🥪🥙🧆🌮🌯🫔🥗🥘🫕🍝🍜🍲🍛🍣🍱🥟🍤🍙🍚🍘🍥🥠🥮🍢🍡🍧🍨🍦🥧🧁🍰🎂🍮🍭🍬🍫🍿🍩🍪🌰🥜🍯🥛🍼☕🫖🍵🧃🥤🧋🍶🍺🍻🥂🍷🥃🍸🍹🧉🍾🧊🥄🍴🍽") },
    { id: "Activities", label: trc("emoji", "Activities"), icon: Trophy, emoji: split("⚽🏀🏈⚾🥎🎾🏐🏉🥏🎱🪀🏓🏸🏒🏑🥍🏏🪃🥅⛳🪁🏹🎣🤿🥊🥋🎽🛹🛼🛷⛸🥌🎿🏆🥇🥈🥉🏅🎖🏵🎗🎫🎟🎪🎭🩰🎨🎬🎤🎧🎼🎹🥁🪘🎷🎺🪗🎸🪕🎻🎲♟🎯🎳🎮🎰🧩") },
    { id: "Travel", label: trc("emoji", "Travel"), icon: Plane, emoji: split("🚗🚕🚙🚌🚎🏎🚓🚑🚒🚐🛻🚚🚛🚜🛵🏍🛺🚲🛴🚨🚔🚍🚘🚖🚡🚠🚟🚃🚋🚞🚝🚄🚅🚈🚂🚆🚇🚊🚉✈️🛫🛬🛩💺🛰🚀🛸🚁🛶⛵🚤🛥🛳⛴🚢⚓⛽🚧🚦🚥🗺🗿🗽🗼🏰🏯🏟🎡🎢🎠⛲⛱🏖🏝🏜🌋⛰🏔🗻🏕⛺🏠🏡🏘🏚🏗🏭🏢🏬🏣🏤🏥🏦🏨🏪🏫🏩💒🏛⛪🕌🕍🛕🕋⛩🌅🌄🌠🎇🎆🌇🌆🏙🌃🌌🌉🌁") },
    { id: "Objects", label: trc("emoji", "Objects"), icon: Lightbulb, emoji: split("⌚📱💻⌨️🖥🖨🖱💽💾💿📀📷📸📹🎥📞☎️📺📻🎙⏰⌛⏳📡🔋🔌💡🔦🕯💸💵💶💷💰💳💎⚖️🧰🔧🔨⚒🛠⛏🔩⚙️🧱⛓🧲🔫💣🧨🪓🔪🗡⚔️🛡🚬⚰️🏺🔮📿🧿💈⚗️🔭🔬🕳💊💉🩸🧬🦠🧫🧪🌡🧹🧺🧻🚽🚰🚿🛁🧼🪥🪒🧽🧴🛎🔑🗝🚪🪑🛋🛏🧸🖼🛍🛒🎁🎈🎏🎀🎊🎉🎎🏮🎐🧧✉️📩📨📧💌📥📤📦🏷📪📫📬📭📮📯📜📃📄📑🧾📊📈📉🗒🗓📆📅🗑📇🗃🗳🗄📋📁📂🗂🗞📰📓📔📒📕📗📘📙📚📖🔖🧷🔗📎🖇📐📏🧮📌📍✂️🖊🖋✒️🖌🖍📝✏️🔍🔎🔏🔐🔒🔓✅☑️✔️❌❎➕➖➗➰➿〽️✳️✴️❇️‼️⁉️❓❔❕❗©️®️™️") },
  ];

  const RECENT_KEY = "alwychat.recentEmoji";
  // As they were when the panel opened: picking one moves it to the front for the next time,
  // but not under the finger now (tapping the same place again gave another emoji).
  const recent: string[] = asList(stored<unknown>(RECENT_KEY, []));
  let latest = recent;
  // Tab ids aren't translated (the French name used to leave the panel empty at first).
  let tab = $state(recent.length ? "Recent" : "Smileys");

  const shown = $derived(tab === "Recent" ? recent : (CATEGORIES.find((c) => c.id === tab)?.emoji ?? []));
  const customPack = $derived(tab.startsWith("pack:") ? emojiPacks.find((p) => `pack:${p.id}` === tab) : undefined);
  /** A pack's tab icon: its avatar, else its first emoji. */
  const packIcon = (p: EmotePack) => mediaUrl(p.avatar ?? p.emotes[0]?.url, 22);

  // ── By name ──
  let query = $state("");
  const searching = $derived(!!query.trim());
  /** The word list, fetched once the panel is there (not needed to draw it). */
  let names = $state.raw<typeof import("$lib/emojiSearch") | null>(null);
  let namesFailed = $state(false);
  async function loadNames() {
    namesFailed = false;
    try {
      names = await import("$lib/emojiSearch");
    } catch (e) {
      console.warn("emoji names", e);
      namesFailed = true;
    }
  }
  onMount(() => void loadNames());

  const named = (e: Emote) => matches(query, e.shortcode, e.shortcode.replace(/[_-]+/g, " "), e.body);
  const foundCustom = $derived(searching ? emojiPacks.flatMap((p) => p.emotes.filter((e) => e.emoticon && named(e))) : []);
  const foundStickers = $derived(searching ? stickerPacks.flatMap((p) => p.stickers.filter(named)) : []);
  const found = $derived(searching && names ? names.searchEmoji(query) : []);

  function onSearchKey(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      // The first one found (never the message being written: the panel sits in its form).
      event.preventDefault();
      if (foundCustom.length) onCustom?.(foundCustom[0]);
      else if (found.length) pick(found[0].emoji);
    } else if (event.key === "Escape" && query) {
      event.preventDefault();
      query = "";
    }
  }
  let field = $state<HTMLInputElement>();

  function pick(emoji: string) {
    latest = [emoji, ...latest.filter((e) => e !== emoji)].slice(0, 32);
    localStorage.setItem(RECENT_KEY, JSON.stringify(latest));
    onPick(emoji);
  }
</script>

{#snippet customButton(e: Emote)}
  <button type="button" onclick={() => onCustom?.(e)} title={`:${e.shortcode}:`}><img src={mediaUrl(e.url, 40)} alt={`:${e.shortcode}:`} loading="lazy" /></button>
{/snippet}
{#snippet stickerButton(e: Emote)}
  <button type="button" onclick={() => onSticker?.(e)} title={e.body ?? e.shortcode}><img src={mediaUrl(e.url, 96)} alt={e.body ?? e.shortcode} loading="lazy" /></button>
{/snippet}

<div class="picker">
  <div class="search">
    <Search size={16} />
    <!-- Never takes the focus by itself: phones would open their keyboard over the panel, and on
         computers typing goes on in the message. -->
    <input
      type="text"
      bind:this={field}
      bind:value={query}
      onkeydown={onSearchKey}
      placeholder={tr("Search emoji")}
      aria-label={tr("Search emoji")}
      enterkeyhint="search"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
    {#if query}<button type="button" onclick={() => ((query = ""), field?.focus())} aria-label={tr("Clear search")} title={tr("Clear search")}><X size={16} /></button>{/if}
  </div>
  {#if !searching}
  <div class="tabs">
    <button type="button" class:on={tab === "Recent"} onclick={() => (tab = "Recent")} aria-label={tr("Recent")} title={tr("Recent")} disabled={!recent.length}><Clock size={18} /></button>
    {#each CATEGORIES as c (c.id)}
      <button type="button" class:on={tab === c.id} onclick={() => (tab = c.id)} aria-label={c.label} title={c.label}><c.icon size={18} /></button>
    {/each}
    {#each emojiPacks as p (p.id)}
      <button type="button" class:on={tab === `pack:${p.id}`} onclick={() => (tab = `pack:${p.id}`)} aria-label={packName(p)} title={packName(p)}>
        <img class="pack-icon" src={packIcon(p)} alt="" />
      </button>
    {/each}
    {#if stickerPacks.length}
      <button type="button" class:on={tab === "stickers"} onclick={() => (tab = "stickers")} aria-label={tr("Stickers")} title={tr("Stickers")}><Sticker size={18} /></button>
    {/if}
    {#if onAdd}
      <button type="button" class="add" onclick={onAdd} aria-label={tr("Add your own emoji and stickers")} title={tr("Add your own emoji and stickers")}><Plus size={18} /></button>
    {/if}
  </div>
  {/if}
  {#if searching}
    <div class="results">
      {#if foundCustom.length || found.length}
        <div class="grid">
          {#each foundCustom as e, i (e.url + i)}{@render customButton(e)}{/each}
          {#each found as { emoji, label } (emoji)}
            <button type="button" onclick={() => pick(emoji)} title={label} aria-label={label}>{emoji}</button>
          {/each}
        </div>
      {/if}
      {#if foundStickers.length}
        <h4>{tr("Stickers")}</h4>
        <div class="grid stickers">
          {#each foundStickers as e, i (e.url + i)}{@render stickerButton(e)}{/each}
        </div>
      {/if}
      {#if namesFailed}
        <p class="none">{tr("Couldn't load the emoji names. Try again later.")}</p>
      {:else if names && !found.length && !foundCustom.length && !foundStickers.length}
        <p class="none" role="status">{tr("No emoji found")}</p>
      {/if}
    </div>
  {:else if tab === "stickers"}
    <div class="results">
      {#each stickerPacks as p (p.id)}
        <h4>{p.name}</h4>
        <div class="grid stickers">
          {#each p.stickers as e, i (e.url + i)}{@render stickerButton(e)}{/each}
        </div>
      {/each}
    </div>
  {:else if customPack}
    <div class="results">
      <h4>{packName(customPack)}</h4>
      <div class="grid">
        {#each customPack.emotes.filter((e) => e.emoticon) as e (e.shortcode)}{@render customButton(e)}{/each}
      </div>
    </div>
  {:else}
    <div class="grid">
      {#each shown as e, i (e + i)}
        <button type="button" onclick={() => pick(e)}>{e}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  /* Solid over a chat theme (which makes the surfaces see-through for its panels). */
  :global(.chat-pane.scenic) .picker {
    --surface: #15181f;
    --surface-2: #1c2029;
    --surface-hover: #2a2f3b;
    --border: #2c3240;
  }
  .picker {
    display: flex;
    flex-direction: column;
    /* Never most of a low window (a phone held sideways). */
    height: min(320px, calc(var(--app-height, 100dvh) * 0.45));
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  .search {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    margin: 6px 8px 2px;
    padding: 0 4px 0 12px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--muted);
  }
  .search input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0;
    border: none;
    outline: none;
    background: none;
    color: var(--text);
    font: inherit;
    /* Smaller, an iPhone zooms the page in. */
    font-size: max(16px, 0.95rem);
  }
  .search:focus-within {
    box-shadow: inset 0 0 0 2px var(--accent-a);
  }
  .search button {
    display: grid;
    flex: none;
    width: 36px;
    height: 36px;
    place-items: center;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }
  .results {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .results .grid {
    overflow: visible;
  }
  h4 {
    margin: 0;
    padding: 8px 12px 0;
    overflow: hidden;
    color: var(--muted);
    font-size: 0.8rem;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .none {
    margin: 0;
    padding: 24px 16px;
    color: var(--muted);
    text-align: center;
  }
  .tabs {
    display: flex;
    flex: none;
    justify-content: space-around;
    padding: 4px;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    display: grid;
    flex: 0 0 36px;
    width: 36px;
    height: 32px;
    place-items: center;
    border: none;
    border-radius: 8px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  /* In reach however many packs there are. */
  .tabs .add {
    position: sticky;
    right: -4px;
    background: var(--surface);
    color: var(--accent-a-text);
  }
  .tabs button.on {
    background: var(--surface-2);
    color: var(--text);
  }
  .tabs button:disabled {
    opacity: 0.3;
  }
  .grid {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(auto-fill, minmax(42px, 1fr));
    align-content: start;
    padding: 6px;
    overflow-y: auto;
  }
  .grid button {
    height: 42px;
    border: none;
    border-radius: 10px;
    background: none;
    font-size: 1.6rem;
    cursor: pointer;
  }
  .grid button:hover,
  .grid button:active {
    background: var(--surface-2);
  }
  .grid img {
    width: 30px;
    height: 30px;
    object-fit: contain;
  }
  .grid.stickers {
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  }
  .grid.stickers button {
    height: 84px;
  }
  .grid.stickers img {
    width: 72px;
    height: 72px;
  }
  .pack-icon {
    width: 20px;
    height: 20px;
    border-radius: 4px;
    object-fit: cover;
  }
  .tabs {
    overflow-x: auto;
  }
</style>
