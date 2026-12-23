import { describe, expect, it } from "vitest"
import { fillWithGeneratedWords, generateNewWord } from "./generateWord.ts"
import { partyPrompts } from "./partyPrompts.ts"
import { normalizeWord } from "./normalizeWord.ts"
import { minWordLength, maxWordLength } from "../types.ts"
import { LocalWordSource } from "../wordSources/LocalWordSource.ts"

describe("partyPrompts", () => {
  it("has no duplicates, even with different capitals", () => {
    const normalized = partyPrompts.map(normalizeWord)

    expect(new Set(normalized).size).toBe(partyPrompts.length)
  })

  it("only has prompts that fit the field", () => {
    const misfits = partyPrompts.filter((prompt) => prompt.length < minWordLength || prompt.length > maxWordLength)

    expect(misfits).toEqual([])
  })
})

describe("generateNewWord", () => {
  it("picks a hand-picked prompt", () => {
    expect(partyPrompts).toContain(generateNewWord([]))
  })

  it("never picks one that's already in", () => {
    const allButOne = partyPrompts.slice(1)

    expect(generateNewWord(allButOne)).toBe(partyPrompts[0])
  })

  it("makes one up once every hand-picked prompt is in", () => {
    const generated = generateNewWord(partyPrompts)

    expect(partyPrompts.map(normalizeWord)).not.toContain(normalizeWord(generated))
    expect(generated.trim()).not.toBe("")
  })

  it("fills the biggest bowl (30 players × 15) with all different prompts", () => {
    const bowl: string[] = []
    while (bowl.length < 450) bowl.push(generateNewWord(bowl))

    expect(new Set(bowl.map(normalizeWord)).size).toBe(450)
  })
})

describe("fillWithGeneratedWords", () => {
  it("fills the rest of the bowl, keeping the prompts already in it", () => {
    const source = new LocalWordSource(20)
    source.addWord("Pineapple")
    source.addWord("Volcano")

    fillWithGeneratedWords(source)

    expect(source.count()).toBe(20)
    expect(source.getWords().slice(0, 2)).toEqual(["Pineapple", "Volcano"])
  })

  it("leaves a full bowl alone", () => {
    const source = new LocalWordSource(1)
    source.addWord("Pineapple")

    fillWithGeneratedWords(source)

    expect(source.getWords()).toEqual(["Pineapple"])
  })
})
