import { describe, expect, it } from "vitest"
import { joinUrl, roomCodeFromUrl } from "./joinUrl.ts"

describe("joinUrl", () => {
  it("points at the app, with the room code", () => {
    expect(joinUrl("ABCD", "https://example.com")).toBe(
      `https://example.com${import.meta.env.BASE_URL}?room=ABCD`,
    )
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
