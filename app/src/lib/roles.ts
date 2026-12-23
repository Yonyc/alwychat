import type { MemberInfo } from "$lib/backend";
import { tr } from "$lib/i18n/index.svelte";
// Matrix power levels as named roles (Element's names).

export const ROLES = [
  { power: 100, label: tr("Admin") },
  { power: 50, label: tr("Moderator") },
  { power: 0, label: tr("Member") },
] as const;

export function roleName(power: number): string {
  if (power >= 150) return tr("Owner");
  if (power === 100) return tr("Admin");
  if (power === 50) return tr("Moderator");
  if (power === 0) return tr("Member");
  return tr("Custom ({power})", { power: power });
}

/** The permissions page, in display order: key → label (keys from `RoomDetails.levels`). */
export const PERMISSION_LABELS: [string, string][] = [
  ["events_default", tr("Send messages")],
  ["invite", tr("Invite people")],
  ["m.room.pinned_events", tr("Pin messages")],
  ["org.matrix.msc3401.call.member", tr("Join calls")],
  ["redact", tr("Delete others' messages")],
  ["kick", tr("Remove people")],
  ["ban", tr("Ban people")],
  ["m.room.name", tr("Change the name")],
  ["m.room.avatar", tr("Change the photo")],
  ["m.room.topic", tr("Change the topic")],
  ["m.space.child", tr("Add or remove chats")],
  ["m.room.join_rules", tr("Change who can join")],
  ["m.room.history_visibility", tr("Change who can read history")],
  ["m.room.encryption", tr("Turn on encryption")],
  ["m.room.power_levels", tr("Change roles and permissions")],
  ["state_default", tr("Change the theme, nicknames and other settings")],
  // Matrix's `users_default`: the level of everybody who has no role of their own, people
  // already here included (not only those who join later).
  ["users_default", tr("Role of everyone without a role")],
];

/** Can someone at `power` do what needs `key`? */
export const can = (levels: Record<string, number>, power: number, key: string) => power >= (levels[key] ?? 50);

/** Whether nobody could run the chat any more without us: we're above everyone else in it. */
export function onlyAdmin(members: MemberInfo[]): boolean {
  const here = members.filter((m) => m.membership === "join");
  const me = here.find((m) => m.is_me);
  const others = here.filter((m) => !m.is_me);
  // An owner (150+) can leave it to an admin (100).
  return !!me && me.power > 0 && others.length > 0 && others.every((m) => m.power < Math.min(me.power, 100));
}
