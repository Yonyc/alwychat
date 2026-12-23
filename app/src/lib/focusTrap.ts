// Keyboard focus for anything that covers the app (pages, sheets, dialogs): focus moves in when
// it opens, Tab stays inside, and goes back where it was when it closes.
import { touchKeyboard } from "$lib/backend";

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/** `use:focusTrap`; `{ trap: false }` = only move the focus in and back (side panels). */
export function focusTrap(node: HTMLElement, options: { trap?: boolean } = {}) {
  const before = document.activeElement as HTMLElement | null;
  if (!node.hasAttribute("tabindex")) node.tabIndex = -1;
  node.style.outline = "none";
  // A field inside with autofocus keeps it. Phones: no focus moves, they'd toggle the keyboard.
  if (!touchKeyboard && !node.contains(before)) node.focus({ preventScroll: true });

  function onKey(e: KeyboardEvent) {
    if (e.key !== "Tab" || options.trap === false) return;
    const all = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent && !el.closest("[inert]"));
    if (!all.length) return e.preventDefault();
    const first = all[0];
    const last = all[all.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === node)) (e.preventDefault(), last.focus());
    else if (!e.shiftKey && at === last) (e.preventDefault(), first.focus());
  }
  node.addEventListener("keydown", onKey);
  return {
    destroy() {
      node.removeEventListener("keydown", onKey);
      const at = document.activeElement;
      if (!touchKeyboard && before?.isConnected && (!at || at === document.body || node.contains(at)))
        before.focus({ preventScroll: true });
    },
  };
}
