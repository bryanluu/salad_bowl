import { beforeEach, describe, expect, it, vi } from "vitest"
import { clearLobby, loadLobby, saveLobby, type SavedLobby } from "./lobbyStorage.ts"
import { SAVE_VERSION } from "./gameStorage.ts"

const key = "salad-bowl:lobby"

const lobby: SavedLobby = {
  room: { code: "ABCD", hostToken: "secret" },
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
    collectWordsFromPhones: true,
    limitWordsPerPhone: true,
    useCustomRoomCode: false,
    customRoomCode: "",
  },
}

beforeEach(() => {
  localStorage.clear()
})

describe("lobbyStorage", () => {
  it("loads what was saved", () => {
    saveLobby(lobby)

    expect(loadLobby()).toEqual(lobby)
  })

  it("loads nothing once cleared", () => {
    saveLobby(lobby)
    clearLobby()

    expect(loadLobby()).toBeNull()
  })

  it("drops a save from more than 12 hours ago", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      saveLobby(lobby)
      vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000)

      expect(loadLobby()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("drops a save from an older version", () => {
    localStorage.setItem(key, JSON.stringify({ ...lobby, version: "2026-01-01-old" }))

    expect(loadLobby()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it("drops a save without a host token", () => {
    localStorage.setItem(key, JSON.stringify({ version: SAVE_VERSION, ...lobby, room: { code: "ABCD" } }))

    expect(loadLobby()).toBeNull()
  })

  it("drops a save that isn't JSON", () => {
    localStorage.setItem(key, "{not json")

    expect(loadLobby()).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })
})
