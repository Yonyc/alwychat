// The app's right-click menu (computers): any component opens it at the pointer with a list of
// items; `ContextMenu.svelte` (in ChatsScreen) draws it, and also forwards messages and shows a
// short message after an action ("Saved to …", "Copied").

import { inBody } from "$lib/layout";
import type { Component } from "svelte";
import { friendlyError } from "$lib/errors";
import { tr } from "$lib/i18n/index.svelte";

export interface MenuItem {
  label: string;
  // Lucide icons (any props).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  icon?: Component<any>;
  /** May return a message to show briefly. */
  run: () => unknown;
  danger?: boolean;
}
/** "-" = a separator; "", false, null, undefined are left out (`cond && item`). */
export type MenuEntry = MenuItem | "-" | "" | false | null | undefined;

class ContextMenu {
  open = $state<{ x: number; y: number; title?: string; items: (MenuItem | "-")[] } | null>(null);
  /** A short message, with something to tap ("Undo") or not. Drawn by Overlays.svelte. */
  toast = $state<{ message: string; action?: { label: string; run: () => unknown } } | null>(null);
  #toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** Messages to forward (opens the chat picker). */
  forwarding = $state<{ roomId: string; eventIds: string[] } | null>(null);

  /** Someone to report (opens the question), and the chat they were met in, if any. */
  reporting = $state<{ userId: string; name: string; roomId: string | null } | null>(null);

  show(event: MouseEvent, entries: MenuEntry[], title?: string) {
    event.preventDefault();
    event.stopPropagation();
    const items: (MenuItem | "-")[] = [];
    for (const e of entries) {
      if (!e) continue;
      if (e === "-" && (!items.length || items[items.length - 1] === "-")) continue;
      items.push(e);
    }
    while (items[items.length - 1] === "-") items.pop();
    if (!items.length) return;
    const at = inBody(event);
    this.open = { x: at.x, y: at.y, title, items };
  }

  /** From a button (⋯): the menu opens under it. */
  showUnder(event: MouseEvent, entries: MenuEntry[], title?: string) {
    const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.show(new MouseEvent("click", { clientX: r.left, clientY: r.bottom + 4 }), entries, title);
  }

  close() {
    this.open = null;
  }

  async run(item: MenuItem) {
    this.open = null;
    try {
      const result = await item.run();
      if (typeof result === "string" && result) this.flash(result);
    } catch (e) {
      this.flash(tr("Something went wrong: {e}", { e: friendlyError(e) }));
    }
  }

  flash(message: string, action?: { label: string; run: () => unknown }) {
    clearTimeout(this.#toastTimer);
    this.toast = { message, action };
    this.#toastTimer = setTimeout(() => (this.toast = null), action ? 7000 : 4000);
  }

  dismissToast() {
    clearTimeout(this.#toastTimer);
    this.toast = null;
  }

  forward(roomId: string, eventIds: string[]) {
    this.forwarding = { roomId, eventIds };
  }

  async copy(text: string) {
    await navigator.clipboard.writeText(text);
    return tr("Copied");
  }
}

export const contextMenu = new ContextMenu();
