import { X } from "lucide-react"
import type { Word } from "../types.ts"
import { normalizeWord } from "../words/normalizeWord.ts"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

function WordListItem({ word, flagged, onRemove }: { word: Word, flagged: boolean, onRemove: () => void }) {
  return (
    <li className={flagged ? "word-list__item word-list__item--flagged" : "word-list__item"}>
      <span>{word}</span>
      <button className="word-list__remove" type="button" aria-label={copy.wordEntry.removeLabel} onClick={onRemove}>
        <X size={iconSize} aria-hidden="true" />
      </button>
    </li>
  )
}

type WordListProps = {
  words: readonly Word[]
  onRemove: (word: Word) => void
  // Prompts to highlight, like ones another phone already sent. They're
  // matched the way duplicates are, ignoring case and spacing.
  flagged?: readonly Word[]
}

// The prompts typed so far, each with a button to remove it.
function WordList({ words, onRemove, flagged = [] }: WordListProps) {
  const flaggedWords = new Set(flagged.map(normalizeWord))
  return (
    <ul className="word-list">
      {words.map((word) => (
        <WordListItem
          key={word}
          word={word}
          flagged={flaggedWords.has(normalizeWord(word))}
          onRemove={() => onRemove(word)}
        />
      ))}
    </ul>
  )
}

export default WordList
