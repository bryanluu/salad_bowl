import { describe, expect, it } from "vitest"
import { soundLevels, soundStart, sounds } from "./sounds.ts"

describe("soundStart", () => {
  it("starts just before the first sound, past the silence", () => {
    const samples = new Float32Array(48000)
    samples[4800] = 0.2 // 0.1 s in, at 48 kHz

    // Less 5 ms, so the attack isn't cut.
    expect(soundStart([samples], 48000)).toBeCloseTo(0.095)
  })

  it("takes the earliest sound across channels", () => {
    const left = new Float32Array(1000)
    const right = new Float32Array(1000)
    left[500] = 0.5
    right[200] = -0.5

    expect(soundStart([left, right], 1000)).toBeCloseTo(0.195)
  })

  it("ignores noise below -50 dBFS", () => {
    const samples = new Float32Array(1000).fill(0.001)
    samples[300] = 0.5

    expect(soundStart([samples], 1000)).toBeCloseTo(0.295)
  })

  it("starts at 0 when the sound starts at once, or is silent throughout", () => {
    const loud = new Float32Array(100).fill(0.5)

    expect(soundStart([loud], 1000)).toBe(0)
    expect(soundStart([new Float32Array(100)], 1000)).toBe(0)
  })
})

describe("soundLevels", () => {
  it("has a level for every sound, and keeps them modest", () => {
    expect(Object.keys(soundLevels).sort()).toEqual(Object.keys(sounds).sort())
    for (const level of Object.values(soundLevels)) {
      expect(Math.abs(level)).toBeLessThanOrEqual(12)
    }
  })
})
