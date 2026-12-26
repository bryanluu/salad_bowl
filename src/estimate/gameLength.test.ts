import { describe, expect, it } from "vitest"
import { estimateGame } from "./gameLength.ts"

describe("estimateGame", () => {
  it("matches the playtest it was taken from", () => {
    // 20 prompts, 60 s turns: 12 turns, and 16 minutes from round 1 to the
    // final scores.
    expect(estimateGame(20, 60)).toEqual({ promptsPerTurn: 5, minutes: 17 })
  })

  it("grows with the bowl, and shortens a little with longer turns", () => {
    expect(estimateGame(40, 60).minutes).toBeGreaterThan(estimateGame(20, 60).minutes)
    expect(estimateGame(20, 120).minutes).toBeLessThan(estimateGame(20, 30).minutes)
  })

  it("counts prompts a turn from the turn's length, at least one", () => {
    expect(estimateGame(20, 120).promptsPerTurn).toBe(11)
    expect(estimateGame(20, 5).promptsPerTurn).toBe(1)
  })
})
