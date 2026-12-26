import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  clearLog, forgetLoadedLog, GAMES_KEPT, gamesSinceSaved, markSaved, MAX_ENTRIES, onRecord, readLog, record, saveNow, STORAGE_KEY,
} from "./debugLog.ts"
import { setFlag } from "../test/flags.ts"

describe("debugLog", () => {
  beforeEach(() => {
    localStorage.clear()
    forgetLoadedLog()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("records nothing, and stores nothing, without the debug flag", () => {
    vi.useFakeTimers()
    setFlag("debug", false)

    record("win", { word: "Banana" })
    vi.runAllTimers()

    expect(readLog()).toEqual([])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("tells a listener of each entry once it's in the log, until stopped (SB-118)", () => {
    setFlag("debug", true)
    const seen: string[] = []
    const stop = onRecord((entry) => seen.push(`${entry.type}:${readLog().at(-1)?.n === entry.n}`))
    const failing = onRecord(() => { throw new Error("listener broke") })

    record("win")
    stop()
    failing()
    record("skip")

    expect(seen).toEqual(["win:true"])
    expect(readLog().map((entry) => entry.type)).toEqual(["win", "skip"])
  })

  it("numbers and times each entry", () => {
    vi.useFakeTimers({ now: 1000 })

    record("prompt", { word: "Banana" })
    vi.advanceTimersByTime(500)
    record("win", { word: "Banana" })

    expect(readLog()).toEqual([
      { n: 0, t: 1000, type: "prompt", word: "Banana" },
      { n: 1, t: 1500, type: "win", word: "Banana" },
    ])
  })

  it("writes to storage after a quiet moment, not on every entry", () => {
    vi.useFakeTimers()

    record("prompt", { word: "Banana" })
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    vi.advanceTimersByTime(1000)
    record("win", { word: "Banana" })
    vi.advanceTimersByTime(1999)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    vi.advanceTimersByTime(1)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toHaveLength(2)
  })

  it("doesn't wait more than 15 seconds to write, even without a pause", () => {
    vi.useFakeTimers()

    for (let second = 0; second < 15; second++) {
      record("tick", { second })
      vi.advanceTimersByTime(1000)
    }

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).length).toBeGreaterThan(0)
  })

  it("carries on numbering from a stored log after a reload", () => {
    record("prompt", { word: "Banana" })
    saveNow()
    forgetLoadedLog()

    record("win", { word: "Banana" })

    expect(readLog().map((entry) => entry.n)).toEqual([0, 1])
  })

  it("drops the same entry recorded twice in one task, as StrictMode does", async () => {
    record("screen", { screen: "start" })
    record("loaded", {})
    record("screen", { screen: "start" })
    await Promise.resolve()
    // A new task: a real second event.
    record("screen", { screen: "start" })

    expect(readLog().map((entry) => entry.type)).toEqual(["screen", "loaded", "screen"])
  })

  it("keeps the last GAMES_KEPT games, a resumed game counting as the same one", () => {
    const last = GAMES_KEPT + 2
    for (let game = 1; game <= last; game++) {
      record("game-start", { game })
      record("prompt", { word: `Word ${game}` })
    }
    record("game-start", { game: last, resumed: true })

    const games = readLog().filter((entry) => entry.type === "game-start").map((entry) => entry.game)
    expect(games[0]).toBe(3)
    expect(games).toHaveLength(GAMES_KEPT + 1)
  })

  it("counts the games not yet downloaded or copied", () => {
    record("game-start", { game: 1 })
    record("game-start", { game: 2 })
    expect(gamesSinceSaved()).toBe(2)

    markSaved()
    expect(gamesSinceSaved()).toBe(0)

    record("game-start", { game: 2, resumed: true })
    record("game-start", { game: 3 })
    expect(gamesSinceSaved()).toBe(1)

    clearLog()
    expect(gamesSinceSaved()).toBe(0)
  })

  it("keeps at most the newest MAX_ENTRIES", () => {
    for (let i = 0; i < MAX_ENTRIES + 5; i++) record("tick", { i })

    const log = readLog()
    expect(log).toHaveLength(MAX_ENTRIES)
    expect(log[0].i).toBe(5)
  })

  it("never throws, even when storage does", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError")
    })

    expect(() => {
      record("prompt", { word: "Banana" })
      saveNow()
    }).not.toThrow()
    expect(readLog()).toHaveLength(1)
  })

  it("ignores an unreadable stored log", () => {
    localStorage.setItem(STORAGE_KEY, "{not json")

    record("prompt", { word: "Banana" })

    expect(readLog()).toHaveLength(1)
  })

  it("clears the log, in memory and in storage", () => {
    record("prompt", { word: "Banana" })
    saveNow()

    clearLog()

    expect(readLog()).toEqual([])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})
