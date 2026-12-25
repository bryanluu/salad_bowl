import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { renderHook, act } from "@testing-library/react"
import { useTimer } from "./useTimer.ts"

describe("useTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("does not count down until started", () => {
    const { result } = renderHook(() => useTimer(5, vi.fn()))

    act(() => { vi.advanceTimersByTime(10000) })
    expect(result.current.timeLeft).toBe(5)
  })

  it("counts down one second at a time and clamps at zero", () => {
    const { result } = renderHook(() => useTimer(3, vi.fn()))

    act(() => result.current.startTimer())

    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(2)

    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(1)

    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(0)

    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(0) // stays at zero, never goes negative
  })

  describe("while the page is hidden", () => {
    function setVisibility(state: DocumentVisibilityState) {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true })
      act(() => { document.dispatchEvent(new Event("visibilitychange")) })
    }

    afterEach(() => {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true })
    })

    it("pauses, and carries on from the same second when the page is back", () => {
      const onExpiry = vi.fn()
      const { result } = renderHook(() => useTimer(5, onExpiry))
      act(() => result.current.startTimer())
      act(() => { vi.advanceTimersByTime(2000) })
      expect(result.current.timeLeft).toBe(3)

      setVisibility("hidden")
      act(() => { vi.advanceTimersByTime(60000) })
      expect(result.current.timeLeft).toBe(3)
      expect(onExpiry).not.toHaveBeenCalled()

      setVisibility("visible")
      act(() => { vi.advanceTimersByTime(1000) })
      expect(result.current.timeLeft).toBe(2)
    })

    it("doesn't start a stopped timer when the page comes back", () => {
      const { result } = renderHook(() => useTimer(5, vi.fn()))

      setVisibility("hidden")
      setVisibility("visible")
      act(() => { vi.advanceTimersByTime(3000) })

      expect(result.current.timeLeft).toBe(5)
    })
  })

  it("fires onExpiry exactly once when the clock hits zero", () => {
    const onExpiry = vi.fn()
    const { result } = renderHook(() => useTimer(3, onExpiry))

    act(() => result.current.startTimer())

    act(() => { vi.advanceTimersByTime(2000) })
    expect(onExpiry).not.toHaveBeenCalled()

    act(() => { vi.advanceTimersByTime(1000) })
    expect(onExpiry).toHaveBeenCalledTimes(1)

    act(() => { vi.advanceTimersByTime(5000) })
    expect(onExpiry).toHaveBeenCalledTimes(1)
  })

  it("holds while paused (a question is open), then carries on", () => {
    const { result, rerender } = renderHook(({ paused }) => useTimer(5, vi.fn(), paused), {
      initialProps: { paused: false },
    })
    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(4)

    rerender({ paused: true })
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current.timeLeft).toBe(4)

    rerender({ paused: false })
    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(3)
  })

  it("pauses on stopTimer and resumes from the same value", () => {
    const { result } = renderHook(() => useTimer(5, vi.fn()))

    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(2000) })
    expect(result.current.timeLeft).toBe(3)

    act(() => result.current.stopTimer())
    act(() => { vi.advanceTimersByTime(30000) })
    expect(result.current.timeLeft).toBe(3) // frozen while stopped

    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(2000) })
    expect(result.current.timeLeft).toBe(1)
  })

  it("resetTimer restarts from full without over-decrementing", () => {
    const onExpiry = vi.fn()
    const { result } = renderHook(() => useTimer(3, onExpiry))

    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(2)

    act(() => result.current.resetTimer())
    expect(result.current.timeLeft).toBe(3)

    // Well past the original 3s horizon — a stale closure would have expired early.
    act(() => { vi.advanceTimersByTime(4000) })
    expect(result.current.timeLeft).toBe(0)
    expect(onExpiry).toHaveBeenCalledTimes(1)
  })

  it("re-arms the countdown when onExpiry restarts the timer in the same batch", () => {
    // Mirrors GameplayScreen.handleTimerExpiry: the expiry handler calls
    // resetTimer + startTimer synchronously, so all updates land in one
    // React batch (the production call stack the old boolean `running`
    // state collapsed through, leaving a cleared interval and no re-arm).
    const { result } = renderHook(() => useTimer(2, function restart() {
      result.current.resetTimer()
      result.current.startTimer()
    }))

    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(2000) }) // expires; restart lands in the same batch
    expect(result.current.timeLeft).toBe(2)

    act(() => { vi.advanceTimersByTime(1000) })
    expect(result.current.timeLeft).toBe(1) // with the stale-interval bug it stays 2
  })

  it("never fires expiry when timeInSeconds is zero", () => {
    const onExpiry = vi.fn()
    const { result } = renderHook(() => useTimer(0, onExpiry))

    act(() => result.current.startTimer())
    act(() => { vi.advanceTimersByTime(10000) })

    expect(result.current.timeLeft).toBe(0)
    expect(onExpiry).not.toHaveBeenCalled()
  })
})
