import type { Notice } from "$lib/backend";
import { tr } from "$lib/i18n/index.svelte";
import { THEMES } from "$lib/themes";

/** A chat's small centred line ("Sam joined") in the app's language: a whole sentence for each,
 *  the core only says what happened. */
export function noticeText(notice: { text: string } & Partial<Notice>): string {
  const { name = "", mine, value } = notice;
  switch (notice.what) {
    case "joined":
      return tr("{name} joined", { name });
    case "left":
      return tr("{name} left", { name });
    case "invited":
      return tr("{name} was invited", { name });
    case "removed":
      return tr("{name} was removed", { name });
    case "banned":
      return tr("{name} was banned", { name });
    case "renamed":
      return tr("{name} is now {value}", { name, value: value ?? "" });
    case "name_removed":
      return tr("{name} removed their display name", { name });
    case "theme": {
      const theme = THEMES.find((t) => t.id === value)?.name;
      return theme ? tr("{name} changed the theme to {theme}", { name, theme }) : tr("{name} changed the chat theme", { name });
    }
    case "quick_reaction":
      return tr("{name} changed the quick reaction", { name });
    case "nickname":
      return tr("{name} changed a nickname", { name });
    case "disappearing":
      return tr("{name} changed disappearing messages", { name });
    case "dates":
      return tr("{name} changed the chat's dates", { name });
    case "call":
      return mine ? tr("📞 You started a call") : tr("📞 {name} started a call", { name });
    case "missed_call":
      return tr("📞 Missed call from {name}", { name });
    default:
      // Kept from an older version, or newer than this one.
      return notice.text;
  }
}
