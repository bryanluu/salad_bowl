import { describe, expect, it } from "vitest"
import { generateRoomCode, isValidRoomCode } from "./roomCode.ts"

describe("generateRoomCode", () => {
  it("returns four letters, never I or O", () => {
    for (let i = 0; i < 1000; i++) {
      expect(generateRoomCode()).toMatch(/^[A-HJ-NP-Z]{4}$/)
    }
  })

  it("can use every allowed letter", () => {
    const seen = new Set<string>()
    for (let i = 0; i < 1000; i++) {
      for (const letter of generateRoomCode()) seen.add(letter)
    }

    expect(seen.size).toBe(24)
  })
})

describe("isValidRoomCode", () => {
  it.each(["ABCD", "PARTYDAY", "OIOI"])("accepts %s", (code) => {
    expect(isValidRoomCode(code)).toBe(true)
  })

  it.each(["", "ABC", "ABCDEFGHI", "party", "PARTY25", "AB D", "ÄBCD", " ABCD"])('rejects "%s"', (code) => {
    expect(isValidRoomCode(code)).toBe(false)
  })
})
