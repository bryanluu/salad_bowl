import { describe, expect, it } from "vitest"
import { buildGameReport, lastGameEnded, REPORT_VERSION } from "./gameReport.ts"
import type { DebugEntry } from "./debugLog.ts"

const red = { id: "team-1", name: "Red Team", players: 2, playerNames: ["Ana", ""] }
const blue = { id: "team-2", name: "Blue Team", players: 2 }
const config = {
  totalPlayers: 4, teams: [red, blue], timerSeconds: 30, wordsPerPlayer: 1, shuffleTeamOrder: true,
  hideWordsDuringEntry: true, generateAllWords: false, collectWordsFromPhones: true, limitWordsPerPhone: true,
  useCustomRoomCode: false, customRoomCode: "",
}

// A log, numbered and timed one second apart, from [type, details] pairs.
function log(...events: [string, Record<string, unknown>?][]): DebugEntry[] {
  return events.map(([type, details], n) => ({ ...details, n, t: 1_000_000 + n * 1000, type }))
}

const session: [string, Record<string, unknown>] = ["session", {
  build: "index-abc.js", url: "https://example/?room=ABCD", userAgent: "iPhone", language: "en-CA",
  screen: { width: 390 }, viewport: { width: 390 }, installed: false, touch: 5, flags: { debug: true, players: true },
}]

// A whole game: Blue Team drawn first, one turn each, then round 1 ends.
const game = log(
  session,
  ["setup", { config }],
  ["fetch", { url: "https://api/rooms", error: "TypeError" }],
  ["fetch", { url: "https://api/rooms/ABCD", status: 200 }],
  ["ab-variants", { variants: { players: true } }],
  ["start-from-phones", { words: ["Apple", "Banana", "Cherry"] }],
  ["game-start", { resumed: false, config, teams: [blue, red], bowl: ["Apple", "Banana", "Cherry", "Date"] }],
  ["round-start", { round: 1, team: "Blue Team", player: 3 }],
  ["prompt", { word: "Apple" }],
  ["win", { word: "Apple", team: "Blue Team", round: 1 }],
  ["prompt", { word: "Banana" }],
  ["skip", { word: "Banana", team: "Blue Team", round: 1 }],
  ["expiry", { word: "Cherry", team: "Blue Team", round: 1 }],
  ["turn-start", { round: 1, team: "Red Team", player: 1 }],
  ["win", { word: "Banana", team: "Red Team", round: 1 }],
  ["fetch", { url: "https://api/reports/abc", error: "TypeError" }],
  ["round-end", { round: 1, scores: [{ team: "Red Team", rounds: [1] }, { team: "Blue Team", rounds: [1] }] }],
)

describe("buildGameReport", () => {
  it("is null without a game", () => {
    expect(buildGameReport(log(session, ["setup", { config }]))).toBeNull()
  })

  it("sums up the last game", () => {
    expect(buildGameReport(game)).toEqual({
      version: REPORT_VERSION,
      build: "index-abc.js",
      startedAt: 1_006_000,
      outcome: "playing",
      reloads: 0,
      device: { userAgent: "iPhone", language: "en-CA", screen: { width: 390 }, viewport: { width: 390 }, installed: false },
      flags: { debug: true, players: true },
      variants: { players: true },
      setup: {
        teamSizes: [2, 2], timerSeconds: 30, wordsPerPlayer: 1, shuffleTeamOrder: true, hideWordsDuringEntry: true,
        generateAllWords: false, collectWordsFromPhones: true, limitWordsPerPhone: true, namedPlayers: 1,
      },
      bowlSize: 4,
      promptsFromPhones: 3,
      teamOrder: [1, 0],
      turns: [
        { round: 1, team: 1, player: 3, seconds: 5, won: 1, skipped: 1 },
        { round: 1, team: 0, player: 1, seconds: 3, won: 1, skipped: 0 },
      ],
      scores: [[1], [1]],
      // The rooms request failed; a report's own failure doesn't count.
      failedRequests: 1,
      errors: 0,
    })
  })

  it("never holds prompts, names, or the room code", () => {
    const text = JSON.stringify(buildGameReport(game))

    for (const secret of ["Apple", "Banana", "Cherry", "Ana", "Red Team", "Blue Team", "ABCD"]) {
      expect(text).not.toContain(secret)
    }
  })

  it("says how the game ended, and counts reloads", () => {
    expect(buildGameReport([...game, ...log(["game-end"])])?.outcome).toBe("finished")
    expect(buildGameReport([...game, ...log(["quit", { confirmed: false }])])?.outcome).toBe("playing")
    expect(buildGameReport([...game, ...log(["quit", { confirmed: true }])])?.outcome).toBe("quit")
    expect(buildGameReport([...game, ...log(session, ["game-start", { resumed: true, config }])])?.reloads).toBe(1)
  })

  it("reports only the last game", () => {
    const next = log(["game-start", { resumed: false, config, teams: [red, blue], bowl: ["Fig"] }])
      .map((entry) => ({ ...entry, n: entry.n + 100, t: entry.t + 100_000 }))
    const report = buildGameReport([...game, ...next])

    expect(report?.bowlSize).toBe(1)
    expect(report?.turns).toEqual([])
    expect(report?.variants).toBeNull()
  })
})

describe("lastGameEnded", () => {
  it("is whether the last game has a game-end", () => {
    expect(lastGameEnded(game)).toBe(false)
    expect(lastGameEnded([...game, ...log(["game-end"])])).toBe(true)
    expect(lastGameEnded([])).toBe(true)
  })
})
