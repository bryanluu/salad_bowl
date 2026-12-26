import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { isReportMoment, readReportStatus, reportId, sendGameReport } from "./reportSender.ts"
import type { DebugEntry } from "./debugLog.ts"
import { memoryStorage } from "../test/memoryStorage.ts"

const config = { teams: [{ id: "t1", name: "Team 1", players: 2 }, { id: "t2", name: "Team 2", players: 2 }] }
const entry = (n: number, type: string, details: Record<string, unknown> = {}): DebugEntry => ({ ...details, n, t: 5000 + n, type })
const gameStarted = [entry(0, "session", { build: "b" }), entry(1, "game-start", { resumed: false, config, teams: config.teams, bowl: [] })]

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

describe("reportId", () => {
  it("is this phone's id and the game's start, the same every time", () => {
    const storage = memoryStorage()
    const id = reportId(5001, storage)

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-z]+$/)
    expect(reportId(5001, storage)).toBe(id)
    expect(reportId(5002, storage)).not.toBe(id)
    expect(reportId(5001, memoryStorage())).not.toBe(id)
  })
})

describe("sendGameReport", () => {
  it("puts the last game's report, and notes that it was sent", async () => {
    const storage = memoryStorage()
    fetchMock.mockResolvedValue(new Response("{}", { status: 201 }))

    await sendGameReport(gameStarted, storage)

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`https://api.example/reports/${reportId(5001, storage)}`)
    expect(init.method).toBe("PUT")
    expect(JSON.parse(String(init.body))).toMatchObject({ version: 1, build: "b", outcome: "playing" })
    expect(readReportStatus(storage)?.sent).toBe(true)
  })

  it("notes a failure, from the server or the network, without throwing", async () => {
    const storage = memoryStorage()
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 429 }))
    await sendGameReport(gameStarted, storage)
    expect(readReportStatus(storage)?.sent).toBe(false)

    fetchMock.mockRejectedValueOnce(new TypeError("offline"))
    await expect(sendGameReport(gameStarted, storage)).resolves.toBeUndefined()
    expect(readReportStatus(storage)?.sent).toBe(false)
  })

  it("sends nothing without a game", async () => {
    await sendGameReport([entry(0, "session")], memoryStorage())

    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("isReportMoment", () => {
  it("is a round's or the game's end", () => {
    expect(isReportMoment(entry(2, "round-end"), gameStarted)).toBe(true)
    expect(isReportMoment(entry(2, "game-end"), gameStarted)).toBe(true)
    expect(isReportMoment(entry(2, "win"), gameStarted)).toBe(false)
  })

  it("is a confirmed quit of a game still going, not of one that's over", () => {
    const quit = entry(2, "quit", { confirmed: true })
    expect(isReportMoment(quit, [...gameStarted, quit])).toBe(true)
    expect(isReportMoment(entry(2, "quit", { confirmed: false }), gameStarted)).toBe(false)

    const ended = [...gameStarted, entry(2, "game-end")]
    const quitAfter = entry(3, "quit", { confirmed: true })
    expect(isReportMoment(quitAfter, [...ended, quitAfter])).toBe(false)
  })
})
