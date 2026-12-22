import { describe, expect, it } from "vitest"
import { joinUrl } from "./joinUrl.ts"

describe("joinUrl", () => {
  it("points at the app, with the room code", () => {
    expect(joinUrl("ABCD", "https://example.com")).toBe(
      `https://example.com${import.meta.env.BASE_URL}?room=ABCD`,
    )
  })
})
