import { useEffect, useId, useRef } from "react"
import { copy } from "../copy/en.ts"

type ConfirmDialogProps = {
  message: string
  onAnswer: (yes: boolean) => void
}

// An OK/Cancel question, drawn by the app instead of window.confirm. The
// browser's own dialog froze the page and, on iOS, paused audio: pressing
// its OK didn't count as a press on the page, so the sounds for the answer
// were lost or came late. Here OK and Cancel are ordinary buttons.
//
// A modal <dialog>: the page behind can't be used while it's open, and Esc
// cancels. So does a press on the backdrop around it.
function ConfirmDialog({ message, onAnswer }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const messageId = useId()

  useEffect(function openAsModal() {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="confirm"
      role="alertdialog"
      aria-labelledby={messageId}
      // Esc: answered Cancel, closed by React rather than the browser.
      onCancel={(event) => { event.preventDefault(); onAnswer(false) }}
      onClick={(event) => { if (event.target === event.currentTarget) onAnswer(false) }}
    >
      <p className="confirm__message" id={messageId}>{message}</p>
      <div className="confirm__actions">
        <button className="btn btn--secondary" type="button" onClick={() => onAnswer(false)}>
          {copy.dialog.cancel}
        </button>
        <button className="btn btn--primary" type="button" onClick={() => onAnswer(true)} autoFocus>
          {copy.dialog.ok}
        </button>
      </div>
    </dialog>
  )
}

export default ConfirmDialog
