import { describe, expect, it } from "vitest"
import { playerName } from "./players.ts"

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
