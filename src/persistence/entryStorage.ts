// Saves prompt entry on one device, so a reload doesn't lose every prompt
// typed so far: until the game starts, they live nowhere else. (With a room,
// the prompts are on the server, and lobbyStorage.ts keeps the room.) Kept
// apart from the game save, which entry mustn't replace: an older game can
// still be resumed after this one is abandoned.
//
// Like gameStorage.ts, every localStorage call is wrapped in try/catch, and
// anything that fails a check is dropped rather than repaired.

import type { GameConfig, Word } from "../types.ts"
import { isConfig, SAVE_VERSION } from "./gameStorage.ts"
import { isRecent } from "./recent.ts"

const STORAGE_KEY = "salad-bowl:entry"

export type SavedEntry = {
  config: GameConfig
  // Every prompt in the bowl so far.
  words: Word[]
  // With hiding on, the prompts of the player holding the device: the only
  // ones they see. Empty when hiding is off.
  turnWords: Word[]
}

function isWordList(value: unknown): value is Word[] {
  return Array.isArray(value) && value.every((word) => typeof word === "string")
}

function isSavedEntry(value: unknown): value is SavedEntry & { version: string } {
  if (typeof value !== "object" || value === null) return false
  const entry = value as Record<string, unknown>
  if (entry.version !== SAVE_VERSION) return false
  // Prompts typed days ago aren't a reload: the app opens fresh.
  if (!isRecent(entry.savedAt)) return false
  if (!isConfig(entry.config)) return false
  if (!isWordList(entry.words) || !isWordList(entry.turnWords)) return false
  // The player's prompts are in the bowl too.
  return entry.turnWords.every((word) => (entry.words as Word[]).includes(word))
}

export function saveEntry(entry: SavedEntry): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), ...entry }))
  } catch {
    // Best-effort: without it, a reload just loses the prompts.
  }
}

export function clearEntry(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do: storage is unavailable.
  }
}

export function loadEntry(): SavedEntry | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
  if (raw === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    clearEntry()
    return null
  }
  if (!isSavedEntry(parsed)) {
    clearEntry()
    return null
  }
  return { config: parsed.config, words: parsed.words, turnWords: parsed.turnWords }
}
