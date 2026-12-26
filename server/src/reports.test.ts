import { beforeEach, describe, expect, it } from "vitest"
import type { DatabaseSync } from "node:sqlite"
import { openDatabase } from "./db.ts"
import { listReports, maxNewReportsPerDay, maxUpdatesPerReport, saveReport } from "./reports.ts"

let db: DatabaseSync

beforeEach(() => {
  db = openDatabase(":memory:")
})

function stored(id: string) {
  return db.prepare("SELECT build, report, created_at, updated_at, updates FROM game_reports WHERE id = ?").get(id)
}

describe("saveReport", () => {
  it("saves a new report", () => {
    expect(saveReport(db, "game-1", "index-a.js", '{"round":1}', 1000)).toEqual({ ok: true, created: true })

    expect(stored("game-1")).toEqual({
      build: "index-a.js", report: '{"round":1}', created_at: 1000, updated_at: 1000, updates: 0,
    })
  })

  it("replaces a report sent again, keeping when it was first sent", () => {
    saveReport(db, "game-1", "index-a.js", '{"round":1}', 1000)

    expect(saveReport(db, "game-1", "index-a.js", '{"round":2}', 2000)).toEqual({ ok: true, created: false })
    expect(stored("game-1")).toEqual({
      build: "index-a.js", report: '{"round":2}', created_at: 1000, updated_at: 2000, updates: 1,
    })
  })

  it("stops replacing a report after the limit", () => {
    saveReport(db, "game-1", "dev", "{}", 0)
    for (let i = 0; i < maxUpdatesPerReport; i++) saveReport(db, "game-1", "dev", "{}", i)

    expect(saveReport(db, "game-1", "dev", '{"late":true}', 99)).toEqual({ ok: false, reason: "too-many-updates" })
    expect(stored("game-1")?.report).toBe("{}")
  })

  it("stops taking new reports after the day's limit, until a day has passed", () => {
    const day = 24 * 60 * 60 * 1000
    for (let i = 0; i < maxNewReportsPerDay; i++) saveReport(db, `game-${i}`, "dev", "{}", day + i)

    expect(saveReport(db, "one-more", "dev", "{}", day + 1000)).toEqual({ ok: false, reason: "too-many-reports" })
    // Existing reports can still be replaced.
    expect(saveReport(db, "game-0", "dev", "{}", day + 1000)).toEqual({ ok: true, created: false })
    // A day after the first ones, there's room again.
    expect(saveReport(db, "one-more", "dev", "{}", 2 * day + 1)).toEqual({ ok: true, created: true })
  })
})

describe("listReports", () => {
  it("lists every report, newest first, with its JSON parsed", () => {
    saveReport(db, "older", "a", '{"outcome":"finished"}', 1000)
    saveReport(db, "newer", "b", '{"outcome":"quit"}', 2000)
    saveReport(db, "older", "a", '{"outcome":"finished","late":true}', 3000)

    expect(listReports(db)).toEqual([
      { id: "newer", build: "b", createdAt: 2000, updatedAt: 2000, updates: 0, report: { outcome: "quit" } },
      { id: "older", build: "a", createdAt: 1000, updatedAt: 3000, updates: 1, report: { outcome: "finished", late: true } },
    ])
  })
})
