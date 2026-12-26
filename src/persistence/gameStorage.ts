//
// Framework-agnostic save/load for a single in-progress game, backed by
// localStorage. The storage layer owns the on-disk shape: `currentWord` is
// `null` here (JSON has no `undefined`), and GameplayScreen is the boundary
// that turns `null` back into the `undefined` it uses for "no word in play"
// (see the `initialState` prop there). Everything else round-trips as-is.
//
// All localStorage access is wrapped in try/catch: private mode, quota
// pressure, and disabled storage all surface as throws, and none of them
// should ever take the game down. Saving and clearing fail silently;
// loading returns `null` (and clears a bad entry).
import type { GameConfig, Round, Scores, Team, Word } from "../types.ts"
import { isRecent } from "./recent.ts"
import { record } from "../debug/debugLog.ts"

// Change whenever GameplaySnapshot, GameConfig, or the types they use change
// shape or meaning: an old save is rejected (not migrated), so a change costs
// players one in-progress game, while a missed change can crash on Resume.
// Format: the date of the change, then a word for what changed. Branches
// made on different days can't pick the same version by accident, the way
// two branches could both bump a number from 2 to 3. Saves are only checked
// for an exact match, never compared as older or newer.
export const SAVE_VERSION = "2026-12-26-player-names"
const STORAGE_KEY = "salad-bowl:game"

// The point in a game we can safely resume from — captured at a curtain,
// never mid-turn. `currentWord` is `null` (not `undefined`) for the JSON
// boundary, as noted above.
export type GameplaySnapshot = {
  // Play order, already shuffled (or in config order) for the game.
  teams: Team[]
  round: Round
  // Index into `teams` of the team whose turn is (or is about to be) in play.
  turn: number
  // For each team in `teams`, the index of its player who plays its next
  // turn (SB-72). Kept whether or not the players flag shows it.
  playerUp: number[]
  bowl: Word[]
  currentWord: Word | null
  // Per-team round tally plus the reserved "onTurn" key.
  wonWords: Record<string, Word[]>
  scores: Scores
  turnEnded: boolean
  roundJustEnded: boolean
}

// What's actually stored. `sourceWords` is `source.getWords()` at save time —
// every round refills the bowl from the source, so resuming needs the full
// word list back, not just what's left in the current bowl.
export type SavedGame = GameplaySnapshot & {
  version: string
  config: GameConfig
  sourceWords: Word[]
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

function isTeam(value: unknown): value is Team {
  if (typeof value !== "object" || value === null) return false
  const team = value as Record<string, unknown>
  return typeof team.id === "string"
    && typeof team.name === "string"
    && typeof team.players === "number"
    && (team.playerNames === undefined || isStringArray(team.playerNames))
}

function isTeamArray(value: unknown): value is Team[] {
  return Array.isArray(value) && value.every(isTeam)
}

function isScores(value: unknown): value is Scores {
  if (!Array.isArray(value)) return false
  return value.every((entry) => {
    if (typeof entry !== "object" || entry === null) return false
    const score = entry as Record<string, unknown>
    return typeof score.id === "string"
      && typeof score.name === "string"
      && Array.isArray(score.rounds)
      && score.rounds.every((n) => typeof n === "number")
  })
}

function isWonWords(value: unknown): value is Record<string, Word[]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  return Object.values(value).every(isStringArray)
}

// Also checks the lobby's save (lobbyStorage.ts).
export function isConfig(value: unknown): value is GameConfig {
  if (typeof value !== "object" || value === null) return false
  const config = value as Record<string, unknown>
  return typeof config.totalPlayers === "number"
    && isTeamArray(config.teams)
    && typeof config.timerSeconds === "number"
    && typeof config.wordsPerPlayer === "number"
    && typeof config.shuffleTeamOrder === "boolean"
    && typeof config.hideWordsDuringEntry === "boolean"
    && typeof config.generateAllWords === "boolean"
    && typeof config.collectWordsFromPhones === "boolean"
    && typeof config.limitWordsPerPhone === "boolean"
    && typeof config.useCustomRoomCode === "boolean"
    && typeof config.customRoomCode === "string"
    && (config.playersWithoutDevice === undefined || typeof config.playersWithoutDevice === "number")
}

// Cross-field checks the per-field guards can't see. Cheap on purpose: just
// the invariants whose violation would crash a resumed game.
function isConsistent(game: SavedGame): boolean {
  // Every word still in play came from the full word list.
  const source = new Set(game.sourceWords)
  const inPlay = game.currentWord === null ? game.bowl : [...game.bowl, game.currentWord]
  if (inPlay.length > game.sourceWords.length) return false
  if (!inPlay.every((word) => source.has(word))) return false

  // One score entry per team, keyed by the same ids.
  if (game.scores.length !== game.teams.length) return false
  const teamIds = new Set(game.teams.map((team) => team.id))
  return game.scores.every((score) => teamIds.has(score.id))
}

// Hand-written guard: no schema library. Anything that fails a single check
// is treated as foreign/corrupt and rejected wholesale.
export function isSavedGame(value: unknown): value is SavedGame {
  if (typeof value !== "object" || value === null) return false
  const game = value as Record<string, unknown>

  if (game.version !== SAVE_VERSION) return false
  if (!isConfig(game.config)) return false

  const teams = game.teams
  if (!isTeamArray(teams) || teams.length === 0) return false
  if (game.round !== 1 && game.round !== 2 && game.round !== 3) return false
  const turn = game.turn
  if (
    typeof turn !== "number"
    || !Number.isInteger(turn)
    || turn < 0
    || turn >= teams.length
  ) return false
  const playerUp = game.playerUp
  if (
    !Array.isArray(playerUp)
    || playerUp.length !== teams.length
    || !playerUp.every((index) => Number.isInteger(index) && index >= 0)
  ) return false
  if (!isStringArray(game.bowl)) return false
  if (!isStringArray(game.sourceWords)) return false
  if (!isWonWords(game.wonWords)) return false
  if (!isScores(game.scores)) return false
  if (typeof game.turnEnded !== "boolean") return false
  if (typeof game.roundJustEnded !== "boolean") return false
  if (game.currentWord !== null && typeof game.currentWord !== "string") return false

  return isConsistent(game as SavedGame)
}

// Where a game on screen is: mid-turn, or between turns (a curtain or the
// scoreboard). Set by gameplay as it goes, and cleared whenever it's left on
// purpose (Quit, the logo, Home, finishing). Still set on load means the page
// reloaded or closed mid-game, rather than the game being quit; a quit keeps
// the save too, so the save alone can't tell them apart.
export type Playing = "turn" | "between"

const PLAYING_KEY = "salad-bowl:playing"

export function setPlaying(playing: Playing | null): void {
  try {
    if (playing) localStorage.setItem(PLAYING_KEY, JSON.stringify({ playing, at: Date.now() }))
    else localStorage.removeItem(PLAYING_KEY)
  } catch {
    // Best-effort: without it, a reload just shows the start screen's Resume.
  }
}

// Only while recent (see recent.ts): a game left days ago isn't a reload.
export function wasPlaying(): Playing | null {
  try {
    const marker = JSON.parse(localStorage.getItem(PLAYING_KEY) ?? "null") as unknown
    if (typeof marker !== "object" || marker === null) return null
    const { playing, at } = marker as Record<string, unknown>
    if (!isRecent(at)) return null
    return playing === "turn" || playing === "between" ? playing : null
  } catch {
    return null
  }
}

// A game whose last round is over: its save is the final scores, kept until
// they're left. Only round 3 ends with an empty bowl; earlier rounds refill
// it at once.
export function isFinished(game: SavedGame): boolean {
  return game.round === 3 && game.bowl.length === 0 && game.currentWord === null
}

export function saveGame(game: SavedGame): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(game))
  } catch {
    // Storage unavailable or over quota — saving is best-effort, so a
    // failure just means there's nothing to resume to this session.
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Same as saveGame: clearing is best-effort.
  }
}

export function loadGame(): SavedGame | null {
  let raw: string | null
  try {
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
  if (raw === null) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    // Unparseable — drop it so a fresh game can write over the slot.
    record("save-dropped", { reason: "unreadable" })
    clearGame()
    return null
  }

  if (!isSavedGame(parsed)) {
    record("save-dropped", { reason: "invalid or another version", save: parsed })
    clearGame()
    return null
  }
  return parsed
}
