import { beforeEach, describe, expect, it, vi } from "vitest"
import { clearEntry, loadEntry, saveEntry, type SavedEntry } from "./entryStorage.ts"
import { SAVE_VERSION } from "./gameStorage.ts"

const key = "salad-bowl:entry"

const entry: SavedEntry = {
  config: {
    totalPlayers: 4,
    teams: [
      { id: "team-1", name: "Team 1", players: 2 },
      { id: "team-2", name: "Team 2", players: 2 },
    ],
    timerSeconds: 60,
    wordsPerPlayer: 5,
    shuffleTeamOrder: true,
    hideWordsDuringEntry: true,
    generateAllWords: false,
    collectWordsFromPhones: false,
    limitWordsPerPhone: true,
    useCustomRoomCode: false,
    customRoomCode: "",
  },
  words: ["Banana", "Cherry", "Apple"],
  turnWords: ["Apple"],
}

beforeEach(() => {
  localStorage.clear()
})

describe("entryStorage", () => {
  it("loads what was saved", () => {
    saveEntry(entry)

    expect(loadEntry()).toEqual(entry)
  })

  it("loads nothing once cleared", () => {
    saveEntry(entry)
    clearEntry()

    expect(loadEntry()).toBeNull()
  })

  it("drops a save from more than 12 hours ago", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      saveEntry(entry)
      vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000)

      expect(loadEntry()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("drops a save from an older version", () => {
    localStorage.setItem(key, JSON.stringify({ ...entry, version: "2026-01-01-old" }))

    expect(loadEntry()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it("drops a save whose player's prompts aren't in the bowl", () => {
    localStorage.setItem(key, JSON.stringify({ version: SAVE_VERSION, ...entry, turnWords: ["Durian"] }))

    expect(loadEntry()).toBeNull()
  })

  it("drops a save with prompts that aren't text", () => {
    localStorage.setItem(key, JSON.stringify({ version: SAVE_VERSION, ...entry, words: ["Banana", 7] }))

    expect(loadEntry()).toBeNull()
  })

  it("drops a save that isn't JSON", () => {
    localStorage.setItem(key, "{not json")

    expect(loadEntry()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })
})
