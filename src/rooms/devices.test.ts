import { describe, expect, it } from "vitest"
import { playersWithoutDevice } from "./devices.ts"
import { setFlag } from "../test/flags.ts"

describe("playersWithoutDevice", () => {
  it("is what setup said", () => {
    expect(playersWithoutDevice({ totalPlayers: 6, playersWithoutDevice: 2 })).toBe(2)
  })

  it("is none when setup didn't say", () => {
    expect(playersWithoutDevice({ totalPlayers: 6 })).toBe(0)
  })

  it("leaves at least one other device", () => {
    expect(playersWithoutDevice({ totalPlayers: 4, playersWithoutDevice: 5 })).toBe(2)
  })

  it("is none with the sharedPhones flag off", () => {
    setFlag("sharedPhones", false)
    expect(playersWithoutDevice({ totalPlayers: 6, playersWithoutDevice: 2 })).toBe(0)
  })
})
