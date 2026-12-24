import { describe, it, expect, vi, afterEach } from "vitest"
import { act, render, screen, fireEvent } from "@testing-library/react"
import TurnScreen from "./TurnScreen.tsx"
import { copy } from "../copy/en.ts"
import type { Team } from "../types.ts"

const team: Team = { id: "t1", name: "Red Team", players: 3 }

describe("TurnScreen", () => {
  it("sizes the prompt by its longest word, so it shrinks rather than breaking", () => {
    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={90}
        currentWord="Hippopotamus in a tutu"
        bowlLength={4}
        onSkip={vi.fn()}
        onWin={vi.fn()}
      />
    )

    expect(screen.getByText("Hippopotamus in a tutu").style.getPropertyValue("--longest")).toBe("12")
  })

  it("renders round, timer, turn indicator, word, and words-left count", () => {
    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={90}
        currentWord="Banana"
        bowlLength={4}
        onSkip={vi.fn()}
        onWin={vi.fn()}
      />
    )

    expect(
      screen.getByText(copy.gameplay.roundLabel(1, copy.gameplay.round[1].label))
    ).toBeInTheDocument()
    expect(screen.getByText(copy.gameplay.turnIndicator("Red Team"))).toBeInTheDocument()
    expect(screen.getByText("1:30")).toHaveAttribute(
      "aria-label",
      copy.gameplay.timeRemainingLabel("1:30")
    )
    expect(screen.getByText("Banana")).toBeInTheDocument()
    // bowlLength (4) plus the word currently in play (1) = 5
    expect(screen.getByText(copy.gameplay.wordsLeft(5))).toBeInTheDocument()
    // Shown only with a mouse, by CSS.
    expect(screen.getByText(copy.gameplay.keysHint)).toHaveClass("turn-keys")
  })

  it("enables both buttons mid-bowl and reports skip/win on click", () => {
    const onSkip = vi.fn()
    const onWin = vi.fn()

    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={60}
        currentWord="Banana"
        bowlLength={4}
        onSkip={onSkip}
        onWin={onWin}
      />
    )

    const skipButton = screen.getByRole("button", { name: new RegExp(copy.gameplay.skipButton) })
    const gotItButton = screen.getByRole("button", { name: new RegExp(copy.gameplay.gotItButton) })

    expect(skipButton).toBeEnabled()
    expect(gotItButton).toBeEnabled()

    fireEvent.click(skipButton)
    expect(onSkip).toHaveBeenCalledTimes(1)

    fireEvent.click(gotItButton)
    expect(onWin).toHaveBeenCalledTimes(1)
  })

  it.each([false, true])("bumps into a wall when Skip is pressed on the last word (swipe card: %s)", (swipeCard) => {
    const onSkip = vi.fn()
    const onSkipBlocked = vi.fn()
    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={60}
        currentWord="Banana"
        bowlLength={0}
        onSkip={onSkip}
        onWin={vi.fn()}
        onSkipBlocked={onSkipBlocked}
        swipeCard={swipeCard}
      />
    )

    const skip = screen.getByRole("button", { name: new RegExp(copy.gameplay.skipButton) })
    // Pressable, so the attempt gets feedback, but announced as unavailable.
    expect(skip).toHaveAttribute("aria-disabled", "true")
    fireEvent.click(skip)

    expect(onSkipBlocked).toHaveBeenCalledTimes(1)
    expect(onSkip).not.toHaveBeenCalled()
    expect(screen.getByRole("status")).toHaveTextContent("Banana")
    expect(screen.getByRole("button", { name: new RegExp(copy.gameplay.gotItButton) })).toBeEnabled()
  })

  it("bumps into a wall when the left arrow is released on the last word", () => {
    const onSkip = vi.fn()
    const onSkipBlocked = vi.fn()
    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={60}
        currentWord="Banana"
        bowlLength={0}
        onSkip={onSkip}
        onWin={vi.fn()}
        onSkipBlocked={onSkipBlocked}
        swipeCard={false}
      />
    )
    fireEvent.keyDown(window, { key: "ArrowLeft" })
    fireEvent.keyUp(window, { key: "ArrowLeft" })

    expect(onSkipBlocked).toHaveBeenCalledTimes(1)
    expect(onSkip).not.toHaveBeenCalled()
  })

  it("disables both buttons once the bowl is empty and no word is in play", () => {
    render(
      <TurnScreen
        round={1}
        team={team}
        timeLeft={60}
        currentWord={undefined}
        bowlLength={0}
        onSkip={vi.fn()}
        onWin={vi.fn()}
      />
    )

    expect(screen.getByRole("button", { name: new RegExp(copy.gameplay.skipButton) })).toBeDisabled()
    expect(screen.getByRole("button", { name: new RegExp(copy.gameplay.gotItButton) })).toBeDisabled()
    expect(screen.getByText(copy.gameplay.wordsLeft(0))).toBeInTheDocument()
  })

  describe("swipe tracking", () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    // jsdom lays nothing out, so give the controls rail a real width.
    function mockRailWidth(width: number) {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
        width, height: 50, top: 0, left: 0, right: width, bottom: 50, x: 0, y: 0, toJSON: () => { },
      })
    }

    const touch = { pointerType: "touch", isPrimary: true } as const

    it("ends the knob's drag at the skip threshold on the last word, bumping once", () => {
      mockRailWidth(300)
      const onSkipBlocked = vi.fn()
      render(
        <TurnScreen
          round={1}
          team={team}
          timeLeft={60}
          currentWord="Banana"
          bowlLength={0}
          onSkip={vi.fn()}
          onWin={vi.fn()}
          onSkipBlocked={onSkipBlocked}
          swipeCard={false}
        />
      )
      const stage = screen.getByRole("region", { name: copy.gameplay.title })
      const knob = document.getElementById("control-knob")!

      fireEvent.pointerDown(stage, { ...touch, clientX: 200 })
      fireEvent.pointerMove(stage, { ...touch, clientX: 150 }) // short of 0.3 × 300
      expect(knob.style.left).toBe("100px") // midpoint 150, 50 left
      fireEvent.pointerMove(stage, { ...touch, clientX: 100 }) // past it

      // Back to the middle, and the rest of the press is ignored.
      expect(knob.style.left).toBe("")
      fireEvent.pointerMove(stage, { ...touch, clientX: 20 })
      expect(knob.style.left).toBe("")
      expect(onSkipBlocked).toHaveBeenCalledTimes(1)
    })

    it("forgets a touch that was cancelled before it moved", () => {
      mockRailWidth(300)
      render(
        <TurnScreen
          round={1}
          team={team}
          timeLeft={60}
          currentWord="Banana"
          bowlLength={4}
          onSkip={vi.fn()}
          onWin={vi.fn()}
          swipeCard={false}
        />
      )
      const stage = screen.getByRole("region", { name: copy.gameplay.title })
      const knob = document.getElementById("control-knob")!

      fireEvent.pointerDown(stage, { ...touch, clientX: 100 })
      fireEvent.pointerCancel(stage, touch)
      // A move arriving with no new pointerdown must not resume the old drag.
      fireEvent.pointerMove(stage, { ...touch, clientX: 200 })

      expect(knob.style.left).toBe("")
    })
  })

  describe("swipe card", () => {
    afterEach(() => {
      vi.restoreAllMocks()
      vi.useRealTimers()
    })

    // jsdom lays nothing out, so give the card a real width: 300px makes the
    // threshold 90px.
    function mockCardWidth(width: number) {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
        width, height: 160, top: 0, left: 0, right: width, bottom: 160, x: 0, y: 0, toJSON: () => { },
      })
    }

    const touch = { pointerType: "touch", isPrimary: true } as const

    function renderSwipeCard({ bowlLength = 4 } = {}) {
      const onSkip = vi.fn()
      const onWin = vi.fn()
      const onSkipBlocked = vi.fn()
      mockCardWidth(300)
      render(
        <TurnScreen
          round={1}
          team={team}
          timeLeft={60}
          currentWord="Banana"
          bowlLength={bowlLength}
          onSkip={onSkip}
          onWin={onWin}
          onSkipBlocked={onSkipBlocked}
          swipeCard
        />
      )
      const stage = screen.getByRole("region", { name: copy.gameplay.title })
      return { onSkip, onWin, onSkipBlocked, stage }
    }

    function swipe(stage: HTMLElement, from: number, to: number) {
      fireEvent.pointerDown(card(), { ...touch, clientX: from })
      fireEvent.pointerMove(stage, { ...touch, clientX: to })
      fireEvent.pointerUp(stage, { ...touch, clientX: to })
    }

    function card() {
      return screen.getByRole("status").parentElement!
    }

    // A swipe that starts on `start`, like the screen around the card.
    function swipeFrom(start: HTMLElement, from: number, to: number) {
      fireEvent.pointerDown(start, { ...touch, clientX: from })
      fireEvent.pointerMove(start, { ...touch, clientX: to })
      fireEvent.pointerUp(start, { ...touch, clientX: to })
    }

    it("has no slider knob, but keeps Skip and Got it! for keyboards", () => {
      const { onSkip, onWin } = renderSwipeCard()

      expect(document.getElementById("control-knob")).toBeNull()
      fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.gameplay.gotItButton) }))
      fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.gameplay.skipButton) }))

      expect(onWin).toHaveBeenCalledTimes(1)
      expect(onSkip).toHaveBeenCalledTimes(1)
    })

    it("starts a drag only on the card, not on the screen around it", () => {
      const { onWin, stage } = renderSwipeCard()

      swipeFrom(stage, 100, 250)

      expect(onWin).not.toHaveBeenCalled()
      expect(card().style.transform).toBe("")
    })

    it("moves the card with the finger", () => {
      const { stage } = renderSwipeCard()

      fireEvent.pointerDown(card(), { ...touch, clientX: 100 })
      fireEvent.pointerMove(stage, { ...touch, clientX: 160 })

      expect(card().style.transform).toBe("translateX(60px) rotate(2.4deg)")
    })

    it("scores a swipe right past the threshold at once, and throws the old card", () => {
      const { onSkip, onWin, stage } = renderSwipeCard()

      swipe(stage, 100, 200)

      expect(onWin).toHaveBeenCalledTimes(1)
      expect(onSkip).not.toHaveBeenCalled()
      const thrown = document.querySelector(".word-card--thrown")!
      expect(thrown).toHaveTextContent("Banana")
      expect(thrown).toHaveAttribute("aria-hidden", "true")
    })

    it("skips a swipe left past the threshold", () => {
      const { onSkip, onWin, stage } = renderSwipeCard()

      swipe(stage, 200, 100)

      expect(onSkip).toHaveBeenCalledTimes(1)
      expect(onWin).not.toHaveBeenCalled()
    })

    it("springs back from a short swipe, doing nothing", () => {
      const { onSkip, onWin, stage } = renderSwipeCard()

      swipe(stage, 100, 150)

      expect(onWin).not.toHaveBeenCalled()
      expect(onSkip).not.toHaveBeenCalled()
      expect(card().style.transform).toBe("")
    })

    it("ends the last word's drag at the skip threshold: the card lets go and bumps", () => {
      const { onSkip, onSkipBlocked, stage } = renderSwipeCard({ bowlLength: 0 })

      fireEvent.pointerDown(card(), { ...touch, clientX: 250 })
      fireEvent.pointerMove(stage, { ...touch, clientX: 200 }) // short of 90 px
      // Resisting: 50 × 0.25. (Its orange tint needs the stylesheet's
      // colours, which jsdom doesn't load.)
      expect(card().style.transform).toMatch(/^translateX\(-12.5px\)/)
      expect(onSkipBlocked).not.toHaveBeenCalled()
      fireEvent.pointerMove(stage, { ...touch, clientX: 150 }) // past it

      // It stops following the finger, and springs back.
      expect(card().style.transform).toBe("")
      fireEvent.pointerMove(stage, { ...touch, clientX: 0 })
      expect(card().style.transform).toBe("")
      fireEvent.pointerUp(stage, { ...touch, clientX: 0 })

      expect(onSkipBlocked).toHaveBeenCalledTimes(1)
      expect(onSkip).not.toHaveBeenCalled()

      // A new drag can bump again.
      swipe(stage, 250, 100)
      expect(onSkipBlocked).toHaveBeenCalledTimes(2)
    })

    it("won't skip the last word, however far it's swiped", () => {
      const { onSkip, stage } = renderSwipeCard({ bowlLength: 0 })

      swipe(stage, 300, 0)

      expect(onSkip).not.toHaveBeenCalled()
    })

    it("ignores a mouse drag, which is for the buttons", () => {
      const { onWin, stage } = renderSwipeCard()

      fireEvent.pointerDown(stage, { pointerType: "mouse", isPrimary: true, clientX: 100 })
      fireEvent.pointerMove(stage, { pointerType: "mouse", isPrimary: true, clientX: 250 })
      fireEvent.pointerUp(stage, { pointerType: "mouse", isPrimary: true, clientX: 250 })

      expect(onWin).not.toHaveBeenCalled()
    })

    it("has a blurred next card behind the prompt, hidden from screen readers", () => {
      renderSwipeCard()

      const next = document.querySelector(".word-card--next")!
      expect(next).toHaveTextContent(copy.gameplay.nextCardPlaceholder)
      expect(next).toHaveAttribute("aria-hidden", "true")
      // Only the prompt itself is announced.
      expect(screen.getAllByRole("status")).toHaveLength(1)
    })

    it("has an empty bowl instead of a next card on the last prompt", () => {
      renderSwipeCard({ bowlLength: 0 })

      expect(document.querySelector(".word-card--next")).toHaveClass("word-card--empty")
      expect(screen.queryByText(copy.gameplay.nextCardPlaceholder)).toBeNull()
      const empty = document.querySelector(".word-card--empty")!
      expect(empty).toHaveTextContent(copy.gameplay.emptyBowl)
      expect(empty).toHaveAttribute("aria-hidden", "true")
    })

    it("shows the first card with the screen, and brings the next from the deck", () => {
      const { stage } = renderSwipeCard()
      // The first card (also after a reload) doesn't arrive, so the blurred
      // next card can't show through while the screen appears.
      expect(card()).not.toHaveClass("word-card--arrive")

      swipe(stage, 100, 200)

      expect(card()).toHaveClass("word-card--arrive")
    })

    it("clears the thrown card once it has flown", () => {
      vi.useFakeTimers()
      const { stage } = renderSwipeCard()

      swipe(stage, 100, 200)
      expect(document.querySelector(".word-card--thrown")).not.toBeNull()
      act(() => { vi.advanceTimersByTime(300) })

      expect(document.querySelector(".word-card--thrown")).toBeNull()
    })
  })
})
