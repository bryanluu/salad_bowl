import { beforeEach, describe, expect, it, vi } from "vitest"
import { clearSetup, loadSetup, saveSetup } from "./setupStorage.ts"
import { SAVE_VERSION } from "./gameStorage.ts"
import type { GameConfig } from "../types.ts"

const key = "salad-bowl:setup"

const config: GameConfig = {
  totalPlayers: 6,
  teams: [
    { id: "team-1", name: "Team 1", players: 3 },
    { id: "team-2", name: "Team 2", players: 3 },
  ],
  timerSeconds: 45,
  wordsPerPlayer: 3,
  shuffleTeamOrder: false,
  hideWordsDuringEntry: true,
  generateAllWords: false,
  collectWordsFromPhones: true,
  limitWordsPerPhone: true,
  useCustomRoomCode: false,
  customRoomCode: "",
}

beforeEach(() => {
  localStorage.clear()
})

describe("setupStorage", () => {
  it("loads what was saved", () => {
    saveSetup(config)

    expect(loadSetup()).toEqual(config)
  })

  it("loads nothing once cleared", () => {
    saveSetup(config)
    clearSetup()

    expect(loadSetup()).toBeNull()
  })

  it("drops a save from more than 12 hours ago", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      saveSetup(config)
      vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000)

      expect(loadSetup()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("drops a save from an older version", () => {
    localStorage.setItem(key, JSON.stringify({ version: "2026-01-01-old", config }))

    expect(loadSetup()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it("drops a save with a broken config", () => {
    localStorage.setItem(key, JSON.stringify({ version: SAVE_VERSION, config: { ...config, teams: "two" } }))

    expect(loadSetup()).toBeNull()
  })

  it("drops a save that isn't JSON", () => {
    localStorage.setItem(key, "{not json")

    expect(loadSetup()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })
})
