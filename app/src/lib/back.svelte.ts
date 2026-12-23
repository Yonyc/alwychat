// Android back gesture, and Escape on a keyboard: closes the most recently opened layer (viewer, sheet, menu, chat…).
// With nothing open we let go of it, so Android's default runs: on Android 12+ the app moves
// to the background (still alive) instead of being closed.
import { hasBackend, interceptBack, isAndroid, isBubble } from "$lib/backend";

interface Layer {
  close: () => void;
  escape: boolean;
}
const layers: Layer[] = [];
let release: Promise<() => Promise<void>> | null = null;

function sync() {
  // A chat bubble's activity asks the page itself (BubbleActivity: no layer open = fold it).
  if (!hasBackend || !isAndroid || isBubble) return;
  if (layers.length && !release) {
    release = interceptBack(() => layers.at(-1)?.close());
  } else if (!layers.length && release) {
    const done = release;
    release = null;
    void done.then((unregister) => unregister());
  }
}

/** Register an open layer; `close` runs on back. Returns the cleanup (use as an $effect return).
 * The effect must depend only on whether the layer is OPEN (a `$derived` boolean), not on an
 * object that changes while it is: re-registering puts it above layers opened since.
 * `escape: false`: Escape leaves it alone (the open chat itself on a computer). */
export function onBack(close: () => void, options: { escape?: boolean } = {}): () => void {
  const layer: Layer = { close, escape: options.escape ?? true };
  layers.push(layer);
  sync();
  return () => {
    const i = layers.lastIndexOf(layer);
    if (i >= 0) layers.splice(i, 1);
    sync();
  };
}

/** What back would close now (EdgeBack.svelte, the iPhone's swipe). */
export function topLayer(): Readonly<Layer> | undefined {
  return layers.at(-1);
}

// Escape = back, for whatever a field or component didn't use it for (they preventDefault).
if (typeof window !== "undefined")
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
    const top = layers.at(-1);
    if (!top?.escape) return;
    e.preventDefault();
    top.close();
  });

if (isBubble)
  (globalThis as { __alwyBack?: () => boolean }).__alwyBack = () => {
    const top = layers.at(-1);
    top?.close();
    return !!top;
  };
