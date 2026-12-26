// Debug mode (SB-86): a log of what happens on this device, for playtests
// and bug hunts. Behind the `debug` flag; with it off, record() returns at
// once and nothing is kept or stored.
//
// The log holds enough to replay a game: everything random as it happens
// (team order, the bowl, each prompt drawn), the time left on each action,
// and a copy of the game save at every checkpoint. See src/debug/report.ts
// for reading it, and src/debug/install.ts for the console's saladBowlDebug.
//
// Recording must never change the game: it never throws, and it writes to
// storage only after a quiet moment (or when the page hides), so a turn's
// swipes don't wait on it.

import { flags } from "../flags.ts"

export type DebugEntry = {
  // Numbers every entry, across reloads: restore(n) and the timeline use it.
  n: number
  // When, in milliseconds since 1970 (Date.now()).
  t: number
  type: string
  [detail: string]: unknown
}

export const STORAGE_KEY = "salad-bowl:debug-log"
// The number of the last entry taken off the device (downloaded or copied).
export const SAVED_KEY = "salad-bowl:debug-log-saved"
// The last ten games are kept, in case a download is forgotten: about
// 50 to 100 KB a game, with its checkpoints' saves.
export const GAMES_KEPT = 10
// And never more entries than this, whatever the games (a game is about
// 300 to 500).
export const MAX_ENTRIES = 8000
// Writes wait for this long without a new entry...
const QUIET_MS = 2000
// ...but no longer than this after the first unsaved one.
const MAX_WAIT_MS = 15000

let entries: DebugEntry[] | null = null
let nextN = 0
let quietTimer: ReturnType<typeof setTimeout> | undefined
let unsavedSince: number | undefined
// Entries recorded so far in this task. React's StrictMode runs each effect
// twice in development, in one go: a second identical entry in the same
// task is that, not a second event (two taps can't share a task).
let thisTask: Set<string> | undefined
// Told of each entry as it's recorded (see onRecord).
const listeners = new Set<(entry: DebugEntry) => void>()

export function isRecording(): boolean {
  return flags.debug
}

// The log, read from storage the first time it's needed.
function loaded(): DebugEntry[] {
  if (entries) return entries
  entries = []
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]")
    if (Array.isArray(parsed)) entries = parsed.filter(isEntry)
  } catch {
    // Unreadable: start a new log, which replaces it on the next write.
  }
  nextN = entries.length > 0 ? entries[entries.length - 1].n + 1 : 0
  return entries
}

export function isEntry(value: unknown): value is DebugEntry {
  if (typeof value !== "object" || value === null) return false
  const { n, t, type } = value as Record<string, unknown>
  return typeof n === "number" && typeof t === "number" && typeof type === "string"
}

// Records an event, like record("win", { word, timeLeft }). Does nothing
// without the debug flag, and never throws.
export function record(type: string, details: Record<string, unknown> = {}): void {
  if (!flags.debug) return
  try {
    const key = JSON.stringify([type, details])
    if (thisTask?.has(key)) return
    if (!thisTask) {
      thisTask = new Set()
      queueMicrotask(() => { thisTask = undefined })
    }
    thisTask.add(key)

    const log = loaded()
    const t = Date.now()
    const entry: DebugEntry = { ...details, n: nextN++, t, type }
    log.push(entry)
    trim(log)
    scheduleSave(t)
    for (const listener of listeners) {
      try {
        listener(entry)
      } catch {
        // A listener's failure mustn't stop the others, or the game.
      }
    }
  } catch {
    // Recording is best-effort: the game carries on without it.
  }
}

// Calls listener with each entry as it's recorded, after it's in the log,
// as playtest reports do (SB-118). Returns a function that stops it.
export function onRecord(listener: (entry: DebugEntry) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// An entry's details: everything but its number, time and type.
export function detailsOf(entry: DebugEntry): Record<string, unknown> {
  const details: Record<string, unknown> = { ...entry }
  delete details.n
  delete details.t
  delete details.type
  return details
}

// Keeps the last GAMES_KEPT games (from each "game-start" on, with whatever
// came before the oldest kept one dropped), and at most MAX_ENTRIES.
function trim(log: DebugEntry[]) {
  const starts = log.flatMap((entry, index) => (entry.type === "game-start" && !entry.resumed ? [index] : []))
  const keepFrom = Math.max(
    starts.length > GAMES_KEPT ? starts[starts.length - GAMES_KEPT] : 0,
    log.length - MAX_ENTRIES,
  )
  if (keepFrom > 0) log.splice(0, keepFrom)
}

function scheduleSave(now: number) {
  unsavedSince ??= now
  if (quietTimer !== undefined) clearTimeout(quietTimer)
  const wait = Math.max(0, Math.min(QUIET_MS, unsavedSince + MAX_WAIT_MS - now))
  quietTimer = setTimeout(saveNow, wait)
}

// Writes the log to storage now: after a quiet moment, and when the page
// hides or closes. Over quota, the older half goes and it tries once more.
export function saveNow(): void {
  if (quietTimer !== undefined) clearTimeout(quietTimer)
  quietTimer = undefined
  unsavedSince = undefined
  if (!entries) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    try {
      entries.splice(0, Math.floor(entries.length / 2))
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
    } catch {
      // Storage is off or full: the log lives on in memory until a reload.
    }
  }
}

// The whole log, oldest first.
export function readLog(): readonly DebugEntry[] {
  return [...loaded()]
}

export function clearLog(): void {
  if (quietTimer !== undefined) clearTimeout(quietTimer)
  quietTimer = undefined
  unsavedSince = undefined
  entries = []
  try {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(SAVED_KEY)
  } catch {
    // Nothing to clear.
  }
}

// Notes that the log so far has been downloaded or copied.
export function markSaved(): void {
  const log = loaded()
  try {
    if (log.length > 0) localStorage.setItem(SAVED_KEY, String(log[log.length - 1].n))
  } catch {
    // Without it, the flags page counts these games as not downloaded.
  }
}

// How many games started since the log was last downloaded or copied: the
// ones only this device has.
export function gamesSinceSaved(): number {
  let savedThrough = -1
  try {
    savedThrough = Number(localStorage.getItem(SAVED_KEY) ?? -1)
  } catch {
    // Count them all.
  }
  return loaded().filter((entry) => entry.type === "game-start" && !entry.resumed && entry.n > savedThrough).length
}

// Tests: forget what's in memory, so the next read comes from storage.
export function forgetLoadedLog(): void {
  if (quietTimer !== undefined) clearTimeout(quietTimer)
  quietTimer = undefined
  unsavedSince = undefined
  entries = null
  nextN = 0
  thisTask = undefined
}
