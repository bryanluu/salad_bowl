import { describe, expect, it, vi } from "vitest"
import { fireEvent, screen } from "@testing-library/react"
import StartScreen from "./StartScreen.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

function typeCode(code: string) {
  fireEvent.change(screen.getByLabelText(copy.joinCode.inputLabel), { target: { value: code } })
}

describe("StartScreen", () => {
  it("describes the logo for screen readers", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} />)

    expect(screen.getByRole("img", { name: copy.start.logoAlt })).toBeInTheDocument()
  })

  it("opens How to play for new players", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: copy.howToPlay.startLink }))

    expect(screen.getByRole("dialog", { name: copy.howToPlay.title })).toBeInTheDocument()
  })

  it("says Play, with no way to join, when phones games are off", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} />)

    expect(screen.getByRole("button", { name: copy.start.button })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.start.joinButton })).not.toBeInTheDocument()
  })

  it("offers Host game and Join game when phones games are on", () => {
    const onStart = vi.fn()
    renderWithSound(<StartScreen onStart={onStart} canJoin />)

    fireEvent.click(screen.getByRole("button", { name: copy.start.hostButton }))

    expect(onStart).toHaveBeenCalled()
    expect(screen.getByRole("button", { name: copy.start.joinButton })).toBeInTheDocument()
  })

  it("keeps New game beside Resume, with Join game below", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} onResume={vi.fn()} canJoin />)

    expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.start.newGameButton })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.start.joinButton })).toBeInTheDocument()
  })

  it("opens a code field, and joins with the code as capitals", () => {
    const onJoin = vi.fn()
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin onJoin={onJoin} />)

    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))
    expect(screen.getByLabelText(copy.joinCode.inputLabel)).toHaveFocus()
    typeCode("k b m g")
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))

    expect(onJoin).toHaveBeenCalledWith("KBMG")
  })

  it("keeps Join game in place, with the field opening below it", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin />)
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))

    const join = screen.getByRole("button", { name: copy.start.joinButton })
    const field = screen.getByLabelText(copy.joinCode.inputLabel)
    expect(join).toHaveAttribute("type", "submit")
    expect(join.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("keeps Join in outline, so Host game is the one solid button", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin />)
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))

    expect(screen.getByRole("button", { name: copy.start.joinButton })).toHaveClass("btn--outline")
    expect(screen.getByRole("button", { name: copy.start.hostButton })).toHaveClass("btn--primary")
  })

  it("can't join until the code could be one", () => {
    const onJoin = vi.fn()
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin onJoin={onJoin} />)
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))
    const join = screen.getByRole("button", { name: copy.start.joinButton })

    typeCode("KBM")
    expect(join).toBeDisabled()
    typeCode("KB4G")
    expect(join).toBeDisabled()
    fireEvent.submit(join.closest("form")!)
    expect(onJoin).not.toHaveBeenCalled()

    typeCode("KBMG")
    expect(join).toBeEnabled()
  })

  it("folds back to Join game when the empty field is left", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin />)
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))

    fireEvent.blur(screen.getByLabelText(copy.joinCode.inputLabel))

    expect(screen.queryByLabelText(copy.joinCode.inputLabel)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.start.joinButton })).toBeInTheDocument()
  })

  it("keeps the field open when it has a code, so tapping Join still joins", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} canJoin />)
    fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))
    typeCode("KB")

    fireEvent.blur(screen.getByLabelText(copy.joinCode.inputLabel))

    expect(screen.getByLabelText(copy.joinCode.inputLabel)).toHaveValue("KB")
  })

  it("opens the guest page marked as joined from here", () => {
    vi.useFakeTimers()
    const assign = vi.fn()
    vi.stubGlobal("location", { ...window.location, origin: "https://example.com", assign })
    try {
      renderWithSound(<StartScreen onStart={vi.fn()} canJoin />)
      fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))
      typeCode("KBMG")
      fireEvent.click(screen.getByRole("button", { name: copy.start.joinButton }))
      vi.runAllTimers()

      expect(assign).toHaveBeenCalledWith(expect.stringMatching(/\?room=KBMG.*&from=start$/))
    } finally {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
})
