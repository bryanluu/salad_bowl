import { flags, unpublishedFeatures, type FeatureName, type Flags } from "./flags.ts"
import { record } from "./debug/debugLog.ts"

// A/B testing (SB-104): with the abTest flag on, each new game turns every
// flag here on or off at random, whatever its own switch says, so the
// variants can be compared with players. The debug log records each game's
// draw ("ab-variants"), and a reload mid-game keeps it.
//
// The draw is every feature the build doesn't turn on (SB-111): add a flag,
// and it's tested; publish it, and it's out.
export function abFlags(): FeatureName[] {
  return unpublishedFeatures()
}

const STORAGE_KEY = "salad-bowl:ab-variants"

export type Variants = Partial<Flags>

// Each A/B flag on or off, as a coin toss.
export function drawVariants(random: () => number = Math.random): Variants {
  return Object.fromEntries(abFlags().map((name) => [name, random() < 0.5]))
}

// This game's draw, once there is one: the Playtesting dialog shows it.
let current: Variants | null = null

export function currentVariants(): Variants | null {
  return current
}

// No draw yet, as when the app starts. For tests.
export function forgetAbVariants(): void {
  current = null
}

function apply(variants: Variants) {
  const used: Variants = {}
  for (const name of abFlags()) {
    const on = variants[name]
    if (typeof on === "boolean") flags[name] = used[name] = on
  }
  current = used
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
