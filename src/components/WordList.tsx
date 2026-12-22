import { X } from "lucide-react"
import type { Word } from "../types.ts"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

function WordListItem({ word, onRemove }: { word: Word, onRemove: () => void }) {
  return (
    <li className="word-list__item">
      <span>{word}</span>
      <button className="word-list__remove" type="button" aria-label={copy.wordEntry.removeLabel} onClick={onRemove}>
        <X size={iconSize} aria-hidden="true" />
      </button>
    </li>
  )
}

// The prompts typed so far, each with a button to remove it.
function WordList({ words, onRemove }: { words: readonly Word[], onRemove: (word: Word) => void }) {
  return (
    <ul className="word-list">
      {words.map((word) => <WordListItem key={word} word={word} onRemove={() => onRemove(word)} />)}
    </ul>
  )
}

export default WordList
