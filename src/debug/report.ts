// Reading the debug log (SB-86): a timeline to read through a game, totals
// per turn and per prompt, and restoring a checkpoint to replay from it.

import { detailsOf, isEntry, record, type DebugEntry } from "./debugLog.ts"
import { isFinished, isSavedGame, saveGame, setPlaying, type SavedGame } from "../persistence/gameStorage.ts"
import { clearLobby } from "../persistence/lobbyStorage.ts"
import { clearEntry } from "../persistence/entryStorage.ts"
import { clearSetup } from "../persistence/setupStorage.ts"

function clock(seconds: unknown): string {
  if (typeof seconds !== "number") return "-:--"
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}

export function time(t: number): string {
  return new Date(t).toLocaleTimeString([], { hour12: false })
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}

// The game as readable lines, one per entry, like
// "#212 20:41:05 R1 T2 0:41 Team 2 Got it: TAYLOR SWIFT (6.2s)".
// R is the round, T the turn within it, and the clock the turn's time left.
// After a resumed game, the turn shows as T? until the next round: a save
// knows whose turn it is, not how many have gone.
export function timeline(log: readonly DebugEntry[]): string[] {
  let round = 0
  let turn = 0
  // When the prompt in play was shown, for how long each one took.
  let shownAt: number | undefined
  return log.map((entry) => {
    const { n, t, type } = entry
    const d = entry as Record<string, unknown>
    if (type === "round-start") { round = Number(d.round); turn = 1 }
    if (type === "turn-start") turn += 1
    if (type === "game-start" && !d.resumed) { round = 0; turn = 0 }
    if (type === "game-start" && d.resumed) { round = Number(d.round); turn = NaN }
    const where = round > 0 ? `R${round} T${Number.isNaN(turn) ? "?" : turn} ` : ""
    const took = shownAt === undefined ? "" : ` (${seconds(t - shownAt)})`
    const head = `#${n} ${time(t)} ${where}`
    let line: string
    switch (type) {
      case "prompt":
        shownAt = t
        line = `${head}Shown: ${String(d.word).toUpperCase()} (${d.bowlLeft} left in the bowl)`
        break
      case "win":
        line = `${head}${clock(d.timeLeft)} ${d.team} Got it: ${String(d.word).toUpperCase()}${took}`
        break
      case "skip":
        line = `${head}${clock(d.timeLeft)} ${d.team} Skipped: ${String(d.word).toUpperCase()}${took}`
        break
      case "skip-blocked":
        line = `${head}${clock(d.timeLeft)} Skip refused, last prompt: ${String(d.word).toUpperCase()}`
        break
      case "expiry":
        line = `${head}0:00 Time's up for ${d.team} on ${String(d.word).toUpperCase()}${took}`
        shownAt = undefined
        break
      case "input":
        line = `${head}Input: ${d.action} by ${d.via}${typeof d.dx === "number" ? ` (dragged ${Math.round(d.dx)}px)` : ""}`
        break
      case "checkpoint":
        line = `${head}Checkpoint saved (restore with saladBowlDebug.restore(${n}))`
        break
      case "screen":
        line = `${head}Screen: ${d.screen}`
        break
      case "round-start":
        line = `${head}Round ${d.round} begins: ${d.team}`
        break
      case "turn-start":
        line = `${head}Turn begins: ${d.team}`
        break
      case "round-end":
        line = `${head}Round ${d.round} over: ${JSON.stringify(d.scores)}`
        break
      case "fetch":
        line = `${head}${d.method} ${d.url} → ${d.status ?? d.error} in ${d.ms}ms`
        break
      default: {
        const details = JSON.stringify(detailsOf(entry))
        line = `${head}${type}${details === "{}" ? "" : ` ${details}`}`
      }
    }
    return line.replace(/ +$/, "")
  })
}

export type TurnSummary = {
  round: number
  team: string
  // The player's number (SB-72), when the log has it.
  player?: number
  // Wall-clock length, from its first prompt to time up, the round's end, a
  // reload, or the end of the log. Against the timer's length, it shows how
  // far the timer drifted (or how long the page was hidden).
  seconds: number
  won: number
  skipped: number
}

export type PromptSummary = {
  word: string
  // Total time on screen, in seconds, over every time it was shown.
  seconds: number
  shown: number
  skipped: number
  wonBy: string[]
}

// Totals per turn and per prompt, across the whole log (for one game, clear
// the log before it, or pass a slice).
export function summary(log: readonly DebugEntry[]): { turns: TurnSummary[], prompts: PromptSummary[] } {
  const turns: TurnSummary[] = []
  const prompts = new Map<string, PromptSummary>()
  let turn: (TurnSummary & { from: number }) | undefined
  let shown: { word: string, at: number } | undefined

  function prompt(word: string): PromptSummary {
    let entry = prompts.get(word)
    if (!entry) {
      entry = { word, seconds: 0, shown: 0, skipped: 0, wonBy: [] }
      prompts.set(word, entry)
    }
    return entry
  }
  function closeShown(at: number) {
    if (!shown) return
    prompt(shown.word).seconds += (at - shown.at) / 1000
    shown = undefined
  }
  function closeTurn(at: number) {
    if (!turn) return
    const { from, ...done } = turn
    turns.push({ ...done, seconds: Math.round((at - from) / 100) / 10 })
    turn = undefined
  }

  for (const entry of log) {
    const d = entry as Record<string, unknown>
    switch (entry.type) {
      case "round-start":
      case "turn-start":
        closeTurn(entry.t)
        turn = { round: Number(d.round), team: String(d.team), from: entry.t, seconds: 0, won: 0, skipped: 0 }
        if (typeof d.player === "number") turn.player = d.player
        break
      case "prompt":
        closeShown(entry.t)
        shown = { word: String(d.word), at: entry.t }
        prompt(shown.word).shown += 1
        break
      case "win":
        closeShown(entry.t)
        if (turn) turn.won += 1
        prompt(String(d.word)).wonBy.push(String(d.team))
        break
      case "skip":
        closeShown(entry.t)
        if (turn) turn.skipped += 1
        prompt(String(d.word)).skipped += 1
        break
      case "expiry":
      case "round-end":
      case "session": // a reload ends the turn too (it starts again)
        closeShown(entry.t)
        closeTurn(entry.t)
        break
    }
  }
  // A turn still going at the end of the log.
  const last = log[log.length - 1]
  if (last) {
    closeShown(last.t)
    closeTurn(last.t)
  }
  for (const entry of prompts.values()) entry.seconds = Math.round(entry.seconds * 10) / 10
  return { turns, prompts: [...prompts.values()] }
}

// A log read from a file or pasted text, such as another device's download:
// its entries, or null if it isn't a debug log at all.
export function parseLog(text: string): DebugEntry[] | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  if (!Array.isArray(parsed)) return null
  const entries = parsed.filter(isEntry)
  return entries.length > 0 || parsed.length === 0 ? entries : null
}

export type Checkpoint = DebugEntry & { save: SavedGame }

// The checkpoints this build can restore, oldest first. A save from a build
// with another SAVE_VERSION is left out: the game would refuse it.
export function checkpoints(log: readonly DebugEntry[]): Checkpoint[] {
  return log.filter((entry): entry is Checkpoint => entry.type === "checkpoint" && isSavedGame(entry.save))
}

// The checkpoints by game, newest game first and newest checkpoint first in
// each: the ones most likely wanted. `started` is when its game started, if
// the log goes back that far.
export function checkpointsByGame(log: readonly DebugEntry[]): { started?: number, checkpoints: Checkpoint[] }[] {
  const games: { started?: number, checkpoints: Checkpoint[] }[] = [{ checkpoints: [] }]
  const restorable = new Set(checkpoints(log))
  for (const entry of log) {
    if (entry.type === "game-start" && !entry.resumed) games.push({ started: entry.t, checkpoints: [] })
    if (restorable.has(entry as Checkpoint)) games[games.length - 1].checkpoints.unshift(entry as Checkpoint)
  }
  return games.filter((game) => game.checkpoints.length > 0).reverse()
}

// Where a checkpoint is in its game, for picking one, like
// "#17 · Round 1 · Team 2 up next". Short, to fit a phone's select: the
// select's groups say when each game started.
export function describeCheckpoint({ n, save }: Checkpoint): string {
  const team = save.teams[save.turn]?.name ?? ""
  const where = isFinished(save) ? "Final scores"
    : save.roundJustEnded ? `Scores after round ${save.round - 1}`
      : save.currentWord === null ? `Round ${save.round} · ${team} begins`
        : `Round ${save.round} · ${team} up next`
  return `#${n} · ${where}`
}

// Puts checkpoint n back as the game save, as if the game had just reached
// it, so a reload goes straight to that moment. The log can be this
// device's or another's. Returns false if entry n isn't a checkpoint with a
// valid save. Doesn't reload: the caller does.
export function restoreCheckpoint(log: readonly DebugEntry[], n: number, source = "this device"): boolean {
  const entry = checkpoints(log).find((e) => e.n === n)
  if (!entry) return false
  record("restore", { checkpoint: n, source })
  // Anything a reload would come back to before a game goes first.
  clearLobby()
  clearEntry()
  clearSetup()
  saveGame(entry.save)
  setPlaying("between")
  return true
}
