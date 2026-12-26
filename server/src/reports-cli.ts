// Prints the playtest reports (SB-118) saved in the database at
// DATABASE_PATH, one line per game, grouped by day:
//
//   npm run reports            # the table
//   npm run reports -- --json  # every report in full, as JSON
//
// It only reads, so the server can keep running.
import { config } from "./config.ts"
import { connect, readVersion } from "./db.ts"
import { listReports, type StoredReport } from "./reports.ts"

type Turn = { won?: number, skipped?: number }

// One game as a line: when, how it went, and on what phone.
function describe({ id, report }: StoredReport): string[] {
  const setup = (report.setup ?? {}) as { teamSizes?: number[], timerSeconds?: number }
  const turns = Array.isArray(report.turns) ? report.turns as Turn[] : []
  const scores = Array.isArray(report.scores) ? report.scores as number[][] : []
  const rounds = Math.max(0, ...scores.map((team) => team.length))
  const device = (report.device ?? {}) as { userAgent?: string }
  return [
    new Date(Number(report.startedAt)).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit" }),
    String(report.outcome),
    `${rounds}/3`,
    (setup.teamSizes ?? []).join("+"),
    `${setup.timerSeconds ?? "?"}s`,
    String(turns.length),
    String(turns.reduce((sum, turn) => sum + (turn.won ?? 0), 0)),
    String(turns.reduce((sum, turn) => sum + (turn.skipped ?? 0), 0)),
    String(report.failedRequests ?? 0),
    String(report.errors ?? 0),
    phone(device.userAgent ?? ""),
    id,
  ]
}

// A user agent cut down to the phone and browser.
function phone(userAgent: string): string {
  const device = /iPhone|iPad|Android|Macintosh|Windows|Linux/.exec(userAgent)?.[0] ?? "?"
  const browser = /FxiOS|CriOS|EdgiOS|Firefox|Edg|Chrome|Safari/.exec(userAgent)?.[0] ?? "?"
  return `${device} ${browser}`
}

// The day a report was first sent, like "Sat, 2026-12-26", in this
// computer's time zone.
function dayOf(report: StoredReport): string {
  return new Date(report.createdAt).toLocaleDateString("en-CA", { weekday: "short", year: "numeric", month: "2-digit", day: "2-digit" })
}

const header = ["time", "outcome", "rounds", "teams", "timer", "turns", "won", "skipped", "failed", "errors", "phone", "id"]

function printTable(rows: StoredReport[]) {
  const days = new Map<string, StoredReport[]>()
  for (const row of rows) days.set(dayOf(row), [...(days.get(dayOf(row)) ?? []), row])
  for (const [day, games] of days) {
    console.log(`\n${day}: ${games.length} game${games.length === 1 ? "" : "s"}`)
    console.table(games.map((game) => Object.fromEntries(describe(game).map((cell, i) => [header[i], cell]))))
  }
}

const db = connect(config.databasePath)
if (readVersion(db) < 3) {
  console.error(`${config.databasePath} has no reports table yet: restart the server (or npm run migrate) first.`)
  process.exit(1)
}
const reports = listReports(db)
db.close()

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(reports, null, 2))
} else if (reports.length === 0) {
  console.log("No reports yet.")
} else {
  printTable(reports)
}
