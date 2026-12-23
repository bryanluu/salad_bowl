// How long a reload, or reopening the app, goes straight back to where it
// was (setup, prompt entry, the lobby, a curtain, the final scores). Past
// this, it's a new occasion: the start screen shows instead, and an
// unfinished game is still offered through Resume. Long enough for a party,
// short enough that next week opens fresh.
export const RESTORE_WITHIN_MS = 12 * 60 * 60 * 1000

// True for a time (ms since the epoch) within the window. A time in the
// future means a changed clock, so it counts as stale rather than forever
// fresh.
export function isRecent(at: unknown, now = Date.now()): boolean {
  return typeof at === "number" && at <= now && now - at < RESTORE_WITHIN_MS
}
