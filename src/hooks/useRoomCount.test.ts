import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"
import { roomPollMs, useRoomCount } from "./useRoomCount.ts"

const fetchMock = vi.fn()

function roomAnswer(wordCount: number) {
  const room = { code: "ABCD", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount }
  return new Response(JSON.stringify(room))
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
  document.dispatchEvent(new Event("visibilitychange"))
}

// Lets pending fetches resolve and timers run, inside act.
async function wait(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv("VITE_API_URL", "https://api.example")
  vi.stubGlobal("fetch", fetchMock)
  vi.spyOn(console, "warn").mockImplementation(() => {})
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe("useRoomCount", () => {
  it("checks right away, then every few seconds", async () => {
    fetchMock.mockResolvedValueOnce(roomAnswer(3)).mockResolvedValueOnce(roomAnswer(7))
    const { result } = renderHook(() => useRoomCount("ABCD"))

    await wait(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/ABCD")
    expect(result.current.room?.wordCount).toBe(3)

    await wait(roomPollMs)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.room?.wordCount).toBe(7)
  })

  it("keeps the last count when a check fails", async () => {
    fetchMock.mockResolvedValueOnce(roomAnswer(3)).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    const { result } = renderHook(() => useRoomCount("ABCD"))

    await wait(roomPollMs)

    expect(result.current).toMatchObject({ room: { wordCount: 3 }, failed: true })
  })

  it("recovers once the server answers again", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(roomAnswer(4))
    const { result } = renderHook(() => useRoomCount("ABCD"))

    await wait(0)
    expect(result.current).toMatchObject({ room: null, failed: true })

    await wait(roomPollMs)
    expect(result.current).toMatchObject({ room: { wordCount: 4 }, failed: false })
  })

  it("pauses while the page is hidden and checks as soon as it's back", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(roomAnswer(3)))
    renderHook(() => useRoomCount("ABCD"))
    await wait(0)

    act(() => setVisibility("hidden"))
    await wait(roomPollMs * 3)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    act(() => setVisibility("visible"))
    await wait(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("skips a check while the last one is still waiting", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    renderHook(() => useRoomCount("ABCD"))

    await wait(roomPollMs * 2)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("stops when unmounted", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(roomAnswer(3)))
    const { unmount } = renderHook(() => useRoomCount("ABCD"))
    await wait(0)

    unmount()
    await wait(roomPollMs * 3)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("checks right away when asked, between polls", async () => {
    fetchMock.mockResolvedValueOnce(roomAnswer(3)).mockResolvedValueOnce(roomAnswer(4))
    const { result } = renderHook(() => useRoomCount("ABCD"))
    await wait(0)

    act(() => result.current.checkNow())
    await wait(0)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.room?.wordCount).toBe(4)
  })

  it("checks once more when asked while a check is still waiting", async () => {
    let answerFirst: (response: Response) => void = () => {}
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve }))
      .mockResolvedValueOnce(roomAnswer(4))
    const { result } = renderHook(() => useRoomCount("ABCD"))

    act(() => result.current.checkNow())
    expect(fetchMock).toHaveBeenCalledTimes(1)

    answerFirst(roomAnswer(3))
    await wait(0)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.room?.wordCount).toBe(4)
  })
})
