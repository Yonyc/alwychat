<script lang="ts">
  import Bookmark from "@lucide/svelte/icons/bookmark";
  import { mediaUrl } from "$lib/media";
  import { initials } from "$lib/format";

  let {
    name,
    mxc = null,
    size = 48,
    square = false,
    saved = false,
  }: {
    name: string;
    mxc?: string | null;
    size?: number;
    /** Spaces: rounded square. */
    square?: boolean;
    /** Our "Saved messages" chat: a bookmark instead of initials. */
    saved?: boolean;
  } = $props();

  let failed = $state(false);
  /** Web: the kept chat list is drawn before the engine has loaded, so its first photo
   * requests can fail; try again a few times instead of keeping the initials for good. */
  let attempt = $state(0);
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  /** The photo is on screen: no coloured backdrop behind it any more (it showed as a ring
   * around round photos with transparent corners). */
  let loaded = $state(false);
  const src = $derived.by(() => {
    if (failed) return null;
    const url = mediaUrl(mxc, size);
    return url && attempt ? `${url}&try=${attempt}` : url;
  });

  function onError() {
    failed = true;
    if (attempt >= 4) return;
    retryTimer = setTimeout(() => {
      attempt++;
      failed = false;
    }, [1500, 4000, 10000, 30000][attempt]);
  }

  // Stable per-name hue so fallbacks are colourful but consistent.
  const hue = $derived([...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));

  /** The lightest `l` (%) up to `most` where white letters stay readable (3:1): yellow and green
   *  are far brighter to the eye than blue at the same lightness. */
  function readable(h: number, s: number, most: number): number {
    for (let l = most; l > 25; l--) {
      const channel = (n: number) => {
        const k = (n + (h % 360) / 30) % 12;
        const v = l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      };
      if (0.2126 * channel(0) + 0.7152 * channel(8) + 0.0722 * channel(4) <= 0.3) return l;
    }
    return 25;
  }

  // (Derived: only when it really changes, not each time the row it comes from is replaced; the
  // photo wouldn't load again, and count as not loaded.)
  const photo = $derived(mxc);
  $effect(() => {
    void photo; // retry when the avatar changes
    failed = false;
    loaded = false;
    attempt = 0;
    return () => clearTimeout(retryTimer);
  });
</script>

<div
  class="avatar"
  class:square
  class:saved
  class:loaded={loaded && !!src}
  style:width="{size}px"
  style:height="{size}px"
  style:font-size="{size * 0.4}px"
  style:--from="hsl({hue} 70% {readable(hue, 70, 58)}%)"
  style:--to="hsl({hue + 40} 75% {readable(hue + 40, 75, 52)}%)"
>
  <!-- Initials until the photo is there (slow or unreachable: they stay), the photo over them. -->
  {#if !(loaded && src)}
    <span class="fallback" class:waiting={!!src}>
      {#if saved}<Bookmark size={size * 0.46} fill="currentColor" />{:else}{initials(name)}{/if}
    </span>
  {/if}
  {#if src}
    <img {src} alt="" loading="lazy" decoding="async" onload={() => (loaded = true)} onerror={onError} />
  {/if}
</div>

<style>
  .avatar.saved {
    background: var(--accent);
    color: #fff;
  }
  .avatar.square,
  .avatar.square img {
    border-radius: 28%;
  }
  .avatar {
    flex: none;
    border-radius: 50%;
    overflow: hidden;
    display: grid;
    place-items: center;
    font-weight: 600;
    color: white;
    background: linear-gradient(135deg, var(--from), var(--to));
    user-select: none;
  }
  .avatar.loaded {
    background: none;
  }
  .fallback,
  img {
    grid-area: 1 / 1;
  }
  .fallback {
    display: grid;
    place-items: center;
  }
  /* A photo that comes at once doesn't flash letters first. */
  .fallback.waiting {
    animation: appear 0.15s 0.25s both;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
