import { describe, expect, it } from "vitest"
import { isRecent, RESTORE_WITHIN_MS } from "./recent.ts"

const now = 1_800_000_000_000
const hour = 60 * 60 * 1000

describe("isRecent", () => {
  it("is true within the window", () => {
    expect(isRecent(now, now)).toBe(true)
    expect(isRecent(now - 11 * hour, now)).toBe(true)
  })

  it("is false once the window has passed", () => {
    expect(isRecent(now - RESTORE_WITHIN_MS, now)).toBe(false)
    expect(isRecent(now - 13 * hour, now)).toBe(false)
  })

  it("is false for a time in the future, or no time at all", () => {
    expect(isRecent(now + hour, now)).toBe(false)
    expect(isRecent(undefined, now)).toBe(false)
    expect(isRecent("yesterday", now)).toBe(false)
  })
})
