import { type Word, type WordSource, minWordLength, maxWordLength } from "../types.ts"
import { normalizeWord } from "../words/normalizeWord.ts"

export class LocalWordSource implements WordSource {
  private words: Word[] = []
  maxWords: number

  constructor(maxWords: number) {
    this.maxWords = maxWords
  }

  addWord(word: Word): boolean {
    if (!this.accepts(word, this.words)) return false
    const isFull = (this.words.length >= this.maxWords)
    if (isFull) return false

    this.words.push(word)
    return true
  }

  replaceWord(oldWord: Word, newWord: Word): boolean {
    const index = this.words.findIndex((w) => w === oldWord)
    if (index === -1) return false
    const others = this.words.filter((_w, i) => i !== index)
    if (!this.accepts(newWord, others)) return false

    this.words[index] = newWord
    return true
  }

  // Whether a word could join these others: not empty, not a duplicate, and
  // a length the game allows.
  private accepts(word: Word, others: readonly Word[]): boolean {
    const normalized = normalizeWord(word)
    if (normalized === "") return false
    const isDuplicate = others.some((w) => normalizeWord(w) === normalized)
    if (isDuplicate) return false
    const isShort = (normalized.length < minWordLength)
    if (isShort) return false
    const isLong = (normalized.length > maxWordLength)
    if (isLong) return false
    return true
  }

  removeWord(word: Word): boolean {
    const index = this.words.findIndex((w) => w === word)
    if (index === -1) return false
    this.words.splice(index, 1)
    return true
  }

  getWords(): readonly Word[] {
    // ensures state refresh on every call since this is always a new array
    return [...this.words]
  }

  count(): number {
    return this.words.length
  }
}

