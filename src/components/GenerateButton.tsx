import type { Ref } from "react"
import { Check, Dice5, Plus } from "lucide-react"
import { copy } from "../copy/en.ts"
import { iconSize } from "./iconSize.ts"

// What the button under the prompt field does:
// - "generate": the field is empty; it puts a random prompt in it.
// - "add-generated": the field holds the prompt it just generated; it adds
//   it, so a run of random prompts is press, press, press, press.
// - "add": something was typed; it adds that.
// - "save": a prompt is being changed in its row; it saves the change.
export type PromptButtonMode = "generate" | "add-generated" | "add" | "save"

type GenerateButtonProps = {
  mode: PromptButtonMode
  onGenerate: () => void
  onAdd: () => void
  disabled?: boolean
  buttonRef?: Ref<HTMLButtonElement>
}

// The one button for filling the bowl, under the prompt field. Adding is a
// green outline, so it doesn't look like Done, the screen's solid button.
function GenerateButton({ mode, onGenerate, onAdd, disabled = false, buttonRef }: GenerateButtonProps) {
  const generating = mode === "generate"
  return (
    <button
      // A new element when it changes style, so it doesn't fade between them.
      key={generating ? "generate" : "add"}
      className={generating ? "btn btn--secondary" : "btn btn--outline"}
      type="button"
      ref={buttonRef}
      onClick={generating ? onGenerate : onAdd}
      disabled={disabled}
    >
      {generating
        ? <>{copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" /></>
        : mode === "save"
        ? <>{copy.wordEntry.saveEditButton} <Check size={iconSize} aria-hidden="true" /></>
        : <>
          {mode === "add-generated" ? copy.wordEntry.addGeneratedButton : copy.wordEntry.addButton}
          {" "}<Plus size={iconSize} aria-hidden="true" />
        </>}
    </button>
  )
}

export default GenerateButton
