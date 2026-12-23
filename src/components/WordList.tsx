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
  disabled: boolean
}

function WordListItem({ word, flagged, onEdit, onRemove, disabled }: WordListItemProps) {
  return (
    <li className={flagged ? "word-list__item word-list__item--flagged" : "word-list__item"}>
      <button className="word-list__edit" type="button" aria-label={copy.wordEntry.editLabel(word)}
        onClick={onEdit} disabled={disabled}>
        {word}
      </button>
      <button className="word-list__remove" type="button" aria-label={copy.wordEntry.removeLabel}
        onClick={onRemove} disabled={disabled}>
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
  // Locks editing and removing, like while the list is being saved.
  disabled?: boolean
}

// The prompts typed so far, each with a button to remove it.
function WordList({ words, onEdit, onRemove, flagged = [], disabled = false }: WordListProps) {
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
          disabled={disabled}
        />
      ))}
    </ul>
  )
}

export default WordList
