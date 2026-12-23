import { tr } from "$lib/i18n/index.svelte";
import { encryption } from "$lib/stores/encryption.svelte";

/** What signing out here means for the messages: depends on whether another way to read them
 * exists. `risky`: they may be gone for good, worth a look at Security & recovery first. */
export function signOutWarning(): { text: string; risky: boolean } {
  const s = encryption.status;
  if (s?.recovery === "disabled") {
    return {
      risky: true,
      text: tr("You don't have a recovery key. Unless you're also signed in on another device, your encrypted messages will be lost for good."),
    };
  }
  if (s && (!s.device_verified || s.recovery !== "enabled")) {
    return {
      risky: true,
      text: tr("This device doesn't have all your message keys yet. Without your recovery key or another device where you're signed in, your encrypted messages will be lost for good."),
    };
  }
  return {
    risky: false,
    text: tr("Your chats stay on your account. To read your messages again after signing in, you'll need your recovery key or another device where you're signed in. Messages still waiting to be sent are lost."),
  };
}
