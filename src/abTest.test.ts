import { beforeEach, describe, expect, it } from "vitest"
import { abFlags, drawVariants, restoreAbVariants, startAbGame } from "./abTest.ts"
import { flags } from "./flags.ts"
import { clearLog, readLog } from "./debug/debugLog.ts"
import { setFlag } from "./test/flags.ts"
import { memoryStorage } from "./test/memoryStorage.ts"

// Every A/B flag off, then a coin that always lands the same way.
const heads = () => 0
const tails = () => 0.9

describe("A/B testing", () => {
  beforeEach(() => {
    clearLog()
    setFlag("abTest", true)
    for (const name of abFlags) setFlag(name, false)
  })

  it("draws each A/B flag on or off", () => {
    expect(drawVariants(heads)).toEqual(Object.fromEntries(abFlags.map((name) => [name, true])))
    expect(drawVariants(tails)).toEqual(Object.fromEntries(abFlags.map((name) => [name, false])))
  })

  it("does nothing without the abTest flag", () => {
    setFlag("abTest", false)
    startAbGame(heads, memoryStorage())
    expect(abFlags.map((name) => flags[name])).toEqual(abFlags.map(() => false))
  })

  it("uses a new game's draw, and records it", () => {
    startAbGame(heads, memoryStorage())

    expect(abFlags.map((name) => flags[name])).toEqual(abFlags.map(() => true))
    expect(readLog()).toEqual([expect.objectContaining({ type: "ab-variants", variants: drawVariants(heads) })])
  })

  it("keeps the game's draw through a reload", () => {
    const storage = memoryStorage()
    startAbGame(heads, storage)
    for (const name of abFlags) setFlag(name, false) // as the page loads again

    restoreAbVariants(storage)

    expect(abFlags.map((name) => flags[name])).toEqual(abFlags.map(() => true))
  })

  it("ignores a bad saved draw", () => {
    restoreAbVariants(memoryStorage({ "salad-bowl:ab-variants": "not json" }))
    restoreAbVariants(memoryStorage({ "salad-bowl:ab-variants": '{"rankScores":"yes"}' }))
    expect(flags.rankScores).toBe(false)
  })
})
