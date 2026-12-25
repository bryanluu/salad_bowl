import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import WordInput from "./WordInput.tsx"
import { copy } from "../copy/en.ts"

function renderInput(value: string, words: string[] = []) {
  const onChange = vi.fn()
  const onAdd = vi.fn()
  render(<WordInput value={value} onChange={onChange} onAdd={onAdd} words={words} />)
  return { onChange, onAdd }
}

const field = () => screen.getByLabelText(copy.wordEntry.inputLabel)
const clearButton = () => screen.queryByRole("button", { name: copy.wordEntry.clearInputButton })

describe("WordInput", () => {
  it("reports what's typed", () => {
    const { onChange } = renderInput("")

    fireEvent.change(field(), { target: { value: "Cats" } })

    expect(onChange).toHaveBeenCalledWith("Cats")
  })

  it("adds a valid prompt on Enter", () => {
    const { onAdd } = renderInput("Cats")

    fireEvent.submit(field())

    expect(onAdd).toHaveBeenCalledOnce()
  })

  it("can't add an empty prompt, and says nothing about it", () => {
    const { onAdd } = renderInput("  ")

    fireEvent.submit(field())

    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("explains why a duplicate can't be added", () => {
    const { onAdd } = renderInput("cats", ["Cats"])

    fireEvent.submit(field())

    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.getByRole("status")).toHaveTextContent(copy.wordEntry.errors.duplicate)
    expect(field()).toHaveAccessibleDescription(copy.wordEntry.errors.duplicate)
  })

  it("offers × to clear the field only when there's something in it", () => {
    renderInput("")
    expect(clearButton()).not.toBeInTheDocument()
  })

  it("clears the field with ×", () => {
    const { onChange } = renderInput("Cats")

    fireEvent.click(clearButton()!)

    expect(onChange).toHaveBeenCalledWith("")
  })
})
