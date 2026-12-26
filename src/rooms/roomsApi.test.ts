import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  checkRoomCode,
  closeRoom,
  createRoom,
  getPhoneWords,
  getRoom,
  RoomCodeInUseError,
  sendPhoneWords,
} from "./roomsApi.ts"

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "https://api.example/")
  vi.stubGlobal("fetch", fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

// What GET /rooms/:code answers for an open room.
const openRoom = { code: "PARTY", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount: 3 }
const phoneId = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed"

describe("createRoom", () => {
  it("posts the limits and returns the new room", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "ABCD", hostToken: "secret" }, 201))

    await expect(createRoom({ wordLimit: 20, phoneWordLimit: 5 })).resolves.toEqual({ code: "ABCD", hostToken: "secret" })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.example/rooms")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ wordLimit: 20, phoneWordLimit: 5 })
  })

  it("rejects when the server responds with an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "invalid-word-limit" }, 400))

    await expect(createRoom({ wordLimit: 0, phoneWordLimit: 5 })).rejects.toThrow("status 400")
  })

  it("rejects an unexpected response", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "ABCD" }, 201))

    await expect(createRoom({ wordLimit: 20, phoneWordLimit: 5 })).rejects.toThrow("unexpected response")
  })

  it("rejects when the server is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    await expect(createRoom({ wordLimit: 20, phoneWordLimit: 5 })).rejects.toThrow("Failed to fetch")
  })

  it("rejects without calling the server when no address is set", async () => {
    vi.stubEnv("VITE_API_URL", "")

    await expect(createRoom({ wordLimit: 20, phoneWordLimit: 5 })).rejects.toThrow("VITE_API_URL is not set")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("createRoom with a chosen code", () => {
  it("sends the code", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "PARTY", hostToken: "secret" }, 201))

    await createRoom({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" })

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" })
  })

  it("rejects with RoomCodeInUseError when the code is taken", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "room-code-in-use" }, 409))

    await expect(createRoom({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" })).rejects.toBeInstanceOf(RoomCodeInUseError)
  })
})

describe("checkRoomCode", () => {
  it("reports an unknown code as available", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "room-not-found" }, 404))

    await expect(checkRoomCode("PARTY")).resolves.toBe("available")
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/PARTY")
  })

  it("reports a closed room as available", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ...openRoom, status: "closed" }))

    await expect(checkRoomCode("PARTY")).resolves.toBe("available")
  })

  it("reports an open room as in use", async () => {
    fetchMock.mockResolvedValue(jsonResponse(openRoom))

    await expect(checkRoomCode("PARTY")).resolves.toBe("in-use")
  })

  it("rejects when the server responds with an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500))

    await expect(checkRoomCode("PARTY")).rejects.toThrow("status 500")
  })
})

describe("getRoom", () => {
  it("returns the room", async () => {
    fetchMock.mockResolvedValue(jsonResponse(openRoom))

    await expect(getRoom("PARTY")).resolves.toEqual(openRoom)
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/PARTY")
  })

  it("accepts a room without a per-phone limit", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ...openRoom, phoneWordLimit: null }))

    await expect(getRoom("PARTY")).resolves.toEqual({ ...openRoom, phoneWordLimit: null })
  })

  it("returns null for an unknown code", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "room-not-found" }, 404))

    await expect(getRoom("PARTY")).resolves.toBeNull()
  })

  it("rejects an unexpected response", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "PARTY", status: "open" }))

    await expect(getRoom("PARTY")).rejects.toThrow("unexpected response")
  })
})

describe("getPhoneWords", () => {
  it("returns this phone's prompts", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ words: ["Cats", "Dogs"] }))

    await expect(getPhoneWords("PARTY", phoneId)).resolves.toEqual(["Cats", "Dogs"])
    expect(fetchMock.mock.calls[0][0]).toBe(`https://api.example/rooms/PARTY/phones/${phoneId}/words`)
  })

  it("rejects when the server responds with an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "room-not-found" }, 404))

    await expect(getPhoneWords("PARTY", phoneId)).rejects.toThrow("status 404")
  })
})

describe("sendPhoneWords", () => {
  it("puts the whole list and returns what was saved", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ words: ["Cats", "Dogs"] }))

    await expect(sendPhoneWords("PARTY", phoneId, ["Cats", "Dogs"])).resolves.toEqual({
      ok: true,
      words: ["Cats", "Dogs"],
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(`https://api.example/rooms/PARTY/phones/${phoneId}/words`)
    expect(init.method).toBe("PUT")
    expect(JSON.parse(init.body)).toEqual({ words: ["Cats", "Dogs"] })
  })

  it("says how many players the prompts are for, when more than one", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ words: ["Cats"] }))

    await sendPhoneWords("PARTY", phoneId, ["Cats"], 2)

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ words: ["Cats"], players: 2 })
  })

  it.each([
    [404, { error: "room-not-found" }, { reason: "room-not-found" }],
    [409, { error: "room-closed" }, { reason: "room-closed" }],
    [400, { error: "too-many-words", phoneWordLimit: 5 }, { reason: "too-many-words", phoneWordLimit: 5 }],
    [409, { error: "room-full", spaceLeft: 2 }, { reason: "room-full", spaceLeft: 2 }],
    [409, { error: "duplicate-words", words: ["Cats"] }, { reason: "duplicate-words", words: ["Cats"] }],
    [400, { error: "invalid-words", words: ["X"] }, { reason: "invalid-words", words: ["X"] }],
  ])("reports a %i %o as a refusal", async (status, body, refusal) => {
    fetchMock.mockResolvedValue(jsonResponse(body, status))

    await expect(sendPhoneWords("PARTY", phoneId, ["Cats"])).resolves.toEqual({ ok: false, ...refusal })
  })

  it("rejects an error it doesn't know", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "invalid-phone-id" }, 400))

    await expect(sendPhoneWords("PARTY", "nope", ["Cats"])).rejects.toThrow("status 400")
  })

  it("rejects when the server is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    await expect(sendPhoneWords("PARTY", phoneId, ["Cats"])).rejects.toThrow("Failed to fetch")
  })
})

describe("closeRoom", () => {
  it("sends the host token and returns every prompt in the room", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "closed", words: ["Apple", "Banana"] }))

    const words = await closeRoom({ code: "ABCD", hostToken: "secret" })

    expect(words).toEqual(["Apple", "Banana"])

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.example/rooms/ABCD/close")
    expect(init.method).toBe("POST")
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
  })

  it("rejects when the server refuses", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "wrong-host-token" }, 403))

    await expect(closeRoom({ code: "ABCD", hostToken: "wrong" })).rejects.toThrow("status 403")
  })

  it("rejects an answer without the prompts", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "closed" }))

    await expect(closeRoom({ code: "ABCD", hostToken: "secret" })).rejects.toThrow("unexpected response")
  })
})
