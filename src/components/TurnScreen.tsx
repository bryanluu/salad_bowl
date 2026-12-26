import { useState, useRef, useEffect, type CSSProperties } from "react"
import { ArrowLeft, ArrowRight, ChevronsLeftRight } from "lucide-react"
import { iconSize } from "./iconSize.ts"
import type { Round, Team, Word } from "../types.ts"
import { copy } from "../copy/en.ts"
import { assetUrl } from "../assets.ts"
import { record } from "../debug/debugLog.ts"
import { useKeyPress } from "../hooks/useKeyPress.ts"
import { interpolateColor, colorToRgbString, hexToColor, type Color } from "../colors/interpolateColor.ts"
import { flags } from "../flags.ts"

type TurnScreenProps = {
  round: Round
  team: Team
  // The player's name, or "Player 2" when theirs was left blank (SB-72,
  // SB-107). Left out when the players flag is off.
  player?: string
  timeLeft: number
  currentWord: Word | undefined
  // Words remaining in the bowl, not counting currentWord. Drives the
  // "words left" count, the skip button's disabled state, and whether a
  // left-swipe is allowed (skipping on the last word isn't).
  bowlLength: number
  // GameplayScreen owns *what* skip/win mean for the bowl; TurnScreen only
  // decides *when* the player has triggered one, via swipe or arrow keys.
  onSkip: () => void
  onWin: () => void
  // A skip of the last prompt was tried, which isn't allowed: the card bumps
  // as if into a wall, and the caller plays the thump.
  onSkipBlocked?: () => void
  // The swipe card (SB-74): the card itself follows the finger and flies off,
  // instead of the slider knob. Defaults to its feature flag.
  swipeCard?: boolean
}

// A card that was just scored or skipped, flying off while the next prompt
// takes its place. Only a picture: the turn already moved on.
type ThrownCard = {
  id: number
  word: Word
  direction: 1 | -1
  // Where the finger left it, so it flies on from there.
  fromX: number
  fromRotate: number
}

// How long a thrown card flies, matching card-fly-away in global.css.
const throwMs = 300
// Degrees the card tilts per card width dragged, like a card held at the
// bottom.
const tiltPerWidth = 12
// How far, as a share of the card's width, a drag must go to count.
const swipeThreshold = 0.3

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
}

// Renders a raw seconds count as M:SS for the on-screen timer display.
function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}

// The active-turn half of GameplayScreen: word card, timer, and the
// skip/got-it swipe controls. Owns all of the turn's interaction state
// (swipe tracking, keyboard shortcuts, card color feedback) — none of it
// is game state, so none of it needs to live in GameplayScreen. Only the
// bowl/team/timer values to display, and onSkip/onWin to report a
// decision, cross the boundary.
// The prompt's longest word, in letters, for the card to size its text by
// (see .word-card__word), so a long word shrinks instead of breaking.
function fitWord(word: string): CSSProperties {
  const longest = Math.max(1, ...word.split(/\s+/).map((part) => part.length))
  return { "--longest": longest } as CSSProperties
}

function TurnScreen({ round, team, player, timeLeft, currentWord, bowlLength, onSkip, onWin, onSkipBlocked, swipeCard = flags.swipeCard }: TurnScreenProps) {
  const inPlay = Boolean(currentWord) // only false when bowl is empty
  const [knobOffsetX, setKnobOffsetX] = useState<number | undefined>(undefined)
  const leftPressed = useKeyPress("ArrowLeft")
  const rightPressed = useKeyPress("ArrowRight")
  const controlsRef = useRef<HTMLDivElement>(null)
  const wordCardRef = useRef<HTMLDivElement>(null)
  const prevLeftPressed = useRef(false)
  const prevRightPressed = useRef(false)
  const dragStartXRef = useRef<number | undefined>(undefined)
  // Swipe card: how far the card has been dragged, the cards flying off, and
  // a count that gives each new card a fresh element (so it plays its
  // arrival animation, and drops the old one's drag styles).
  const cardXRef = useRef(0)
  const [thrownCards, setThrownCards] = useState<ThrownCard[]>([])
  const nextThrowId = useRef(0)
  const [cardKey, setCardKey] = useState(0)
  const throwTimers = useRef<number[]>([])
  // Seeded with no-ops: the real handlers are assigned by syncActionRefs
  // below before any keyup can plausibly reach them, so these initial
  // values are never meant to be called themselves.
  const skipRef = useRef(() => { })
  const winRef = useRef(() => { })
  // Resolved once from the CSS custom properties so the palette can't drift
  // out of sync with the stylesheet. Lazy initializer avoids re-reading
  // computed style on every render. Re-resolved each time a turn screen
  // mounts (i.e. once per round, since the curtain swaps this component
  // out between rounds) rather than once per game — cheap, and keeps the
  // palette honest if the stylesheet's custom properties ever change.
  const [palette] = useState<{ bg: Color; danger: Color; accent: Color; blocked: Color }>(
    function initPalette() {
      const styles = getComputedStyle(document.documentElement)
      return {
        bg: hexToColor(styles.getPropertyValue("--color-bg")),
        danger: hexToColor(styles.getPropertyValue("--color-danger")),
        accent: hexToColor(styles.getPropertyValue("--color-accent")),
        blocked: hexToColor(styles.getPropertyValue("--color-blocked")),
      }
    }
  )

  // --- Swipe card (SB-74) ---

  function cardWidth(): number {
    return wordCardRef.current?.getBoundingClientRect().width || 300
  }

  // Degrees to tilt a card dragged x pixels, to two decimals.
  function tiltFor(x: number): number {
    return Math.round((x / cardWidth()) * tiltPerWidth * 100) / 100
  }

  function placeCard(x: number) {
    const card = wordCardRef.current
    if (!card) return
    card.style.transform = x === 0 ? "" : `translateX(${x}px) rotate(${tiltFor(x)}deg)`
  }

  // The last prompt can't be skipped. Trying bumps the card, as if into a
  // wall, so it reads as a rule rather than a button that does nothing.
  // Animates `translate`, which adds to the drag's inline `transform`
  // instead of replacing it.
  // Also flashes orange (the colour stays with reduced motion: it isn't
  // motion).
  function bumpWall() {
    onSkipBlocked?.()
    const card = wordCardRef.current
    card?.animate?.(
      [{ backgroundColor: computeColor(-1, true) }, { backgroundColor: computeColor(0) }],
      { duration: 450, easing: "ease-out" },
    )
    if (prefersReducedMotion()) return
    card?.animate?.(
      [{ translate: "0" }, { translate: "-10px" }, { translate: "8px" }, { translate: "-4px" }, { translate: "0" }],
      { duration: 320, easing: "ease-out" },
    )
  }

  // A drag that reaches the last prompt's wall ends there: the card stops
  // following the finger and springs back as it bumps, so the skip reads
  // as refused. The rest of the press is ignored (a new press can try again).
  function hitWall() {
    record("input", { action: "wall", via: swipeCard ? "swipe" : "knob" })
    dragStartXRef.current = undefined
    cardXRef.current = 0
    const card = wordCardRef.current
    if (card) card.style.transition = "" // ease back, rather than jump
    placeCard(0)
    setKnobOffsetX(undefined)
    showSwipeProgress(0)
    bumpWall()
  }

  // Skip, from the button, the left arrow, or a swipe.
  function skip(fromX = 0) {
    if (!currentWord) return
    if (bowlLength === 0) return bumpWall()
    if (swipeCard) throwCard(-1, fromX)
    else onSkip()
  }

  // Scores or skips at once, so the game never waits on an animation (a
  // swipe just before time runs out still counts). A copy of the old card
  // flies off on top while the next one arrives.
  function throwCard(direction: 1 | -1, fromX: number) {
    if (!currentWord) return
    if (direction === -1 && bowlLength === 0) return // no skipping the last word
    if (!prefersReducedMotion()) {
      const id = nextThrowId.current++
      const fromRotate = tiltFor(fromX)
      setThrownCards((cards) => [...cards, { id, word: currentWord, direction, fromX, fromRotate }])
      throwTimers.current.push(window.setTimeout(
        () => setThrownCards((cards) => cards.filter((card) => card.id !== id)),
        throwMs,
      ))
    }
    cardXRef.current = 0
    setCardKey((key) => key + 1)
    if (direction === 1) onWin()
    else onSkip()
  }

  // Keep the ref-stored handlers pointing at the latest onSkip/onWin props.
  // Runs on every render (no deps) since GameplayScreen passes a fresh
  // onWin closure each render; the effects below read through these refs
  // instead of depending on onSkip/onWin directly, so they don't need to
  // re-run just because the parent re-rendered.
  useEffect(function syncActionRefs() {
    skipRef.current = () => skip()
    winRef.current = swipeCard ? () => throwCard(1, 0) : onWin
  })

  // A thrown card is only a picture, but its timer mustn't outlive the turn.
  useEffect(function stopThrowTimers() {
    const timers = throwTimers.current
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  // Fires onSkip only when ArrowLeft is *released*, not pressed — so the
  // word-card can show the danger color while held without changing the
  // word underneath the player.
  useEffect(function handleSkipKeyRelease() {
    if (prevLeftPressed.current && !leftPressed) {
      record("input", { action: "skip", via: "key" })
      skipRef.current()
    }
    prevLeftPressed.current = leftPressed
  }, [leftPressed])

  // Mirrors handleSkipKeyRelease above, for ArrowRight/onWin.
  useEffect(function handleWinKeyRelease() {
    if (prevRightPressed.current && !rightPressed) {
      record("input", { action: "win", via: "key" })
      winRef.current()
    }
    prevRightPressed.current = rightPressed
  }, [rightPressed])

  // Returns a color string for the word-card to show swipe progress
  // blocked: the last prompt, where a skip tints orange rather than red.
  function computeColor(progress: number, blocked = false) {
    const target = blocked ? palette.blocked : progress > 0 ? palette.accent : palette.danger
    return colorToRgbString(interpolateColor(palette.bg, target, Math.abs(progress)))
  }

  // Touch pointers only exist while a finger is in contact, so this passes
  // only real drags — desktop mouse hover (and pen) is ignored. isPrimary
  // keeps a second steadying finger from also starting a drag. The same
  // two checks gate followCursor and releaseKnob below for the same reason.
  function beginDrag(event: React.PointerEvent) {
    if (!inPlay) return
    if (event.pointerType !== "touch" || !event.isPrimary) return
    // The swipe card moves like a real card, so a drag starts only on it,
    // not on the screen around it. The knob's drag starts anywhere.
    if (swipeCard && !wordCardRef.current?.contains(event.target as Node)) return
    dragStartXRef.current = event.clientX
  }

  function showSwipeProgress(progress: number, blocked = false) {
    if (!wordCardRef.current) return

    wordCardRef.current.style.backgroundColor = computeColor(progress, blocked)
  }

  function followCursor(event: React.PointerEvent) {
    if (!inPlay) return
    if (event.pointerType !== "touch" || !event.isPrimary) return
    const container = controlsRef.current
    if (!container || dragStartXRef.current === undefined) return

    // Dragging should track the finger 1:1 with no easing — disable the
    // CSS transition for the duration of the drag.
    if (wordCardRef.current) wordCardRef.current.style.transition = "none"

    const rect = container.getBoundingClientRect()
    const horizontalGap = 25 // experimentally determined
    const midpoint = rect.width * 0.5
    const threshold = 0.3 * rect.width
    const maxOffset = midpoint - horizontalGap // rail edge, in delta terms

    const delta = event.clientX - dragStartXRef.current
    const onLastWord = bowlLength === 0
    // The last prompt's knob can't reach the skip threshold: a wall.
    if (onLastWord && delta <= -threshold) return hitWall()
    const knobX = Math.min(Math.max(delta, -maxOffset), maxOffset)
    const progress = Math.min(Math.max(knobX / threshold, -1), 1)

    setKnobOffsetX(midpoint + knobX) // still an absolute rail position for rendering
    showSwipeProgress(progress, onLastWord && progress < 0)
  }

  function releaseKnob(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || !event.isPrimary) return
    // Forget the touch even if it never moved (so the early return below
    // would otherwise leave its start position behind for a later move).
    dragStartXRef.current = undefined
    const container = controlsRef.current
    if (!container || knobOffsetX === undefined) return

    // Re-enable the transition so the card eases back to its base color
    // instead of snapping.
    if (wordCardRef.current) wordCardRef.current.style.transition = ""

    const rect = container.getBoundingClientRect()
    const threshold = 0.3 * rect.width
    const midpoint = rect.width * 0.5

    // Check if swipe was sufficient to count as a deliberate gesture,
    // rather than firing on any small nudge of the knob.
    const action = knobOffsetX >= midpoint + threshold ? "win" : knobOffsetX <= midpoint - threshold ? "skip" : "none"
    record("input", { action, via: "knob", dx: knobOffsetX - midpoint })
    if (knobOffsetX >= midpoint + threshold) onWin()
    if (knobOffsetX <= midpoint - threshold) onSkip()

    setKnobOffsetX(undefined)
    showSwipeProgress(0)
  }

  // Swipe card: dragging and letting go (throwCard is above).
  function dragCard(event: React.PointerEvent) {
    if (!inPlay) return
    if (event.pointerType !== "touch" || !event.isPrimary) return
    if (dragStartXRef.current === undefined) return
    const card = wordCardRef.current
    if (card) card.style.transition = "none" // follow the finger 1:1

    const x = event.clientX - dragStartXRef.current
    const threshold = swipeThreshold * cardWidth()
    const progress = Math.min(Math.max(x / threshold, -1), 1)
    // The last word can't be skipped: dragged left, it gives a little,
    // resisting and warming to orange, then hits a wall at the threshold.
    const blocked = bowlLength === 0 && x < 0
    if (blocked && x <= -threshold) return hitWall()
    const shown = blocked ? x * 0.25 : x
    cardXRef.current = shown
    placeCard(shown)
    showSwipeProgress(progress, blocked)
  }

  function releaseCard(event: React.PointerEvent) {
    if (event.pointerType !== "touch" || !event.isPrimary) return
    if (dragStartXRef.current === undefined) return
    dragStartXRef.current = undefined
    const x = cardXRef.current
    cardXRef.current = 0
    const card = wordCardRef.current
    // Let the CSS transition ease it back, if it isn't thrown.
    if (card) card.style.transition = ""

    const threshold = swipeThreshold * cardWidth()
    const action = x >= threshold ? "win" : x <= -threshold && bowlLength > 0 ? "skip" : "none"
    record("input", { action, via: "swipe", dx: x })
    if (x >= threshold) return throwCard(1, x)
    if (x <= -threshold && bowlLength > 0) return throwCard(-1, x)
    placeCard(0)
    showSwipeProgress(0)
  }

  const cardClassName = `word-card${inPlay ? (
    ((leftPressed && bowlLength > 0) ? " word-card--skip" : "") +
    (rightPressed ? " word-card--correct" : "")
  ) : ""}`

  const wordCard = (
    // Only a card that replaces a thrown one arrives from the deck. The
    // turn's first card (key 0, also after a reload) appears with the rest
    // of the screen, so the blurred next card doesn't show through first.
    <div className={swipeCard ? `${cardClassName} word-card--current${cardKey > 0 ? " word-card--arrive" : ""}` : cardClassName} ref={wordCardRef} key={cardKey}>
      {/* role="status" (implies aria-live="polite" + aria-atomic) so a
          screen reader announces the new prompt whenever it changes on
          skip/win, without announcing anything on the color-only
          className changes above (those don't touch this text node). */}
      <p className="word-card__word" role="status" style={fitWord(currentWord ?? "")}>{currentWord}</p>
    </div>
  )

  return (
    <section
      className={swipeCard ? "screen turn-stage turn-stage--swipe round-colour" : "screen turn-stage round-colour"}
      data-round={round}
      aria-label={copy.gameplay.title}
      // Handlers live on the whole screen, so a drag keeps going when the
      // finger leaves the card. With the knob, a drag can also start
      // anywhere a player would realistically swipe from; with the swipe
      // card, only on the card (see beginDrag). A tap up in the meta/timer
      // area with no drag is a no-op either way.
      onPointerDown={beginDrag}
      onPointerMove={swipeCard ? dragCard : followCursor}
      onPointerUp={swipeCard ? releaseCard : undefined}
      onPointerCancel={swipeCard ? releaseCard : releaseKnob}
      onPointerLeave={swipeCard ? releaseCard : releaseKnob}
    >
      <div className="turn-meta">
        <span className="badge badge--round">{copy.gameplay.roundLabel(round, copy.gameplay.round[round].label)}</span>
        {/* Deliberately not an aria-live region: this updates every second,
            and a live region would re-announce the countdown to screen
            reader users every tick, which is disruptive rather than
            helpful. aria-label gives it a clear accessible name instead, so
            it reads sensibly if a user navigates to it directly. */}
        <span className="timer" aria-label={copy.gameplay.timeRemainingLabel(formatTime(timeLeft))}>{formatTime(timeLeft)}</span>
      </div>

      <p className="turn-indicator">{copy.gameplay.turnIndicator(team.name, player)}</p>

      {swipeCard
        ? <div className="word-card-stack">
          {/* The deck's next card, under the prompt: dragging the prompt
              uncovers it, and the next prompt comes forward from it. Its
              text is a blurred placeholder (the next prompt isn't drawn
              yet). On the last prompt, an empty bowl takes its place. */}
          {bowlLength > 0
            ? <div className="word-card word-card--next" aria-hidden="true">
              <p className="word-card__word">{copy.gameplay.nextCardPlaceholder}</p>
            </div>
            : <div className="word-card word-card--next word-card--empty" aria-hidden="true">
              <img className="word-card__empty-bowl" src={assetUrl("logo-empty.svg")} alt="" draggable={false} />
              <p className="word-card__empty-text">{copy.gameplay.emptyBowl}</p>
            </div>}
          {wordCard}
          {thrownCards.map((card) => (
            <div
              key={card.id}
              className={`word-card word-card--thrown ${card.direction === 1 ? "word-card--correct" : "word-card--skip"}`}
              aria-hidden="true"
              style={{
                "--from-x": `${card.fromX}px`,
                "--from-rotate": `${card.fromRotate}deg`,
                "--to-x": `${card.direction * 150}%`,
                "--to-rotate": `${card.direction * 30}deg`,
              } as React.CSSProperties}
            >
              <p className="word-card__word" style={fitWord(card.word)}>{card.word}</p>
            </div>
          ))}
        </div>
        : wordCard}

      <div
        className="turn-controls"
        ref={controlsRef}
      >
        <button
          className={`turn-controls__side turn-controls__side--skip${bowlLength === 0 ? " turn-controls__side--blocked" : ""}${inPlay && bowlLength > 0 && leftPressed ? " turn-controls__side--active" : ""}`}
          type="button"
          onClick={() => {
            record("input", { action: "skip", via: "button" })
            skip()
          }}
          disabled={!inPlay}
          // Still pressable on the last prompt, to bump into the wall, but
          // announced as unavailable.
          aria-disabled={bowlLength === 0 || undefined}
        >
          <ArrowLeft size={iconSize} aria-hidden="true" /> {copy.gameplay.skipButton}
        </button>
        {!swipeCard && <div
          id="control-knob"
          className="turn-controls__knob"
          aria-hidden="true"
          style={
            knobOffsetX
              ? { left: `${knobOffsetX}px` }
              : undefined
          }
        >
          <ChevronsLeftRight size={iconSize} />
        </div>}
        <button
          className={`turn-controls__side turn-controls__side--pass${inPlay && rightPressed ? " turn-controls__side--active" : ""}`}
          type="button"
          onClick={() => {
            record("input", { action: "win", via: "button" })
            if (swipeCard) throwCard(1, 0)
            else onWin()
          }}
          disabled={!inPlay}
        >
          {copy.gameplay.gotItButton} <ArrowRight size={iconSize} aria-hidden="true" />
        </button>
      </div>

      <p className="words-left">
        {copy.gameplay.wordsLeft(bowlLength + (currentWord ? 1 : 0))}
      </p>
      {/* Only with a mouse (see .turn-keys): a phone has no arrow keys. */}
      <p className="turn-keys">{copy.gameplay.keysHint}</p>
    </section>
  )
}

export default TurnScreen
