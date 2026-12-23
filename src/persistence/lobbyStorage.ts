// Saves the host's lobby, so a reload doesn't lose the room: its host token
// lives nowhere else, and without it the host can't close the room or get
// its prompts. Kept apart from the game save, which a lobby mustn't replace:
// a game in progress can still be resumed after this one is abandoned.
//
// Like gameStorage.ts, every localStorage call is wrapped in try/catch, and
// anything that fails a check is dropped rather than repaired.

import type { GameConfig } from "../types.ts"
import type { RoomCredentials } from "../rooms/roomsApi.ts"
import { isConfig, SAVE_VERSION } from "./gameStorage.ts"
import { isRecent } from "./recent.ts"

const STORAGE_KEY = "salad-bowl:lobby"

export type SavedLobby = {
  room: RoomCredentials
  config: GameConfig
}

function isSavedLobby(value: unknown): value is SavedLobby & { version: string } {
  if (typeof value !== "object" || value === null) return false
  const lobby = value as Record<string, unknown>
  // The config's shape is versioned with the game save's.
  if (lobby.version !== SAVE_VERSION) return false
  // A lobby from days ago isn't a reload, and its room has expired anyway.
  if (!isRecent(lobby.savedAt)) return false
  if (!isConfig(lobby.config)) return false
  const room = (lobby.room ?? {}) as Record<string, unknown>
  return typeof room.code === "string" && typeof room.hostToken === "string"
}

export function saveLobby(lobby: SavedLobby): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), ...lobby }))
  } catch {
    // Best-effort: without it, a reload just loses the room.
  }
}

export function clearLobby(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do: storage is unavailable.
  }
}

export function loadLobby(): SavedLobby | null {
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
    clearLobby()
    return null
  }
  if (!isSavedLobby(parsed)) {
    clearLobby()
    return null
  }
  return { room: { code: parsed.room.code, hostToken: parsed.room.hostToken }, config: parsed.config }
}
