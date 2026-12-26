import { describe, expect, it } from "vitest"
import { playerName, playerNumber } from "./players.ts"

const team = { id: "team-1", name: "Team 1", players: 3, playerNames: ["  Ana ", "", "Bo"] }

describe("playerName", () => {
  it("is the name the host gave, trimmed", () => {
    expect(playerName(team, 0)).toBe("Ana")
    expect(playerName(team, 2)).toBe("Bo")
  })

  it("is undefined for a blank name, so the number shows", () => {
    expect(playerName(team, 1)).toBeUndefined()
  })

  it("is undefined when no names were given", () => {
    expect(playerName({ id: "team-2", name: "Team 2", players: 2 }, 0)).toBeUndefined()
  })
})

describe("playerNumber", () => {
  const teams = [
    { id: "a", name: "A", players: 3 },
    { id: "b", name: "B", players: 2 },
    { id: "c", name: "C", players: 2 },
  ]

  it("numbers players through the teams in order (SB-115)", () => {
    expect([0, 1, 2].map((i) => playerNumber(teams, "a", i))).toEqual([1, 2, 3])
    expect([0, 1].map((i) => playerNumber(teams, "b", i))).toEqual([4, 5])
    expect([0, 1].map((i) => playerNumber(teams, "c", i))).toEqual([6, 7])
  })

  it("counts from 1 for a team it doesn't know", () => {
    expect(playerNumber(teams, "z", 1)).toBe(2)
  })
})
