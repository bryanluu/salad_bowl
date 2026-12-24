import { describe, expect, it } from "vitest"
import { cameFromStart, joinUrl, joinUrlFromStart, roomCodeFromUrl, startUrl } from "./joinUrl.ts"
import { setFlag } from "../test/flags.ts"

describe("joinUrl", () => {
  it("points at the app, with the room code", () => {
    expect(joinUrl("ABCD", "https://example.com")).toBe(
      `https://example.com${import.meta.env.BASE_URL}?room=ABCD`,
    )
  })

  it("carries the phones flag when it's on here only by an override", () => {
    expect(joinUrl("ABCD", "https://example.com", true)).toBe(
      `https://example.com${import.meta.env.BASE_URL}?room=ABCD&flags=phones`,
    )
  })

  it("carries it by default exactly when the flag came from an override", () => {
    expect(joinUrl("ABCD", "https://example.com")).not.toContain("flags=")
    setFlag("phones", true, { byOverride: true })
    expect(joinUrl("ABCD", "https://example.com")).toContain("flags=phones")
  })
})

describe("roomCodeFromUrl", () => {
  it("reads the room code", () => {
    expect(roomCodeFromUrl("?room=PARTY")).toBe("PARTY")
  })

  it("capitalizes a typed code", () => {
    expect(roomCodeFromUrl("?room=%20party%20")).toBe("PARTY")
  })

  it("is null without a room", () => {
    expect(roomCodeFromUrl("")).toBeNull()
    expect(roomCodeFromUrl("?other=1")).toBeNull()
  })
})

describe("joinUrlFromStart", () => {
  it("marks the join link as opened from the start screen", () => {
    const url = joinUrlFromStart("ABCD", "https://example.com")
    expect(url).toBe(`https://example.com${import.meta.env.BASE_URL}?room=ABCD&from=start`)
    expect(cameFromStart(new URL(url).search)).toBe(true)
    expect(cameFromStart(new URL(joinUrl("ABCD", "https://example.com")).search)).toBe(false)
  })
})

describe("startUrl", () => {
  it("is the app's start screen", () => {
    expect(startUrl("https://example.com", false)).toBe(`https://example.com${import.meta.env.BASE_URL}`)
  })

  it("carries the phones flag when only an override turned it on", () => {
    expect(startUrl("https://example.com", true)).toBe(`https://example.com${import.meta.env.BASE_URL}?flags=phones`)
  })
})
