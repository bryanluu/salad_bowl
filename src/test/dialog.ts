import { fireEvent, screen, within } from "@testing-library/react"
import { copy } from "../copy/en.ts"

// The question open in the app's own dialog (ConfirmDialog), or null.
export function openQuestion(): HTMLElement | null {
  return screen.queryByRole("alertdialog")
}

// Answers the open question, checking it asked message when given.
export function answerQuestion(yes: boolean, message?: string) {
  const dialog = message === undefined
    ? screen.getByRole("alertdialog")
    : screen.getByRole("alertdialog", { name: message })
  fireEvent.click(within(dialog).getByRole("button", { name: yes ? copy.dialog.ok : copy.dialog.cancel }))
}
