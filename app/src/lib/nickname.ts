// Someone's name in the open chat: the nickname it gave them, if any (chat settings → Nicknames).
import { chat } from "$lib/stores/chat.svelte";

export const nameInChat = (userId: string | null | undefined, name: string): string =>
  (userId && chat.style?.nicknames[userId]) || name;
