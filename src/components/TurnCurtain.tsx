import { useEffect, useRef, useState } from "react"
import type { Round } from "../types.ts"
import { copy } from "../copy/en.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useQuietFocus } from "../hooks/useQuietFocus.ts"

// Starting the next turn takes two presses, so a stray tap can't start it:
// a player still swiping when time runs out can land a tap here. The first
// press arms the button, and the second, within ARMED_MS, confirms.
const ARMED_MS = 3000
// Presses this soon after the curtain appears are ignored, as they belong
// to the swipe or tap that ended the turn rather than to this button.
const IGNORE_FIRST_MS = 500

type TurnCurtainProps = {
  // How many words the team that just played won this turn.
  correctCount: number
  // Name of the team whose turn is about to start.
  nextTeamName: string
  // The next player's name, or "Player 2" when theirs was left blank
  // (SB-72, SB-107). Left out when the players flag is off, and then the
  // curtain names only the team.
  nextPlayer?: string
  // Whether this is a round-ending turn that just finished
  roundEnded: boolean,
  // The round number that just finished
  round: Round
  // Fired when the player confirms the button. The caller decides what that
  // means (close the curtain, start the next turn's timer, etc.) — no state
  // transition is wired up here.
  onNext: () => void
}

// Interstitial shown between turns, after the timer expires and the active
// team changes. Recaps how many words the team that just played won, then
// names who's up next. Mirrors RoundIntroCurtain's structure and swaps in
// for the gameplay screen's content the same way, rather than overlaying it.
function TurnCurtain({ correctCount, nextTeamName, nextPlayer, round, roundEnded, onNext }: TurnCurtainProps) {
  const { play } = useSoundEffects()
  const quietFocus = useQuietFocus()
  const [armed, setArmed] = useState(false)
  const shownAt = useRef<number | null>(null)

  useEffect(function noteWhenShown() {
    shownAt.current = Date.now()
  }, [])

  // Disarms if the second press doesn't come, so a lone stray tap doesn't
  // leave the button one tap from starting the turn. Leaving the app
  // disarms it at once: iPhones freeze timers in hidden pages, so the button
  // would otherwise still be armed on return.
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

  function confirm() {
    play("tap")
    onNext()
  }

  // The same for every press: a tap, a click, or Enter or Space on the
  // focused button.
  function handleClick() {
    if (shownAt.current === null || Date.now() - shownAt.current < IGNORE_FIRST_MS) return
    if (armed) return confirm()
    play("press")
    setArmed(true)
  }

  const continueLabel = armed
    ? copy.gameplay.turnCurtain.pressAgainButton(roundEnded)
    : copy.gameplay.turnCurtain.goButton(roundEnded)

  return (
    <section className="screen turn-curtain round-colour" data-round={round} aria-labelledby="turn-curtain-title">
      <h1 className="turn-curtain__title" id="turn-curtain-title">
        {roundEnded ?
          copy.gameplay.turnCurtain.roundOverLabel(round)
          :
          copy.gameplay.turnCurtain.turnOverLabel}
      </h1>

      <p className="turn-curtain__result" role="status">
        {copy.gameplay.turnCurtain.resultLabel(correctCount)}
      </p>

      {
        roundEnded || <p className="turn-curtain__ready">
          {copy.gameplay.turnCurtain.readyPrompt(nextTeamName, nextPlayer)}
        </p>
      }

      <button
        className={`btn turn-curtain__continue${armed ? " turn-curtain__continue--armed" : ""}`}
        type="button"
        onClick={handleClick}
        autoFocus
        {...quietFocus}
      >
        {continueLabel}
      </button>
    </section>
  )
}

export default TurnCurtain
