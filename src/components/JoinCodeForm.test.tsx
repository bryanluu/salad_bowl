import { describe, expect, it, vi } from "vitest"
import { fireEvent, screen } from "@testing-library/react"
import JoinCodeForm from "./JoinCodeForm.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

function field(): HTMLInputElement {
  return screen.getByLabelText(copy.joinCode.inputLabel) as HTMLInputElement
}

function type(value: string) {
  fireEvent.change(field(), { target: { value } })
}

describe("JoinCodeForm", () => {
  it("counts the letters against the longest code, green once there are enough", () => {
    renderWithSound(<JoinCodeForm onJoin={vi.fn()} />)
    expect(screen.getByText(copy.joinCode.count(0, 8))).not.toHaveClass("join-code__count--enough")

    type("ABC")
    expect(screen.getByText(copy.joinCode.count(3, 8))).not.toHaveClass("join-code__count--enough")

    type("ABCD")
    expect(screen.getByText(copy.joinCode.count(4, 8))).toHaveClass("join-code__count--enough")
  })

  it("stops at 8 letters, not counting spaces typed as it's read out", () => {
    renderWithSound(<JoinCodeForm onJoin={vi.fn()} />)

    type("a b c d e f g h i j")

    expect(field()).toHaveValue("ABCDEFGH")
  })

  it("tells screen readers how long a code is", () => {
    renderWithSound(<JoinCodeForm onJoin={vi.fn()} />)

    expect(field()).toHaveAccessibleDescription(copy.joinCode.lengthHint(4, 8))
  })
})
