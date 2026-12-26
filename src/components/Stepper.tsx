import { useState, type KeyboardEvent } from "react"
import { Minus, Plus } from "lucide-react"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"

interface StepperProps {
  /** Human-readable name of what this stepper controls, e.g. "total players".
   *  Used to build the field's and the buttons' aria-labels. */
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  /** A unit shown after the number in its field, e.g. "s" for a timer. */
  unit?: string
  onChange: (value: number) => void
}

// What a typed number becomes: within min and max, and on a step counted
// from min (or from 0 when there's no min), so a timer stays on its 15s.
function settle(typed: number, { min, max, step }: { min: number, max: number, step: number }): number {
  const base = Number.isFinite(min) ? min : 0
  const stepped = base + Math.round((typed - base) / step) * step
  return Math.min(max, Math.max(min, stepped))
}

// − and + caps around a field the number can also be typed into (SB-105).
function Stepper({
  label,
  value,
  min = -Infinity,
  max = Infinity,
  step = 1,
  unit,
  onChange,
}: StepperProps) {
  const { play } = useSoundEffects()
  // What's being typed, or null when the field shows the value.
  const [draft, setDraft] = useState<string | null>(null)

  function decrement() {
    play("press")
    onChange(Math.max(min, value - step))
  }

  function increment() {
    play("press")
    onChange(Math.min(max, value + step))
  }

  // Blank or not a number goes back to the value.
  function commit() {
    if (draft === null) return
    const typed = Number.parseInt(draft, 10)
    setDraft(null)
    if (Number.isNaN(typed)) return
    const settled = settle(typed, { min, max, step })
    if (settled !== value) onChange(settled)
  }

  // Enter would submit the form around it: it only finishes the number.
  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return
    e.preventDefault()
    e.currentTarget.blur()
  }

  return (
    <div className="stepper">
      <button
        className="stepper__btn stepper__btn--decrease"
        type="button"
        onClick={decrement}
        aria-label={copy.stepper.decreaseLabel(label)}
        disabled={value <= min}
      >
        <Minus size={iconSize} aria-hidden="true" />
      </button>
      <label className="stepper__field">
        <input
          className="stepper__value"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          enterKeyHint="done"
          aria-label={copy.stepper.valueLabel(label)}
          value={draft ?? String(value)}
          onFocus={(e) => { setDraft(String(value)); e.currentTarget.select() }}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
          onBlur={commit}
          onKeyDown={handleKeyDown}
        />
        {unit && <span className="stepper__unit" aria-hidden="true">{unit}</span>}
      </label>
      <button
        className="stepper__btn stepper__btn--increase"
        type="button"
        onClick={increment}
        aria-label={copy.stepper.increaseLabel(label)}
        disabled={value >= max}
      >
        <Plus size={iconSize} aria-hidden="true" />
      </button>
    </div>
  )
}

export default Stepper
