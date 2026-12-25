// Debug mode's start-up (SB-86), run once by main.tsx when the `debug` flag
// is on, and never otherwise. Records the session, listens for what the game
// itself doesn't see (errors, the page hiding, going offline), times every
// server request, and puts `saladBowlDebug` in the console.
//
// Every listener only records: none prevents a default or changes a value,
// and fetch is wrapped to time requests, returning exactly what the real
// fetch returns.

import { clearLog, markSaved, readLog, record, saveNow, type DebugEntry } from "./debugLog.ts"
import { parseLog, restoreCheckpoint, summary, timeline } from "./report.ts"
import { flags } from "../flags.ts"

export type DebugConsole = {
  // Every entry, oldest first.
  log: () => readonly DebugEntry[]
  // The rest read this device's log, or another's: pass its download, as
  // the parsed array or the JSON text.
  // Prints the game as readable lines, and returns them.
  timeline: (from?: LogSource) => string[]
  // Prints totals per turn and per prompt, and returns them.
  summary: (from?: LogSource) => ReturnType<typeof summary>
  // Puts checkpoint n (its number in the timeline) back and reloads there.
  restore: (n: number, from?: LogSource) => boolean
  // Saves the log as a JSON file.
  download: () => void
  clear: () => void
}

type LogSource = readonly DebugEntry[] | string

// The log to read: this device's, or one given in the console.
function logFrom(from?: LogSource): readonly DebugEntry[] {
  if (from === undefined) return readLog()
  if (typeof from !== "string") return from
  const parsed = parseLog(from)
  if (!parsed) throw new Error("That isn't a debug log: pass a download's JSON, or its parsed array.")
  return parsed
}

declare global {
  interface Window {
    saladBowlDebug?: DebugConsole
  }
}

// The log as a JSON file to download, named for when it was taken.
export function downloadLog(): void {
  const blob = new Blob([JSON.stringify(readLog(), null, 1)], { type: "application/json" })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = `salad-bowl-debug-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
  link.click()
  markSaved()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

// This build's script, which changes with every deploy: enough to tell
// which version a log came from.
function buildId(): string {
  const script = [...document.scripts].map((s) => s.src).find((src) => /\/assets\/index-/.test(src))
  return script?.split("/").pop() ?? "dev"
}

function recordSession() {
  record("session", {
    build: buildId(),
    url: location.href,
    userAgent: navigator.userAgent,
    language: navigator.language,
    screen: { width: screen.width, height: screen.height, pixelRatio: devicePixelRatio },
    viewport: { width: innerWidth, height: innerHeight },
    installed: matchMedia("(display-mode: standalone)").matches,
    touch: navigator.maxTouchPoints,
    flags: { ...flags },
  })
}

function listen() {
  addEventListener("error", (event) => {
    record("error", { message: event.message, source: `${event.filename}:${event.lineno}:${event.colno}`, stack: event.error?.stack })
  })
  addEventListener("unhandledrejection", (event) => {
    const reason = event.reason as { message?: unknown, stack?: unknown } | undefined
    record("error", { message: String(reason?.message ?? reason), stack: reason?.stack, unhandledRejection: true })
  })
  document.addEventListener("visibilitychange", () => {
    record("visibility", { state: document.visibilityState })
    // The page may not come back: write the log now.
    if (document.visibilityState === "hidden") saveNow()
  })
  addEventListener("pagehide", () => {
    record("page-hide")
    saveNow()
  })
  addEventListener("online", () => record("online"))
  addEventListener("offline", () => record("offline"))
}

// Times each request: its method, address, status and duration. Bodies are
// left out.
function timeFetch() {
  const realFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now()
    const method = init?.method ?? (input instanceof Request ? input.method : "GET")
    const url = input instanceof Request ? input.url : String(input)
    try {
      const response = await realFetch(input, init)
      record("fetch", { method, url, status: response.status, ms: Math.round(performance.now() - started) })
      return response
    } catch (error) {
      record("fetch", { method, url, error: String(error), ms: Math.round(performance.now() - started) })
      throw error
    }
  }
}

function exposeConsole() {
  window.saladBowlDebug = {
    log: readLog,
    timeline: (from) => {
      const lines = timeline(logFrom(from))
      console.log(lines.join("\n"))
      return lines
    },
    summary: (from) => {
      const totals = summary(logFrom(from))
      console.table(totals.turns)
      console.table(totals.prompts)
      return totals
    },
    restore: (n, from) => {
      const restored = restoreCheckpoint(logFrom(from), n, from === undefined ? "this device" : "console")
      saveNow()
      if (restored) location.reload()
      else console.warn(`Entry ${n} isn't a checkpoint with a game save.`)
      return restored
    },
    download: downloadLog,
    clear: clearLog,
  }
}

export function installDebug(): void {
  if (!flags.debug) return
  try {
    recordSession()
    listen()
    timeFetch()
    exposeConsole()
  } catch {
    // Debug mode is best-effort: the game starts regardless.
  }
}
