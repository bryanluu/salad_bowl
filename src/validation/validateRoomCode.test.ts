import { describe, expect, it } from "vitest"
import { validateRoomCode } from "./validateRoomCode.ts"

describe("validateRoomCode", () => {
  it.each(["ABCD", "PARTYDAY", "OIOI"])("accepts %s", (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: true })
  })

  it.each(["", "ABC", "ABCDEFGHI"])('rejects "%s" for its length', (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: false, reason: "room-code-wrong-length" })
  })

  it.each(["PARTY25", "party", "AB-D", "AB D", "ÄBCD"])('rejects "%s" for its characters', (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: false, reason: "room-code-invalid-characters" })
  })
})
