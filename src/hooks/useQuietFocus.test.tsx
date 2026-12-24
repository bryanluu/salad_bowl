import { describe, expect, it } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { useQuietFocus } from "./useQuietFocus.ts"

function Button() {
  return <button type="button" autoFocus {...useQuietFocus()}>Go</button>
}

describe("useQuietFocus", () => {
  it("keeps the focus, quiet until a key is pressed", () => {
    render(<Button />)
    const button = screen.getByRole("button", { name: "Go" })

    expect(button).toHaveFocus()
    expect(button).toHaveAttribute("data-quiet-focus")

    fireEvent.keyDown(window, { key: "Tab" })
    expect(button).not.toHaveAttribute("data-quiet-focus")
  })
})
