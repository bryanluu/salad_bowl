import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { phoneIdFor } from "./phoneIds.ts"

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe("phoneIdFor", () => {
  it("makes a random id for a new room", () => {
    expect(phoneIdFor("PARTY")).toMatch(uuidPattern)
  })

  it("gives the same id for the same room", () => {
    expect(phoneIdFor("PARTY")).toBe(phoneIdFor("PARTY"))
  })

  it("gives each room its own id", () => {
    expect(phoneIdFor("PARTY")).not.toBe(phoneIdFor("GAME"))
  })

  it("keeps the ids in one map", () => {
    const party = phoneIdFor("PARTY")
    const game = phoneIdFor("GAME")

    expect(JSON.parse(localStorage.getItem("salad-bowl:phones") ?? "")).toEqual({ PARTY: party, GAME: game })
  })

  it("starts over when the saved map is broken", () => {
    localStorage.setItem("salad-bowl:phones", "not json")

    expect(phoneIdFor("PARTY")).toMatch(uuidPattern)
    expect(phoneIdFor("PARTY")).toBe(phoneIdFor("PARTY"))
  })

  it("replaces an entry that isn't an id", () => {
    localStorage.setItem("salad-bowl:phones", JSON.stringify({ PARTY: 42, GAME: "kept" }))

    expect(phoneIdFor("PARTY")).toMatch(uuidPattern)
    expect(phoneIdFor("GAME")).toBe("kept")
  })

  it("still gives an id when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError")
    })

    expect(phoneIdFor("PARTY")).toMatch(uuidPattern)
  })
})
