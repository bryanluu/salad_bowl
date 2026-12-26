import { describe, expect, it, vi } from "vitest"
import { fireEvent, screen, within } from "@testing-library/react"
import HowToPlayDialog from "./HowToPlayDialog.tsx"
import { copy } from "../copy/en.ts"
import { setFlag } from "../test/flags.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

function dialog() {
  return screen.getByRole("dialog", { name: copy.howToPlay.title })
}

describe("HowToPlayDialog", () => {
  it("explains each round, by its name and what to do", () => {
    renderWithSound(<HowToPlayDialog onClose={vi.fn()} />)

    for (const round of [1, 2, 3] as const) {
      const { label, instructions } = copy.gameplay.round[round]
      expect(within(dialog()).getByText(copy.gameplay.roundLabel(round, label))).toBeInTheDocument()
      expect(within(dialog()).getByText(instructions)).toBeInTheDocument()
    }
  })

  it("mentions guests' phones only when phones games are on", () => {
    const { unmount } = renderWithSound(<HowToPlayDialog onClose={vi.fn()} />)
    expect(within(dialog()).getByText(copy.howToPlay.setup(true)[1])).toBeInTheDocument()
    unmount()

    setFlag("phones", false)
    renderWithSound(<HowToPlayDialog onClose={vi.fn()} />)
    expect(within(dialog()).getByText(copy.howToPlay.setup(false)[1])).toBeInTheDocument()
  })

  it("closes from its button, Esc, or a press around it", () => {
    const onClose = vi.fn()
    renderWithSound(<HowToPlayDialog onClose={onClose} />)

    fireEvent.click(screen.getByRole("button", { name: copy.howToPlay.closeButton }))
    fireEvent(dialog(), new Event("cancel", { cancelable: true }))
    fireEvent.click(dialog())
    fireEvent.click(within(dialog()).getByText(copy.howToPlay.intro)) // inside: stays open

    expect(onClose).toHaveBeenCalledTimes(3)
  })
})
