import type { Ref } from "react"
import { Dice5, Plus } from "lucide-react"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

type GenerateButtonProps = {
  // True while the field holds the prompt this button just generated: the
  // next press adds it.
  armed: boolean
  onGenerate: () => void
  onAdd: () => void
  disabled?: boolean
  buttonRef?: Ref<HTMLButtonElement>
}

// Two presses, like the curtains between turns: the first puts a random
// prompt in the field, the second adds it. Focus stays here throughout, so
// a run of random prompts is press, press, press, press.
function GenerateButton({ armed, onGenerate, onAdd, disabled = false, buttonRef }: GenerateButtonProps) {
  return (
    <button
      // A new element when it changes style, so it doesn't fade between them.
      key={armed ? "add" : "generate"}
      className={armed ? "btn btn--primary" : "btn btn--secondary"}
      type="button"
      ref={buttonRef}
      onClick={armed ? onAdd : onGenerate}
      disabled={disabled}
    >
      {armed
        ? <>{copy.wordEntry.addGeneratedButton} <Plus size={iconSize} aria-hidden="true" /></>
        : <>{copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" /></>}
    </button>
  )
}

export default GenerateButton
