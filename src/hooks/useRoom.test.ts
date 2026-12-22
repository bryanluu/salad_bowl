import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { useRoom } from "./useRoom.ts"

const fetchMock = vi.fn()

function roomResponse(code: string) {
  return new Response(JSON.stringify({ code, hostToken: `token-${code}` }), { status: 201 })
}

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "https://api.example")
  vi.stubGlobal("fetch", fetchMock)
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe("useRoom", () => {
  it("starts with no room", () => {
    const { result } = renderHook(() => useRoom())

    expect(result.current.room).toEqual({ status: "off" })
  })

  it("creates one room for the bowl and reports it", async () => {
    fetchMock.mockResolvedValue(roomResponse("ABCD"))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5 }))

    expect(result.current.room).toEqual({ status: "creating" })
    await waitFor(() => expect(result.current.room.status).toBe("ready"))
    expect(result.current.room).toEqual({ status: "ready", room: { code: "ABCD", hostToken: "token-ABCD" } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ wordLimit: 20, phoneWordLimit: 5 })
  })

  it("asks for a chosen code", async () => {
    fetchMock.mockResolvedValue(roomResponse("PARTY"))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" }))

    await waitFor(() => expect(result.current.room.status).toBe("ready"))
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" })
  })

  it("reports a chosen code that was taken", async () => {
    fetchMock.mockResolvedValue(new Response('{"error":"room-code-in-use"}', { status: 409 }))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5, code: "PARTY" }))

    await waitFor(() => expect(result.current.room).toEqual({ status: "failed", reason: "code-in-use" }))
  })

  it("reports an unreachable server", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5 }))

    await waitFor(() => expect(result.current.room).toEqual({ status: "failed", reason: "unreachable" }))
  })

  it("ignores a room that arrives after clearRoom", async () => {
    let respond: (response: Response) => void = () => {}
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { respond = resolve }))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5 }))
    act(() => result.current.clearRoom())
    await act(async () => respond(roomResponse("ABCD")))

    expect(result.current.room).toEqual({ status: "off" })
  })

  it("keeps only the newest room when opened twice", async () => {
    let respondFirst: (response: Response) => void = () => {}
    fetchMock
      .mockReturnValueOnce(new Promise<Response>((resolve) => { respondFirst = resolve }))
      .mockResolvedValueOnce(roomResponse("WXYZ"))
    const { result } = renderHook(() => useRoom())

    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5 }))
    act(() => result.current.openRoom({ wordLimit: 20, phoneWordLimit: 5 }))
    await waitFor(() => expect(result.current.room.status).toBe("ready"))
    await act(async () => respondFirst(roomResponse("ABCD")))

    expect(result.current.room).toMatchObject({ room: { code: "WXYZ" } })
  })
})
