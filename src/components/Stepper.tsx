import { Minus, Plus } from "lucide-react"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"

interface StepperProps {
  /** Human-readable name of what this stepper controls, e.g. "total players".
   *  Used to build the decrement/increment aria-labels. */
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  /** Optional formatter for the displayed value, e.g. (s) => `${s}s` for a timer. */
  formatValue?: (value: number) => string
  onChange: (value: number) => void
}

function Stepper({
  label,
  value,
  min = -Infinity,
  max = Infinity,
  step = 1,
  formatValue = String,
  onChange,
}: StepperProps) {
  const { play } = useSoundEffects()

  function decrement() {
    play("press")
    onChange(Math.max(min, value - step))
  }

  function increment() {
    play("press")
    onChange(Math.min(max, value + step))
  }

  return (
    <div className="stepper">
      <button
        className="stepper__btn"
        type="button"
        onClick={decrement}
        aria-label={copy.stepper.decreaseLabel(label)}
        disabled={value <= min}
      >
        <Minus size={iconSize} aria-hidden="true" />
      </button>
      <span className="stepper__value">{formatValue(value)}</span>
      <button
        className="stepper__btn"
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
