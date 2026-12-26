import { useEffect, useRef, useState } from "react"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useQuietFocus } from "../hooks/useQuietFocus.ts"

// A button that takes two presses, so a stray tap can't set it off: the
// first press arms it (it fills green and says to press again), and the
// second, within ARMED_MS, confirms. Used between turns (TurnCurtain) and
// when the phone is passed to the next player in word entry (SB-116).
const ARMED_MS = 3000
// Presses this soon after the button appears are ignored, as they belong to
// whatever brought it up (the swipe that ended a turn, the tap on Done)
// rather than to this button.
const IGNORE_FIRST_MS = 500

type DoublePressButtonProps = {
  // "Double-tap to go", then "Tap again to go" once armed.
  label: string
  armedLabel: string
  onConfirm: () => void
}

function DoublePressButton({ label, armedLabel, onConfirm }: DoublePressButtonProps) {
  const { play } = useSoundEffects()
  const quietFocus = useQuietFocus()
  const [armed, setArmed] = useState(false)
  const shownAt = useRef<number | null>(null)

  useEffect(function noteWhenShown() {
    shownAt.current = Date.now()
  }, [])

  // Disarms if the second press doesn't come, so a lone stray tap doesn't
  // leave the button one tap from going off. Leaving the app disarms it at
  // once: iPhones freeze timers in hidden pages, so the button would
  // otherwise still be armed on return.
  useEffect(function disarmAfterAWhile() {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), ARMED_MS)
    function disarmIfHidden() {
      if (document.visibilityState === "hidden") setArmed(false)
    }
    document.addEventListener("visibilitychange", disarmIfHidden)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", disarmIfHidden)
    }
  }, [armed])

  // The same for every press: a tap, a click, or Enter or Space on the
  // focused button.
  function handleClick() {
    if (shownAt.current === null || Date.now() - shownAt.current < IGNORE_FIRST_MS) return
    if (armed) {
      play("tap")
      onConfirm()
      return
    }
    play("press")
    setArmed(true)
  }

  return (
    <button
      className={`btn double-press${armed ? " double-press--armed" : ""}`}
      type="button"
      onClick={handleClick}
      autoFocus
      {...quietFocus}
    >
      {armed ? armedLabel : label}
    </button>
  )
}

export default DoublePressButton
