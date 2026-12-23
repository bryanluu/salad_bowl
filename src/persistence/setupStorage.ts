// Saves game setup's settings while setup shows, so a reload there comes
// back to setup with them instead of the defaults. Like the entry and lobby
// saves, it's kept apart from the game save, and cleared once setup is left.
//
// Like gameStorage.ts, every localStorage call is wrapped in try/catch, and
// anything that fails a check is dropped rather than repaired.

import type { GameConfig } from "../types.ts"
import { isConfig, SAVE_VERSION } from "./gameStorage.ts"
import { isRecent } from "./recent.ts"

const STORAGE_KEY = "salad-bowl:setup"

export function saveSetup(config: GameConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: Date.now(), config }))
  } catch {
    // Best-effort: without it, a reload just goes back to the defaults.
  }
}

export function clearSetup(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do: storage is unavailable.
  }
}

export function loadSetup(): GameConfig | null {
  let parsed: unknown
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) return null
    parsed = JSON.parse(raw)
  } catch {
    clearSetup()
    return null
  }
  const setup = (parsed ?? {}) as Record<string, unknown>
  // Settings from days ago aren't a reload: setup starts from the defaults.
  if (setup.version !== SAVE_VERSION || !isRecent(setup.savedAt) || !isConfig(setup.config)) {
    clearSetup()
    return null
  }
  return setup.config
}
