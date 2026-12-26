import type { Team } from "../types.ts"

// The longest player name setup takes (SB-107).
export const maxPlayerNameLength = 20

// SB-107: the name the host gave a team's player (index from 0), or
// undefined to fall back to their number. Blank names don't count.
export function playerName(team: Team, index: number): string | undefined {
  const name = team.playerNames?.[index]?.trim()
  return name ? name : undefined
}
