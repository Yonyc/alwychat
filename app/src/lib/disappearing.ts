import type { ChatStyle } from "$lib/backend";

type Timers = Pick<ChatStyle, "disappearing" | "disappearing_past">;

/** When a message sent at `sentAt` disappears (ms), or null: it stays. By the timer in force when it
 *  was sent, even if it was changed or turned off since (the core deletes ours by the same rule,
 *  `Timers::vanishes_at` in disappearing.rs). */
export function vanishesAt(style: Timers | null | undefined, sentAt: number): number | null {
  const now = style?.disappearing;
  if (now && sentAt >= now.since) return sentAt + now.timer_ms;
  const past = style?.disappearing_past?.findLast((p) => sentAt >= p.since && sentAt < p.until);
  return past ? sentAt + past.timer_ms : null;
}

/** Whether any message here can disappear. */
export const hasTimer = (style: Timers | null | undefined) => !!style?.disappearing || !!style?.disappearing_past?.length;

/** The timers right after changing it to `ms` (null: off), shown until the core's copy comes back. */
export function changedTimer(style: Timers, ms: number | null, now = Date.now()): Timers {
  const past = [...(style.disappearing_past ?? [])];
  if (style.disappearing) past.push({ ...style.disappearing, until: now });
  return { disappearing: ms ? { timer_ms: ms, since: now } : null, disappearing_past: past };
}
