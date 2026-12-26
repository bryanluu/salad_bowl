import type { Team } from "../types.ts"

// The longest player name setup takes (SB-107).
export const maxPlayerNameLength = 20

// SB-107: the name the host gave a team's player (index from 0), or
// undefined to fall back to their number. Blank names don't count.
export function playerName(team: Team, index: number): string | undefined {
  const name = team.playerNames?.[index]?.trim()
  return name ? name : undefined
}

// SB-115: players are numbered through the teams in setup's order, so each
// number names one player: with teams of 3 and 2, Team 1 has players 1-3 and
// Team 2 has 4-5. teams in setup's order (not the shuffled play order), and
// index from 0 within the team.
export function playerNumber(teams: readonly Team[], teamId: string, index: number): number {
  let before = 0
  for (const team of teams) {
    if (team.id === teamId) return before + index + 1
    before += team.players
  }
  return index + 1
}

// SB-116: who player `number` is (counted through the teams, from 1): their
// team and their index in it, or undefined past the last player.
export function playerAt(teams: readonly Team[], number: number): { team: Team, index: number } | undefined {
  let before = 0
  for (const team of teams) {
    if (number <= before + team.players) return number > before ? { team, index: number - before - 1 } : undefined
    before += team.players
  }
  return undefined
}
