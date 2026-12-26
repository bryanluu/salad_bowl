// Sends playtest reports (SB-118), started by debug mode (install.ts), so
// only testers' phones send them. A game's report goes at the end of each
// round, at the game's end, and when it's quit, each time replacing the one
// before, so a game left halfway still leaves one behind.
//
// Sending is best-effort: it never throws, and never holds up the game. A
// failed send is tried again at the next round's end, or the next time the
// app opens.

import { onRecord, readLog, type DebugEntry } from "./debugLog.ts"
import { buildGameReport, lastGameEnded } from "./gameReport.ts"
import { apiUrl, requestTimeoutMs } from "../rooms/roomsApi.ts"

// A random id for this phone, so reports from the same phone can be told
// apart from others'. It says nothing about who's holding it.
const DEVICE_KEY = "salad-bowl:report-device"
// Whether the last send worked, for the Playtesting dialog.
const STATUS_KEY = "salad-bowl:report-status"
// Round 3's end and the game's end come together: send once for both.
const SETTLE_MS = 500

export type ReportStatus = { sent: boolean, at: number }

function deviceId(storage: Storage): string {
  try {
    const saved = storage.getItem(DEVICE_KEY)
    if (saved && /^[0-9a-f]{8}$/.test(saved)) return saved
  } catch {
    // Without storage, each load gets a new id.
  }
  const id = [...crypto.getRandomValues(new Uint8Array(4))].map((byte) => byte.toString(16).padStart(2, "0")).join("")
  try {
    storage.setItem(DEVICE_KEY, id)
  } catch {
    // As above.
  }
  return id
}

// A game's id: this phone's, then when the game started, so it's the same
// every time this game's report is sent, reloads included.
export function reportId(startedAt: number, storage: Storage = localStorage): string {
  return `${deviceId(storage)}-${startedAt.toString(36)}`
}

export function readReportStatus(storage: Storage = localStorage): ReportStatus | null {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STATUS_KEY) ?? "null")
    if (typeof parsed === "object" && parsed !== null && typeof (parsed as ReportStatus).sent === "boolean") {
      return parsed as ReportStatus
    }
  } catch {
    // No status.
  }
  return null
}

function saveStatus(sent: boolean, storage: Storage) {
  try {
    storage.setItem(STATUS_KEY, JSON.stringify({ sent, at: Date.now() }))
  } catch {
    // The dialog just won't say.
  }
}

// Sends the report for the log's last game, if it has one.
export async function sendGameReport(log: readonly DebugEntry[] = readLog(), storage: Storage = localStorage): Promise<void> {
  try {
    const report = buildGameReport(log)
    if (!report) return
    const response = await fetch(apiUrl(`/reports/${reportId(report.startedAt, storage)}`), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
    saveStatus(response.ok, storage)
  } catch {
    saveStatus(false, storage)
  }
}

let timer: ReturnType<typeof setTimeout> | undefined

function sendSoon() {
  if (timer !== undefined) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = undefined
    void sendGameReport()
  }, SETTLE_MS)
}

// Whether an entry is a moment to send: a round or the game ending, or a
// game in progress being quit.
export function isReportMoment(entry: DebugEntry, log: readonly DebugEntry[]): boolean {
  if (entry.type === "round-end" || entry.type === "game-end") return true
  if (entry.type !== "quit" || !entry.confirmed) return false
  // The quit is already in the log: look at what came before it.
  return !lastGameEnded(log.filter((logged) => logged.n !== entry.n))
}

// Starts sending reports. Once per page, from debug mode's start-up.
export function watchGameReports(): void {
  onRecord((entry) => {
    if (isReportMoment(entry, readLog())) sendSoon()
  })
  // The last send failed (say the phone was offline): try it again now.
  if (readReportStatus()?.sent === false) sendSoon()
}
