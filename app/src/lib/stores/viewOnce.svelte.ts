// View-once photos/videos we already opened (synced between our devices by the core).
import { hasBackend, openViewOnce, viewedOnce } from "$lib/backend";

class ViewOnce {
  opened = $state(new Set<string>());
  #loaded = false;

  async load() {
    if (!hasBackend || this.#loaded) return;
    this.#loaded = true;
    const ids = await viewedOnce().catch(() => []);
    this.opened = new Set([...this.opened, ...ids]);
  }

  /** It's on screen (not just tapped: one that can't load stays unopened): mark it opened,
   * then tell the core. */
  open(roomId: string, eventId: string) {
    if (this.opened.has(eventId)) return;
    this.opened = new Set([...this.opened, eventId]);
    void openViewOnce(roomId, eventId).catch((e) => console.warn("view once", e));
  }
}

export const viewOnce = new ViewOnce();
