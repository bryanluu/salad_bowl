// Focuses a field with the caret after its text, ready to change the end of
// a prompt, as a tap at the end of a word would.
export function focusAtEnd(input: HTMLInputElement | null) {
  if (!input) return
  input.focus()
  input.setSelectionRange(input.value.length, input.value.length)
}
