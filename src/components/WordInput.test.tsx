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

describe("WordInput", () => {
  it("reports what's typed", () => {
    const { onChange } = renderInput("")

    fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: "Cats" } })

    expect(onChange).toHaveBeenCalledWith("Cats")
  })

  it("adds a valid prompt", () => {
    const { onAdd } = renderInput("Cats")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))

    expect(onAdd).toHaveBeenCalledOnce()
  })

  it("can't add an empty prompt, and says nothing about it", () => {
    renderInput("  ")

    expect(screen.getByRole("button", { name: copy.wordEntry.addButton })).toBeDisabled()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("explains why a duplicate can't be added", () => {
    renderInput("cats", ["Cats"])

    expect(screen.getByRole("button", { name: copy.wordEntry.addButton })).toBeDisabled()
    expect(screen.getByRole("status")).toHaveTextContent(copy.wordEntry.errors.duplicate)
    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toHaveAccessibleDescription(copy.wordEntry.errors.duplicate)
  })
})
