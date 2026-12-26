import type { ReactNode } from "react"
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
  // Tapping a prompt's text: the parent opens the field in its place.
  onEdit: (word: Word) => void
  onRemove: (word: Word) => void
  // Prompts to highlight, like ones another phone already sent. They're
  // matched the way duplicates are, ignoring case and spacing.
  flagged?: readonly Word[]
  // Locks editing and removing, like while the list is being saved.
  disabled?: boolean
  // The prompt field (WordInput), with the editInPlace flag: right under
  // the list, like its next row, so new prompts land just above it and the
  // list grows downward. Outside the list itself, so screen readers count
  // only prompts. While a prompt is being edited, it takes that prompt's
  // row instead. Without it, the list is the prompts alone.
  field?: ReactNode
  editing?: Word | null
}

// The prompts typed so far, each with a button to remove it, and the field
// for the next one (or the one being changed).
function WordList({ words, onEdit, onRemove, flagged = [], disabled = false, field, editing = null }: WordListProps) {
  const flaggedWords = new Set(flagged.map(normalizeWord))
  const list = (
    <ul className="word-list">
      {words.map((word) => word === editing
        ? <li key={`editing:${word}`} className="word-list__field word-list__field--editing">{field}</li>
        : <WordListItem
          key={word}
          word={word}
          flagged={flaggedWords.has(normalizeWord(word))}
          onEdit={() => onEdit(word)}
          onRemove={() => onRemove(word)}
          disabled={disabled}
        />)}
    </ul>
  )
  if (field === undefined) return list
  return (
    <div className="word-list-group">
      {list}
      {editing === null && field &&
        <div className="word-list__field">{field}</div>}
    </div>
  )
}

export default WordList
