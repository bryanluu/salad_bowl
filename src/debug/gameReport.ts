// Playtest reports (SB-118): a summary of one game, built from the debug log
// and sent to the server (see reportSender.ts), so Bryan can see how testers'
// games went without asking for their logs.
//
// A report never holds prompts or names, team or player (the 2026-12-26
// privacy decision): teams are their place in setup's order, and players
// their number.

import type { DebugEntry } from "./debugLog.ts"
import { summary } from "./report.ts"
import type { GameConfig, Team } from "../types.ts"

// The format's version. The server refuses others, so change both together.
export const REPORT_VERSION = 1

export type ReportTurn = {
  round: number
  // The team's place in setup's order, from 0.
  team: number
  // The player's number, when the players flag named one.
  player?: number
  seconds: number
  won: number
  skipped: number
}

export type GameReport = {
  version: typeof REPORT_VERSION
  // The app's build, from the session it was played in.
  build: string
  // When the game started, in milliseconds since 1970.
  startedAt: number
  // Over (the final scores showed), quit, or still going as far as this
  // phone knows.
  outcome: "finished" | "quit" | "playing"
  // How many times the page reloaded and the game resumed.
  reloads: number
  device: {
    userAgent: string
    language: string
    screen: unknown
    viewport: unknown
    installed: boolean
  } | null
  flags: Record<string, boolean> | null
  // This game's A/B draw, with A/B testing on.
  variants: Record<string, boolean> | null
  setup: {
    teamSizes: number[]
    timerSeconds: number
    wordsPerPlayer: number
    shuffleTeamOrder: boolean
    hideWordsDuringEntry: boolean
    generateAllWords: boolean
    collectWordsFromPhones: boolean
    limitWordsPerPhone: boolean
    // How many players were given a name, not the names.
    namedPlayers: number
  }
  bowlSize: number
  // Prompts that came from phones, when the game used them.
  promptsFromPhones: number | null
  // The order teams played in, as their places in setup's order.
  teamOrder: number[]
  turns: ReportTurn[]
  // Each team's score in each round so far, in setup's order.
  scores: number[][]
  // Server requests that failed while setting up and playing, not counting
  // the reports themselves.
  failedRequests: number
  // Errors the page caught.
  errors: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isNewGame = (entry: DebugEntry) => entry.type === "game-start" && !entry.resumed

// Whether the log's last game has ended, so a Quit after it isn't news.
export function lastGameEnded(log: readonly DebugEntry[]): boolean {
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].type === "game-end") return true
    if (isNewGame(log[i])) return false
  }
  return true
}

// The report for the log's last game, or null when it has no game.
export function buildGameReport(log: readonly DebugEntry[]): GameReport | null {
  const start = log.findLastIndex(isNewGame)
  if (start < 0) return null
  const gameStart = log[start]
  const config = gameStart.config as GameConfig
  if (!isRecord(config) || !Array.isArray(config.teams)) return null
  const game = log.slice(start)

  // What came before it in the same game: its setup, the lobby, the draw.
  const previousGame = log.findLastIndex((entry, i) => i < start && isNewGame(entry))
  const lead = log.slice(previousGame + 1, start)
  const setupAt = lead.findLastIndex((entry) => entry.type === "setup")
  const sinceSetup = [...(setupAt >= 0 ? lead.slice(setupAt) : []), ...game]
  const session = log.findLast((entry) => entry.type === "session")
  const variants = lead.findLast((entry) => entry.type === "ab-variants")?.variants
  const fromPhones = lead.findLast((entry) => entry.type === "start-from-phones")?.words

  const teamIndex = (name: unknown) => config.teams.findIndex((team) => team.name === name)
  const lastRoundEnd = game.findLast((entry) => entry.type === "round-end")
  const scores = config.teams.map((): number[] => [])
  if (Array.isArray(lastRoundEnd?.scores)) {
    for (const score of lastRoundEnd.scores as { team?: unknown, rounds?: unknown }[]) {
      const index = teamIndex(score.team)
      if (index >= 0 && Array.isArray(score.rounds)) scores[index] = score.rounds.map(Number)
    }
  }

  return {
    version: REPORT_VERSION,
    build: typeof session?.build === "string" ? session.build : "unknown",
    startedAt: gameStart.t,
    outcome: game.some((entry) => entry.type === "game-end") ? "finished"
      : game.some((entry) => entry.type === "quit" && entry.confirmed) ? "quit"
        : "playing",
    reloads: game.filter((entry) => entry.type === "game-start" && entry.resumed).length,
    device: session ? {
      userAgent: String(session.userAgent),
      language: String(session.language),
      screen: session.screen,
      viewport: session.viewport,
      installed: Boolean(session.installed),
    } : null,
    flags: isRecord(session?.flags) ? session.flags as Record<string, boolean> : null,
    variants: isRecord(variants) ? variants as Record<string, boolean> : null,
    setup: {
      teamSizes: config.teams.map((team) => team.players),
      timerSeconds: config.timerSeconds,
      wordsPerPlayer: config.wordsPerPlayer,
      shuffleTeamOrder: config.shuffleTeamOrder,
      hideWordsDuringEntry: config.hideWordsDuringEntry,
      generateAllWords: config.generateAllWords,
      collectWordsFromPhones: config.collectWordsFromPhones,
      limitWordsPerPhone: config.limitWordsPerPhone,
      namedPlayers: config.teams.reduce((count, team) =>
        count + (team.playerNames ?? []).slice(0, team.players).filter((name) => name.trim()).length, 0),
    },
    bowlSize: Array.isArray(gameStart.bowl) ? gameStart.bowl.length : 0,
    promptsFromPhones: Array.isArray(fromPhones) ? fromPhones.length : null,
    teamOrder: Array.isArray(gameStart.teams) ? (gameStart.teams as Team[]).map((team) => teamIndex(team.name)) : [],
    turns: summary(game).turns.map(({ round, team, player, seconds, won, skipped }) => ({
      round, team: teamIndex(team), ...(player === undefined ? {} : { player }), seconds, won, skipped,
    })),
    scores,
    failedRequests: sinceSetup.filter((entry) =>
      entry.type === "fetch"
      && !String(entry.url).includes("/reports/")
      && (entry.error !== undefined || Number(entry.status) >= 500)).length,
    errors: game.filter((entry) => entry.type === "error").length,
  }
}
