import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import WordList from "./WordList.tsx"
import { copy } from "../copy/en.ts"

describe("WordList", () => {
  it("lists the prompts in order", () => {
    render(<WordList words={["Cats", "Dogs"]} onEdit={vi.fn()} onRemove={vi.fn()} />)

    const items = screen.getAllByRole("listitem")
    expect(items.map((item) => item.textContent)).toEqual(["Cats", "Dogs"])
  })

  it("removes the prompt whose button was pressed", () => {
    const onRemove = vi.fn()
    render(<WordList words={["Cats", "Dogs"]} onEdit={vi.fn()} onRemove={onRemove} />)

    const dogs = screen.getAllByRole("listitem")[1]
    fireEvent.click(within(dogs).getByRole("button", { name: copy.wordEntry.removeLabel }))

    expect(onRemove).toHaveBeenCalledWith("Dogs")
  })

  it("edits the prompt whose text was tapped", () => {
    const onEdit = vi.fn()
    render(<WordList words={["Cats", "Dogs"]} onEdit={onEdit} onRemove={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Dogs") }))

    expect(onEdit).toHaveBeenCalledWith("Dogs")
  })
})
