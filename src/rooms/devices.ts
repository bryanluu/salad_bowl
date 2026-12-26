import { flags } from "../flags.ts"
import type { GameConfig } from "../types.ts"

// SB-108: how many players have no device of their own, as setup's Other
// devices says. Never all of them besides the host: someone has to be there
// to add prompts. None without the sharedPhones flag.
export function playersWithoutDevice(config: Pick<GameConfig, "totalPlayers" | "playersWithoutDevice">): number {
  if (!flags.sharedPhones) return 0
  const otherPlayers = Math.max(1, config.totalPlayers - 1)
  return Math.min(config.playersWithoutDevice ?? 0, otherPlayers - 1)
}
