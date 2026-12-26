import { describe, it, expect, vi, beforeEach } from "vitest"
import { screen, fireEvent } from "@testing-library/react"
import Footer from "./Footer.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { setFlag } from "../test/flags.ts"

// The logo is decorative (aria-hidden, empty alt), so it's invisible to
// ordinary role queries by design — find its images by their `presentation`
// role instead of by class name, so the tests don't care how it's styled.
function logoImages(): HTMLElement[] {
  return screen.queryAllByRole("presentation", { hidden: true })
}

function comesBefore(first: Node, second: Node): boolean {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
}

describe("Footer", () => {
  beforeEach(() => {
    localStorage.clear()
    // Testing is for testers: tests that want it turn debug back on.
    setFlag("debug", false)
  })

  it("offers testers Playtesting on every screen, the start screen too", () => {
    setFlag("debug", true)
    renderWithSound(<Footer showLogo={false} showHelp={false} />)

    fireEvent.click(screen.getByRole("button", { name: copy.footer.playtestLabel }))

    expect(screen.getByRole("dialog", { name: copy.playtest.title })).toBeInTheDocument()
  })

  it("leaves Testing out for players (debug off)", () => {
    renderWithSound(<Footer showLogo={false} />)

    expect(screen.queryByRole("button", { name: copy.footer.playtestLabel })).not.toBeInTheDocument()
  })

  it("leaves Help out where asked: the start screen has its own link", () => {
    renderWithSound(<Footer showLogo={false} showHelp={false} />)

    expect(screen.queryByRole("button", { name: copy.footer.helpLabel })).not.toBeInTheDocument()
  })

  it("opens How to play from Help", () => {
    renderWithSound(<Footer showLogo={false} />)

    fireEvent.click(screen.getByRole("button", { name: copy.footer.helpLabel }))

    expect(screen.getByRole("dialog", { name: copy.howToPlay.title })).toBeInTheDocument()
  })

  it("shows only the SFX toggle before a game starts (no logo, no Quit)", () => {
    renderWithSound(<Footer showLogo={false} onQuit={() => { }} />)

    expect(screen.getByRole("button", { name: copy.footer.soundLabel })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.footer.quitLabel })).not.toBeInTheDocument()
    expect(logoImages()).toHaveLength(0)
  })

  it("toggles sound on and off when SFX is clicked, as a pressed button", () => {
    renderWithSound(<Footer showLogo={false} onQuit={() => { }} />)
    const sfx = screen.getByRole("button", { name: copy.footer.soundLabel })
    expect(sfx).toHaveAttribute("aria-pressed", "true")

    fireEvent.click(sfx)
    expect(sfx).toHaveAttribute("aria-pressed", "false")

    fireEvent.click(sfx)
    expect(sfx).toHaveAttribute("aria-pressed", "true")
  })

  it("starts unpressed when a previous session left sound muted", () => {
    localStorage.setItem("salad-bowl:sound-on", "off")
    renderWithSound(<Footer showLogo={false} onQuit={() => { }} />)

    expect(screen.getByRole("button", { name: copy.footer.soundLabel })).toHaveAttribute("aria-pressed", "false")
  })

  it("shows the logo, SFX toggle and Quit link (in that order) once a game is underway", () => {
    renderWithSound(<Footer showLogo={true} onQuit={() => { }} />)

    const sfx = screen.getByRole("button", { name: copy.footer.soundLabel })
    const quit = screen.getByRole("button", { name: copy.footer.quitLabel })

    expect(logoImages().length).toBeGreaterThan(0)
    for (const image of logoImages()) {
      expect(comesBefore(image, sfx)).toBe(true)
    }
    expect(comesBefore(sfx, quit)).toBe(true)
  })

  it("calls onQuit when the Quit link is clicked", () => {
    const onQuit = vi.fn()
    renderWithSound(<Footer showLogo={true} onQuit={onQuit} />)

    fireEvent.click(screen.getByRole("button", { name: copy.footer.quitLabel }))
    expect(onQuit).toHaveBeenCalledTimes(1)
  })

  it("quits from the logo during a game, like the Quit link, and says so", () => {
    const onQuit = vi.fn()
    renderWithSound(<Footer showLogo={true} onQuit={onQuit} />)

    fireEvent.click(screen.getByRole("button", { name: copy.footer.quitLogoLabel }))

    expect(onQuit).toHaveBeenCalledTimes(1)
    // The faces inside are decoration: the button's name says what it does.
    expect(screen.queryAllByRole("img")).toHaveLength(0)
  })

  it("links the logo to the start screen when there's no game to quit", () => {
    renderWithSound(<Footer showLogo={true} homeHref="https://example.com/salad_bowl/" />)

    expect(screen.getByRole("link", { name: copy.footer.homeLabel })).toHaveAttribute("href", "https://example.com/salad_bowl/")
    expect(screen.queryByRole("button", { name: copy.footer.quitLabel })).not.toBeInTheDocument()
  })
})
