import type { DatabaseSync } from "node:sqlite"
import { inTransaction } from "./db.ts"

// Playtest reports (SB-118): a summary of one game, sent by a tester's phone
// at each round's end, at the game's end and on Quit, replacing the one
// before. The app builds them without prompts or names.
//
// The endpoint is public, so two limits keep a stranger (or a bug in a loop)
// from filling the disk. Both are generous for a few testers.
// New reports in any 24 hours, from everyone together.
export const maxNewReportsPerDay = 300
// How many times one report can be replaced: a game sends 3 rounds' ends,
// its own end and maybe a Quit, plus a resend after each reload.
export const maxUpdatesPerReport = 20

const dayMs = 24 * 60 * 60 * 1000

export type SaveReportResult =
  | { ok: true; created: boolean }
  | { ok: false; reason: "too-many-reports" | "too-many-updates" }

// Saves a game's report, or replaces the one saved before under the same id.
// `report` is already checked by the route: a JSON object with a build.
export function saveReport(
  db: DatabaseSync,
  id: string,
  build: string,
  report: string,
  now = Date.now(),
): SaveReportResult {
  // One transaction, so two sends at once can't both slip under a limit.
  return inTransaction(db, (): SaveReportResult => {
    const existing = db.prepare("SELECT updates FROM game_reports WHERE id = ?").get(id)

    if (existing) {
      if (Number(existing.updates) >= maxUpdatesPerReport) return { ok: false, reason: "too-many-updates" }
      db.prepare(`
        UPDATE game_reports
        SET build = ?, report = ?, updated_at = ?, updates = updates + 1
        WHERE id = ?
      `).run(build, report, now, id)
      return { ok: true, created: false }
    }

    const recent = db.prepare("SELECT count(*) AS count FROM game_reports WHERE created_at > ?").get(now - dayMs)
    if (Number(recent?.count) >= maxNewReportsPerDay) return { ok: false, reason: "too-many-reports" }
    db.prepare(`
      INSERT INTO game_reports (id, build, report, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, build, report, now, now)
    return { ok: true, created: true }
  })
}

export type StoredReport = {
  id: string
  build: string
  createdAt: number
  updatedAt: number
  updates: number
  report: Record<string, unknown>
}

// Every report, newest first, for npm run reports.
export function listReports(db: DatabaseSync): StoredReport[] {
  return db.prepare(`
    SELECT id, build, created_at, updated_at, updates, report
    FROM game_reports
    ORDER BY created_at DESC
  `).all().map((row) => ({
    id: String(row.id),
    build: String(row.build),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    updates: Number(row.updates),
    report: JSON.parse(String(row.report)) as Record<string, unknown>,
  }))
}
