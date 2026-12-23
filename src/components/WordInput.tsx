import type { Ref } from "react"
import { Plus } from "lucide-react"
import { maxWordLength, minWordLength, type Word } from "../types.ts"
import { validateWord } from "../validation/validateWord.ts"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

type WordInputProps = {
  // The prompt being typed. The parent holds it, so it can fill it in too
  // (the Generate button) and clear it after adding.
  value: Word
  onChange: (value: Word) => void
  // Called only when the prompt is valid.
  onAdd: () => void
  // The prompts already added, to catch duplicates.
  words: readonly Word[]
  inputRef?: Ref<HTMLInputElement>
  // Lets the parent move focus to +, e.g. after generating a prompt.
  addButtonRef?: Ref<HTMLButtonElement>
  // Locks +, like while the list is being saved. The field stays open, so
  // the next prompt can be typed and the phone's keyboard doesn't close.
  addDisabled?: boolean
  // Called on Escape, like to stop editing a prompt.
  onCancel?: () => void
}

// The prompt field, its + button and the reason a prompt can't be added.
function WordInput({ value, onChange, onAdd, words, inputRef, addButtonRef, addDisabled = false, onCancel }: WordInputProps) {
  const validation = validateWord(value, words)
  const showError = !validation.ok && validation.reason !== "empty"

  return (
    <>
      <form className="input-add" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="word-input">
          {copy.wordEntry.inputLabel}
        </label>
        <input
          className="input"
          id="word-input"
          type="text"
          placeholder={copy.wordEntry.placeholder}
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === "Escape" && onCancel) onCancel() }}
          aria-describedby={showError ? "word-input-error" : undefined}
          aria-invalid={!validation.ok}
          value={value}
          minLength={minWordLength}
          maxLength={maxWordLength}
          ref={inputRef}
          required
        />
        <button
          className="btn btn--secondary btn--icon"
          type="submit"
          ref={addButtonRef}
          aria-label={copy.wordEntry.addButton}
          onClick={() => validation.ok && !addDisabled && onAdd()}
          disabled={!validation.ok || addDisabled}
        >
          <Plus size={iconSize} aria-hidden="true" />
        </button>
      </form>

      {showError && (
        <p className="input-add__error" id="word-input-error" role="status">
          {copy.wordEntry.errors[validation.reason]}
        </p>
      )}
    </>
  )
}

export default WordInput
