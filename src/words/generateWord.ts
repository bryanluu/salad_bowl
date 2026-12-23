import { faker } from "@faker-js/faker"
import type { Word, WordSource } from "../types.ts"
import { normalizeWord } from "./normalizeWord.ts"
import { partyPrompts } from "./partyPrompts.ts"

// Made-up prompts, only for when every hand-picked one is used: a bowl can
// hold up to 450 (30 players × 15), more than the list has.
type GeneratedWordType = {
  word: () => string;
  animal: () => string;
  books: () => string;
  musician: () => string;
  food: () => string;
}

const pickRandomWord: GeneratedWordType = {
  word: () => faker.word.adjective() + " " + faker.word.noun(),
  animal: () => faker.animal.type(),
  books: () => faker.book.series(),
  musician: () => faker.music.artist(),
  food: () => {
    const choice = Math.floor(Math.random() * 3)
    switch (choice) {
      case 0:
        return faker.food.meat()
      case 1:
        return faker.food.fruit()
      case 2:
        return faker.food.vegetable()
      default:
        return ""
    }
  },
}

function pickFrom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

function makeUpWord(): Word {
  const kinds = Object.keys(pickRandomWord) as Array<keyof GeneratedWordType>
  return pickRandomWord[pickFrom(kinds)]()
}

// A random prompt that isn't already in the list: a hand-picked one while
// any are left, then a made-up one.
export function generateNewWord(existing: readonly Word[]): Word {
  // Normalized once, so each check is a lookup: a full bowl is checked
  // against the whole list, and that adds up when filling 450.
  const taken = new Set(existing.map(normalizeWord))
  const unused = partyPrompts.filter((prompt) => !taken.has(normalizeWord(prompt)))
  if (unused.length > 0) return pickFrom(unused)
  let generated
  do {
    generated = makeUpWord()
  } while (normalizeWord(generated) === "" || taken.has(normalizeWord(generated)))
  return generated
}

// Fills the rest of the bowl with generated prompts: for "Randomly generate
// all prompts?", and for a phones game that starts before the bowl is full.
export function fillWithGeneratedWords(source: WordSource): void {
  while (source.count() < source.maxWords) {
    source.addWord(generateNewWord(source.getWords()))
  }
}
