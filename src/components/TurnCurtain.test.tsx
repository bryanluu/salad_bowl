import { afterEach, beforeEach, describe, it, expect, vi } from "vitest"
import { screen, fireEvent, act } from "@testing-library/react"
import TurnCurtain from "./TurnCurtain.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { installFakeAudio, unlockAudio } from "../test/fakeAudio.ts"

const { turnCurtain } = copy.gameplay

describe("TurnCurtain", () => {
  it("shows the turn-over title and next-player prompt mid-round", () => {
    renderWithSound(
      <TurnCurtain
        correctCount={4}
        nextTeamName="Red Team"
        roundEnded={false}
        round={1}
        onNext={vi.fn()}
      />
    )

    expect(screen.getByRole("heading", { name: turnCurtain.turnOverLabel })).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent(turnCurtain.resultLabel(4))
    expect(screen.getByText(turnCurtain.readyPrompt("Red Team"))).toBeInTheDocument()
    expect(screen.getByRole("button", { name: turnCurtain.goButton(false) })).toBeInTheDocument()
  })

  it("shows the round-over title and hides the next-player prompt when the round ended", () => {
    renderWithSound(
      <TurnCurtain
        correctCount={7}
        nextTeamName="Blue Team"
        roundEnded={true}
        round={2}
        onNext={vi.fn()}
      />
    )

    expect(screen.getByRole("heading", { name: turnCurtain.roundOverLabel(2) })).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent(turnCurtain.resultLabel(7))
    expect(screen.queryByText(turnCurtain.readyPrompt("Blue Team"))).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: turnCurtain.goButton(true) })).toBeInTheDocument()
  })

  describe("double press", () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    function renderCurtain() {
      const onNext = vi.fn()
      renderWithSound(
        <TurnCurtain
          correctCount={0}
          nextTeamName="Red Team"
          roundEnded={false}
          round={1}
          onNext={onNext}
        />
      )
      // Past the presses that belong to the end of the turn.
      act(() => { vi.advanceTimersByTime(500) })
      return { onNext, button: screen.getByRole("button", { name: turnCurtain.goButton(false) }) }
    }

    it("sounds a light press on the first press, and a tap on the second", async () => {
      const audio = installFakeAudio()
      try {
        const { button } = renderCurtain()
        await unlockAudio()

        fireEvent.click(button, { detail: 1 })
        expect(audio.plays("press")).toBe(1)
        expect(audio.plays("tap")).toBe(0)

        fireEvent.click(button, { detail: 2 })
        expect(audio.plays("tap")).toBe(1)
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it("asks for another press after the first, and goes on the second", () => {
      const { onNext, button } = renderCurtain()

      fireEvent.click(button, { detail: 1 })
      expect(onNext).not.toHaveBeenCalled()
      expect(button).toHaveAccessibleName(turnCurtain.pressAgainButton(false))
      expect(button).toHaveClass("turn-curtain__continue--armed")

      fireEvent.click(button, { detail: 2 })
      expect(onNext).toHaveBeenCalledTimes(1)
    })

    it("forgets the first press if the second doesn't come", () => {
      const { onNext, button } = renderCurtain()

      fireEvent.click(button, { detail: 1 })
      act(() => { vi.advanceTimersByTime(3000) })
      expect(button).toHaveAccessibleName(turnCurtain.goButton(false))

      fireEvent.click(button, { detail: 1 })
      expect(onNext).not.toHaveBeenCalled()
    })

    it("forgets the first press when the app is left", () => {
      const { onNext, button } = renderCurtain()

      fireEvent.click(button, { detail: 1 })
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" })
      act(() => { document.dispatchEvent(new Event("visibilitychange")) })
      // Back in the app, before the 3 seconds would have run out.
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" })
      act(() => { document.dispatchEvent(new Event("visibilitychange")) })

      expect(button).toHaveAccessibleName(turnCurtain.goButton(false))
      fireEvent.click(button, { detail: 1 })
      expect(onNext).not.toHaveBeenCalled()
    })

    it("ignores presses as it appears, which belong to the turn's end", () => {
      const onNext = vi.fn()
      renderWithSound(
        <TurnCurtain
          correctCount={0}
          nextTeamName="Red Team"
          roundEnded={false}
          round={1}
          onNext={onNext}
        />
      )
      const button = screen.getByRole("button", { name: turnCurtain.goButton(false) })

      fireEvent.click(button, { detail: 1 })
      fireEvent.click(button, { detail: 2 })

      expect(onNext).not.toHaveBeenCalled()
      expect(button).toHaveAccessibleName(turnCurtain.goButton(false))
    })
  })

  it("takes two presses from the keyboard too, and is focused for Enter", () => {
    vi.useFakeTimers()
    const onNext = vi.fn()

    renderWithSound(
      <TurnCurtain
        correctCount={0}
        nextTeamName="Red Team"
        roundEnded={false}
        round={1}
        onNext={onNext}
      />
    )
    act(() => { vi.advanceTimersByTime(500) })

    const button = screen.getByRole("button", { name: turnCurtain.goButton(false) })
    expect(button).toHaveFocus()

    // Enter or Space on a button is a click with detail 0.
    fireEvent.click(button, { detail: 0 })
    expect(onNext).not.toHaveBeenCalled()
    expect(button).toHaveAccessibleName(turnCurtain.pressAgainButton(false))

    fireEvent.click(button, { detail: 0 })
    expect(onNext).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
