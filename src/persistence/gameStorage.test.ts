import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import {
  SAVE_VERSION,
  saveGame,
  loadGame,
  clearGame,
  type SavedGame,
} from "./gameStorage.ts"
import type { Team } from "../types.ts"

const STORAGE_KEY = "salad-bowl:game"

const teamA: Team = { id: "team-a", name: "Red Team", players: 2 }
const teamB: Team = { id: "team-b", name: "Blue Team", players: 2 }

// A fully valid saved game to mutate per test.
function buildSavedGame(overrides: Partial<SavedGame> = {}): SavedGame {
  return {
    version: SAVE_VERSION,
    config: {
      totalPlayers: 4,
      teams: [teamA, teamB],
      timerSeconds: 30,
      wordsPerPlayer: 5,
      shuffleTeamOrder: false,
      hideWordsDuringEntry: false,
      generateAllWords: false,
      collectWordsFromPhones: false,
      limitWordsPerPhone: true,
      useCustomRoomCode: false,
      customRoomCode: "",
    },
    teams: [teamA, teamB],
    round: 1,
    turn: 0,
    playerUp: [0, 0],
    bowl: ["Banana", "Cherry"],
    currentWord: "Apple",
    wonWords: { "team-a": ["Grape"], onTurn: ["Fruit"] },
    scores: [
      { id: "team-a", name: "Red Team", rounds: [1] },
      { id: "team-b", name: "Blue Team", rounds: [0] },
    ],
    turnEnded: false,
    roundJustEnded: false,
    sourceWords: ["Apple", "Banana", "Cherry"],
    ...overrides,
  }
}

function expectClearedSlot() {
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
}

describe("gameStorage", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe("round trip", () => {
    it("saves and loads the same game back", () => {
      const game = buildSavedGame()
      saveGame(game)
      expect(loadGame()).toEqual(game)
    })

    it("keeps player names (SB-107)", () => {
      const named = { ...teamA, playerNames: ["Ana", ""] }
      const game = buildSavedGame({ teams: [named, teamB], config: { ...buildSavedGame().config, teams: [named, teamB] } })
      saveGame(game)
      expect(loadGame()?.teams[0].playerNames).toEqual(["Ana", ""])
    })

    it("round-trips a null currentWord as null (the undefined boundary is GameplayScreen’s)", () => {
      saveGame(buildSavedGame({ currentWord: null }))
      expect(loadGame()?.currentWord).toBeNull()
    })
  })

  describe("nothing saved", () => {
    it("returns null when there is no entry", () => {
      expect(loadGame()).toBeNull()
    })

    it("clearGame removes the entry", () => {
      saveGame(buildSavedGame())
      clearGame()
      expect(loadGame()).toBeNull()
    })
  })

  describe("invalid entries", () => {
    it("returns null and clears a corrupt JSON entry", () => {
      localStorage.setItem(STORAGE_KEY, "{ not json")
      expect(loadGame()).toBeNull()
      expectClearedSlot()
    })

    // These intentionally inject invalid shapes, so they work on a loosely
    // typed object and cast back once at the save call — that single cast is
    // the whole point of the suite.
    function expectRejected(mutate: (game: Record<string, unknown>) => void) {
      const game = { ...buildSavedGame() } as Record<string, unknown>
      mutate(game)
      saveGame(game as SavedGame)
      expect(loadGame()).toBeNull()
      expectClearedSlot()
    }

    it("rejects a different version", () => {
      expectRejected((game) => { game.version = "2000-01-01-old" })
    })

    it("rejects a save from before dated versions", () => {
      expectRejected((game) => { game.version = 2 })
    })

    it("rejects an empty teams array", () => {
      expectRejected((game) => { game.teams = [] })
    })

    it("rejects a team missing a field", () => {
      expectRejected((game) => { game.teams = [{ id: "team-a", name: "Red" }, teamB] })
    })

    it("rejects player names that aren't strings", () => {
      expectRejected((game) => { game.teams = [{ id: "team-a", name: "Red", players: 2, playerNames: ["Ana", 3] }, teamB] })
    })

    it("rejects a round that is not 1, 2, or 3", () => {
      expectRejected((game) => { game.round = 4 })
    })

    it("rejects a turn out of range", () => {
      expectRejected((game) => { game.turn = 2 }) // === teams.length
      expectRejected((game) => { game.turn = -1 })
    })

    it("rejects a non-integer turn", () => {
      expectRejected((game) => { game.turn = 0.5 })
    })

    it("rejects a bowl that is not a string array", () => {
      expectRejected((game) => { game.bowl = [42] })
    })

    it("rejects sourceWords that is not a string array", () => {
      expectRejected((game) => { game.sourceWords = [{}] })
    })

    it("rejects wonWords with a non-array value", () => {
      expectRejected((game) => { game.wonWords = { "team-a": "not-an-array" } })
    })

    it("rejects a scores entry missing its rounds array", () => {
      expectRejected((game) => { game.scores = [{ id: "team-a", name: "Red" }] })
    })

    it("rejects a playerUp that doesn't match the teams", () => {
      expectRejected((game) => { delete game.playerUp })
      expectRejected((game) => { game.playerUp = [0] })
      expectRejected((game) => { game.playerUp = [0, -1] })
      expectRejected((game) => { game.playerUp = [0, 1.5] })
    })

    it("rejects non-boolean turnEnded / roundJustEnded", () => {
      expectRejected((game) => { game.turnEnded = "yes" })
      expectRejected((game) => { game.roundJustEnded = 0 })
    })

    it("rejects a currentWord that is neither a string nor null", () => {
      expectRejected((game) => { game.currentWord = 42 })
    })

    it("rejects a config missing a field", () => {
      expectRejected((game) => { game.config = { timerSeconds: 30 } })
    })
  })

  describe("inconsistent entries", () => {
    function expectRejected(overrides: Partial<SavedGame>) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(buildSavedGame(overrides)))
      expect(loadGame()).toBeNull()
      expectClearedSlot()
    }

    it("rejects a bowl word that is not in sourceWords", () => {
      expectRejected({ bowl: ["Banana", "Durian"] })
    })

    it("rejects a currentWord that is not in sourceWords", () => {
      expectRejected({ currentWord: "Durian" })
    })

    it("rejects more words in play than the source holds", () => {
      expectRejected({ bowl: ["Apple", "Banana", "Cherry"], currentWord: "Apple" })
    })

    it("rejects scores for a different number of teams", () => {
      expectRejected({ scores: [{ id: "team-a", name: "Red Team", rounds: [1] }] })
    })

    it("rejects a score entry whose id matches no team", () => {
      expectRejected({
        scores: [
          { id: "team-a", name: "Red Team", rounds: [1] },
          { id: "team-z", name: "Ghost Team", rounds: [0] },
        ],
      })
    })

    it("accepts an empty bowl with a null currentWord (end of a round)", () => {
      const game = buildSavedGame({ bowl: [], currentWord: null })
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game))
      expect(loadGame()).toEqual(game)
    })
  })

  describe("storage that throws", () => {
    it("saveGame swallows a setItem throw", () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("denied")
      })
      expect(() => saveGame(buildSavedGame())).not.toThrow()
    })

    it("clearGame swallows a removeItem throw", () => {
      vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
        throw new Error("denied")
      })
      expect(() => clearGame()).not.toThrow()
    })

    it("loadGame returns null when getItem throws", () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("denied")
      })
      expect(loadGame()).toBeNull()
    })
  })
})

// Every field a save holds, with its type, as `path: type` lines, like
// `config.teams[].name: string`. Arrays list their first item's fields
// under `[]`. Objects whose keys are data rather than field names (team
// ids in wonWords) list their first value under `*`.
function listSavedFields(value: unknown, path = ""): string[] {
  if (value === null) return [`${path}: null`]
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${path}[]: empty`]
    return listSavedFields(value[0], `${path}[]`)
  }
  if (typeof value === "object") {
    const entries = Object.entries(value)
    if (keyedByData.has(path)) {
      return listSavedFields(entries[0][1], `${path}.*`)
    }
    return entries
      .flatMap(([key, child]) => listSavedFields(child, path === "" ? key : `${path}.${key}`))
      .sort()
  }
  return [`${path}: ${typeof value}`]
}

const keyedByData = new Set(["wonWords"])

describe("SAVE_VERSION", () => {
  // TypeScript makes buildSavedGame list every saved field, so a new or
  // changed field shows up here. When this fails: change SAVE_VERSION (see
  // gameStorage.ts), then update both the version and the fields below.
  it("changes whenever the saved fields change", () => {
    expect(
      { version: SAVE_VERSION, fields: listSavedFields(buildSavedGame()) },
      "The saved fields changed: change SAVE_VERSION, then update this test",
    ).toEqual({
      version: "2026-12-26-player-names",
      fields: [
        "bowl[]: string",
        "config.collectWordsFromPhones: boolean",
        "config.customRoomCode: string",
        "config.generateAllWords: boolean",
        "config.hideWordsDuringEntry: boolean",
        "config.limitWordsPerPhone: boolean",
        "config.shuffleTeamOrder: boolean",
        "config.teams[].id: string",
        "config.teams[].name: string",
        "config.teams[].players: number",
        "config.timerSeconds: number",
        "config.totalPlayers: number",
        "config.useCustomRoomCode: boolean",
        "config.wordsPerPlayer: number",
        "currentWord: string",
        "playerUp[]: number",
        "round: number",
        "roundJustEnded: boolean",
        "scores[].id: string",
        "scores[].name: string",
        "scores[].rounds[]: number",
        "sourceWords[]: string",
        "teams[].id: string",
        "teams[].name: string",
        "teams[].players: number",
        "turn: number",
        "turnEnded: boolean",
        "version: string",
        "wonWords.*[]: string",
      ],
    })
  })
})
