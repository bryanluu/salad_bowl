import { useState } from "react"
import type { Word, WordSource } from "../types.ts"

export function useWordSource(source: WordSource) {
  const [words, setWords] = useState(source.getWords())

  const addWord = (word: Word): boolean => {
    const success = source.addWord(word)
    if (success) setWords(source.getWords())
    return success
  }

  const removeWord = (word: Word): boolean => {
    const success = source.removeWord(word)
    if (success) setWords(source.getWords())
    return success
  }

  const replaceWord = (oldWord: Word, newWord: Word): boolean => {
    const success = source.replaceWord(oldWord, newWord)
    if (success) setWords(source.getWords())
    return success
  }

  return { words, addWord, removeWord, replaceWord, count: words.length }
}

