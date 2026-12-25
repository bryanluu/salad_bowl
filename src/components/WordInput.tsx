import type { Ref } from "react"
import { X } from "lucide-react"
import { maxWordLength, minWordLength, type Word } from "../types.ts"
import { validateWord } from "../validation/validateWord.ts"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

type WordInputProps = {
  // The prompt being typed. The parent holds it, so it can fill it in too
  // (the Generate button) and clear it after adding.
  value: Word
  onChange: (value: Word) => void
  // Called only when the prompt is valid: on Enter. The button under the
  // field adds too (GenerateButton).
  onAdd: () => void
  // The prompts already added, to catch duplicates.
  words: readonly Word[]
  inputRef?: Ref<HTMLInputElement>
  // Locks adding, like while the list is being saved. The field stays
  // open, so the next prompt can be typed and the keyboard doesn't close.
  addDisabled?: boolean
  // Given while a prompt is being edited: Escape stops editing, putting it
  // back as it was.
  onCancel?: () => void
  // The × stops editing too, rather than clearing the field: when the
  // field is in the prompt's own row (the editInPlace flag).
  cancelInField?: boolean
}

// The prompt field, an × to clear it, and the reason a prompt can't be
// added.
function WordInput({ value, onChange, onAdd, words, inputRef, addDisabled = false, onCancel, cancelInField = false }: WordInputProps) {
  const validation = validateWord(value, words)
  const showError = !validation.ok && validation.reason !== "empty"

  return (
    <>
      <form
        className="input-add"
        onSubmit={(event) => {
          event.preventDefault()
          if (validation.ok && !addDisabled) onAdd()
        }}
      >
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
        {/* In the field, at its end. While editing in a prompt's row, it
            stops editing. Otherwise it clears the field, only when there's
            something to clear, and goes back to it, ready for the next
            prompt. */}
        {onCancel && cancelInField
          ? <button
            className="input-add__clear"
            type="button"
            aria-label={copy.wordEntry.cancelEditButton}
            onClick={onCancel}
          >
            <X size={iconSize} aria-hidden="true" />
          </button>
          : value !== "" &&
          <button
            className="input-add__clear"
            type="button"
            aria-label={copy.wordEntry.clearInputButton}
            onClick={() => {
              onChange("")
              if (inputRef && typeof inputRef === "object") inputRef.current?.focus()
            }}
          >
            <X size={iconSize} aria-hidden="true" />
          </button>}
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
