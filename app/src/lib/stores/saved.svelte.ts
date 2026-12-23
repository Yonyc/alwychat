// Our "Saved messages" chat: a chat with only ourselves, found through account data.
import { isBubble, openSavedMessages, savedMessagesId } from "$lib/backend";
import { peek, remember } from "$lib/cache";
import { tr } from "$lib/i18n/index.svelte";
import { connection } from "./connection.svelte";

class SavedStore {
  id = $state<string | null>(null);
  /** Kept per account: offline, the chat would lose its bookmark and its name otherwise. */
  #key = "saved:";

  start(userId: string) {
    this.#key = `saved:${userId}`;
    this.id = peek<string>(this.#key, true) ?? null;
    void this.#load();
  }

  async #load(attempt = 0) {
    try {
      const id = await savedMessagesId();
      // "None" while the server can't be reached only means nobody answered.
      if (id || connection.status === "online") this.id = remember(this.#key, id, true);
      if (this.id) return;
    } catch (e) {
      console.warn("saved messages unavailable", e);
    }
    // (A chat bubble doesn't follow the connection: it asks once.)
    if (!isBubble && connection.status !== "online" && attempt < 20) setTimeout(() => void this.#load(attempt + 1), 15_000);
  }

  is(roomId: string | null | undefined) {
    return !!roomId && roomId === this.id;
  }

  /** A chat's name as shown. The core names this one in English: in the app's language, until
   *  someone gives it another name. */
  title(roomId: string, name: string) {
    return name === "Saved messages" && this.is(roomId) ? tr("Saved messages") : name;
  }

  /** Its room ID, creating the chat the first time. */
  async open() {
    this.id = remember(this.#key, await openSavedMessages(), true);
    return this.id;
  }
}

export const saved = new SavedStore();
