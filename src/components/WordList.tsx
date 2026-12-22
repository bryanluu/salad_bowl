import { X } from "lucide-react"
import type { Word } from "../types.ts"
import { normalizeWord } from "../words/normalizeWord.ts"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

type WordListItemProps = {
  word: Word
  flagged: boolean
  onEdit: () => void
  onRemove: () => void
}

function WordListItem({ word, flagged, onEdit, onRemove }: WordListItemProps) {
  return (
    <li className={flagged ? "word-list__item word-list__item--flagged" : "word-list__item"}>
      <button className="word-list__edit" type="button" aria-label={copy.wordEntry.editLabel(word)} onClick={onEdit}>
        {word}
      </button>
      <button className="word-list__remove" type="button" aria-label={copy.wordEntry.removeLabel} onClick={onRemove}>
        <X size={iconSize} aria-hidden="true" />
      </button>
    </li>
  )
}

type WordListProps = {
  words: readonly Word[]
  // Tapping a prompt's text: the parent takes it off the list and puts it
  // back in the field to change.
  onEdit: (word: Word) => void
  onRemove: (word: Word) => void
  // Prompts to highlight, like ones another phone already sent. They're
  // matched the way duplicates are, ignoring case and spacing.
  flagged?: readonly Word[]
}

// The prompts typed so far, each with a button to remove it.
function WordList({ words, onEdit, onRemove, flagged = [] }: WordListProps) {
  const flaggedWords = new Set(flagged.map(normalizeWord))
  return (
    <ul className="word-list">
      {words.map((word) => (
        <WordListItem
          key={word}
          word={word}
          flagged={flaggedWords.has(normalizeWord(word))}
          onEdit={() => onEdit(word)}
          onRemove={() => onRemove(word)}
        />
      ))}
    </ul>
  )
}

export default WordList
