import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { checkRoomCode, closeRoom, createRoom, RoomCodeInUseError } from "./roomsApi.ts"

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
    fetchMock.mockResolvedValue(jsonResponse({ code: "PARTY", wordLimit: 20, status: "closed" }))

    await expect(checkRoomCode("PARTY")).resolves.toBe("available")
  })

  it("reports an open room as in use", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: "PARTY", wordLimit: 20, status: "open" }))

    await expect(checkRoomCode("PARTY")).resolves.toBe("in-use")
  })

  it("rejects when the server responds with an error", async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500))

    await expect(checkRoomCode("PARTY")).rejects.toThrow("status 500")
  })
})

describe("closeRoom", () => {
  it("sends the host token", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "closed" }))

    await closeRoom({ code: "ABCD", hostToken: "secret" })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.example/rooms/ABCD/close")
    expect(init.method).toBe("POST")
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
  })

  it("rejects when the server refuses", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "wrong-host-token" }, 403))

    await expect(closeRoom({ code: "ABCD", hostToken: "wrong" })).rejects.toThrow("status 403")
  })
})
