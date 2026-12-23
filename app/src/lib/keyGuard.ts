// Keys for one screen only (the app lock, a call ringing over everything): while one is up, no
// key press or paste reaches the app behind it, wherever the cursor was, including its
// window-wide shortcuts (push to talk, Escape, a PIN pad in the settings).

interface Holder {
  node: () => HTMLElement | null | undefined;
  onKey?: (e: KeyboardEvent) => void;
  level: number;
}
const holders: Holder[] = [];

/** Take every key until the returned cleanup runs (use as an `$effect` return). The highest
 * `level` (what's drawn on top), then the last to ask, gets them. `node`: the screen, whose own
 * buttons keep working (Tab, Enter, Space). */
export function takeKeys(node: Holder["node"], onKey?: Holder["onKey"], level = 0): () => void {
  const holder: Holder = { node, onKey, level };
  holders.push(holder);
  return () => {
    const i = holders.indexOf(holder);
    if (i >= 0) holders.splice(i, 1);
  };
}

function guard(e: Event) {
  if (!holders.length) return;
  const top = holders.reduce((a, b) => (b.level >= a.level ? b : a));
  const node = top.node();
  const inside = !!node?.contains(e.target as Node);
  if (e instanceof KeyboardEvent && e.key === "Tab") {
    // Inside: the screen's own focusTrap keeps it there. Elsewhere: into the screen.
    if (inside) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === "keydown") node?.focus({ preventScroll: true });
    return;
  }
  e.stopImmediatePropagation();
  if (e instanceof KeyboardEvent) {
    if (e.type === "keydown") top.onKey?.(e);
    // Nothing behind may take it as text or a button press. Shortcuts of the system or the
    // window (with Ctrl, Alt…, F keys) stay.
    const plain = !e.ctrlKey && !e.altKey && !e.metaKey && (e.key.length === 1 || /^(Enter|Backspace|Delete)$/.test(e.key));
    if (!inside && plain) e.preventDefault();
  } else if (!inside) e.preventDefault();
}

// Capturing on the window: before anything else in the page. Letting go of a key still goes
// through, so a push-to-talk key held as the screen came up doesn't leave the microphone open.
if (typeof window !== "undefined")
  for (const type of ["keydown", "keypress", "beforeinput", "paste", "cut"] as const)
    window.addEventListener(type, guard, { capture: true });
