import { flags, type FlagName, type Flags } from "./flags.ts"
import { record } from "./debug/debugLog.ts"

// A/B testing (SB-104): with the abTest flag on, each new game turns every
// flag here on or off at random, whatever its own switch says, so the
// variants can be compared with players. The debug log records each game's
// draw ("ab-variants"), and a reload mid-game keeps it.
//
// Add a flag here when it's one of two ways to play, both fine to ship.
export const abFlags: readonly FlagName[] = ["editInPlace", "rankScores"]

const STORAGE_KEY = "salad-bowl:ab-variants"

export type Variants = Partial<Flags>

// Each A/B flag on or off, as a coin toss.
export function drawVariants(random: () => number = Math.random): Variants {
  return Object.fromEntries(abFlags.map((name) => [name, random() < 0.5]))
}

function apply(variants: Variants) {
  for (const name of abFlags) {
    if (typeof variants[name] === "boolean") flags[name] = variants[name]
  }
}

// A new game's setup is done: draw its variants, use and keep them.
export function startAbGame(random: () => number = Math.random, storage: Storage = window.localStorage): void {
  if (!flags.abTest) return
  const variants = drawVariants(random)
  apply(variants)
  record("ab-variants", { variants })
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(variants))
  } catch {
    // Best-effort: a reload would just use the flags' own switches.
  }
}

// At start-up: the last game's variants, so a reload mid-game plays on
// with the same ones.
export function restoreAbVariants(storage: Storage = window.localStorage): void {
  if (!flags.abTest) return
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null")
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) apply(parsed as Variants)
  } catch {
    // Unreadable: the flags' own switches stand.
  }
}
