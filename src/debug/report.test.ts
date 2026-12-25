import { beforeEach, describe, expect, it } from "vitest"
import type { DebugEntry } from "./debugLog.ts"
import { checkpoints, checkpointsByGame, describeCheckpoint, parseLog, restoreCheckpoint, summary, timeline, type Checkpoint } from "./report.ts"
import { readLog } from "./debugLog.ts"
import { loadGame, wasPlaying } from "../persistence/gameStorage.ts"
import { savedGame as save } from "../test/savedGame.ts"

let n = 0
function entry(type: string, t: number, details: Record<string, unknown> = {}): DebugEntry {
  return { n: n++, t, type, ...details }
}

// A turn of Team 1's: Banana won after 4 seconds, Cherry skipped after 2,
// then time runs out on Durian.
function turnLog(): DebugEntry[] {
  n = 0
  return [
    entry("round-start", 0, { round: 1, team: "Team 1" }),
    entry("prompt", 0, { word: "Banana", bowlLeft: 2 }),
    entry("win", 4000, { word: "Banana", team: "Team 1", round: 1, timeLeft: 56 }),
    entry("prompt", 4000, { word: "Cherry", bowlLeft: 1 }),
    entry("skip", 6000, { word: "Cherry", team: "Team 1", round: 1, timeLeft: 54 }),
    entry("prompt", 6000, { word: "Durian", bowlLeft: 1 }),
    entry("expiry", 60000, { word: "Durian", team: "Team 1", round: 1 }),
  ]
}


describe("timeline", () => {
  it("reads as the game went, with the round, turn, time left and time taken", () => {
    const lines = timeline(turnLog())

    expect(lines[0]).toMatch(/^#0 \S+ R1 T1 Round 1 begins: Team 1$/)
    expect(lines[2]).toMatch(/R1 T1 0:56 Team 1 Got it: BANANA \(4\.0s\)$/)
    expect(lines[4]).toMatch(/R1 T1 0:54 Team 1 Skipped: CHERRY \(2\.0s\)$/)
    expect(lines[6]).toMatch(/0:00 Time's up for Team 1 on DURIAN \(54\.0s\)$/)
  })

  it("doesn't guess the turn after a resumed game", () => {
    n = 0
    const lines = timeline([
      entry("game-start", 0, { resumed: true, round: 2 }),
      entry("turn-start", 0, { round: 2, team: "Team 1" }),
    ])

    expect(lines[1]).toMatch(/ R2 T\? Turn begins: Team 1$/)
  })

  it("says how to restore a checkpoint", () => {
    n = 7
    expect(timeline([entry("checkpoint", 0, { save })])[0]).toContain("saladBowlDebug.restore(7)")
  })

  it("shows any other entry with its details", () => {
    n = 0
    expect(timeline([entry("wake-lock", 0, { state: "held" })])[0]).toMatch(/wake-lock \{"state":"held"\}$/)
  })
})

describe("summary", () => {
  it("totals each turn and each prompt", () => {
    const { turns, prompts } = summary(turnLog())

    expect(turns).toEqual([{ round: 1, team: "Team 1", seconds: 60, won: 1, skipped: 1 }])
    expect(prompts).toEqual([
      { word: "Banana", seconds: 4, shown: 1, skipped: 0, wonBy: ["Team 1"] },
      { word: "Cherry", seconds: 2, shown: 1, skipped: 1, wonBy: [] },
      { word: "Durian", seconds: 54, shown: 1, skipped: 0, wonBy: [] },
    ])
  })

  it("ends a turn at a reload, or at the end of the log", () => {
    n = 0
    const reloaded = summary([
      entry("turn-start", 0, { round: 1, team: "Team 1" }),
      entry("prompt", 0, { word: "Banana" }),
      entry("session", 5000),
      entry("turn-start", 6000, { round: 1, team: "Team 1" }),
      entry("prompt", 6000, { word: "Banana" }),
      entry("win", 9000, { word: "Banana", team: "Team 1" }),
    ])

    expect(reloaded.turns.map((turn) => turn.seconds)).toEqual([5, 3])
    expect(reloaded.prompts).toEqual([{ word: "Banana", seconds: 8, shown: 2, skipped: 0, wonBy: ["Team 1"] }])
  })
})

describe("restoreCheckpoint", () => {
  beforeEach(() => localStorage.clear())

  it("puts a checkpoint's save back, to come back to on a reload", () => {
    n = 3
    const log = [entry("checkpoint", 0, { save })]

    expect(restoreCheckpoint(log, 3, "phone.json")).toBe(true)

    expect(loadGame()).toEqual(save)
    expect(wasPlaying()).toBe("between")
    // Noted in this device's log, with where it came from.
    expect(readLog().at(-1)).toMatchObject({ type: "restore", checkpoint: 3, source: "phone.json" })
  })

  it("clears setup, prompt entry and the lobby, which a reload would show first", () => {
    localStorage.setItem("salad-bowl:setup", JSON.stringify(save.config))
    n = 0

    restoreCheckpoint([entry("checkpoint", 0, { save })], 0)

    expect(localStorage.getItem("salad-bowl:setup")).toBeNull()
  })

  it("refuses an entry that isn't a checkpoint, or a save that isn't valid", () => {
    n = 0
    const log = [entry("prompt", 0, { word: "Banana" }), entry("checkpoint", 0, { save: { version: "old" } })]

    expect(restoreCheckpoint(log, 0)).toBe(false)
    expect(restoreCheckpoint(log, 1)).toBe(false)
    expect(restoreCheckpoint(log, 9)).toBe(false)
    expect(loadGame()).toBeNull()
  })
})

describe("parseLog", () => {
  it("reads a download, keeping only real entries", () => {
    n = 0
    const log = [entry("prompt", 0, { word: "Banana" }), entry("checkpoint", 0, { save })]

    expect(parseLog(JSON.stringify([...log, { junk: true }]))).toEqual(log)
    expect(parseLog("[]")).toEqual([])
  })

  it("refuses anything that isn't a debug log", () => {
    expect(parseLog("{not json")).toBeNull()
    expect(parseLog(JSON.stringify({ log: [] }))).toBeNull()
    expect(parseLog(JSON.stringify([{ word: "Banana" }]))).toBeNull()
  })
})

describe("checkpoints", () => {
  it("lists the checkpoints this version can restore, and describes each", () => {
    n = 0
    const log = [
      entry("checkpoint", 0, { save: { ...save, turnEnded: false, currentWord: null, turn: 0 } }),
      entry("prompt", 0, { word: "Banana" }),
      entry("checkpoint", 0, { save: { ...save, version: "2020-01-01-old" } }),
      entry("checkpoint", 0, { save }),
      entry("checkpoint", 0, { save: { ...save, round: 2, roundJustEnded: true, turnEnded: false } }),
    ]

    const found = checkpoints(log)

    expect(found.map((checkpoint) => checkpoint.n)).toEqual([0, 3, 4])
    expect(found.map((checkpoint: Checkpoint) => describeCheckpoint(checkpoint).replace(/^#\d+ · /, ""))).toEqual([
      "Round 1 · Team 1 begins",
      "Round 1 · Team 2 up next",
      "Scores after round 1",
    ])
  })
})

describe("checkpointsByGame", () => {
  it("groups the checkpoints by game, newest first", () => {
    n = 0
    const log = [
      entry("checkpoint", 0, { save }),
      entry("game-start", 1000, { resumed: false }),
      entry("checkpoint", 1000, { save }),
      entry("checkpoint", 2000, { save }),
      entry("game-start", 3000, { resumed: true }),
      entry("checkpoint", 3000, { save }),
      entry("game-start", 4000, { resumed: false }),
      entry("game-start", 5000, { resumed: false }),
      entry("checkpoint", 5000, { save }),
    ]

    expect(checkpointsByGame(log).map((game) => [game.started, game.checkpoints.map((c) => c.n)])).toEqual([
      [5000, [8]],
      [1000, [5, 3, 2]],
      [undefined, [0]],
    ])
  })
})
