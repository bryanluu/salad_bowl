import { describe, expect, it } from "vitest"
import { fillWithGeneratedWords } from "./generateWord.ts"
import { LocalWordSource } from "../wordSources/LocalWordSource.ts"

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
