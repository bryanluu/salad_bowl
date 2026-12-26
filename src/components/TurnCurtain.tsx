import type { Round } from "../types.ts"
import { copy } from "../copy/en.ts"
import DoublePressButton from "./DoublePressButton.tsx"

// Starting the next turn takes two presses (DoublePressButton), so a stray
// tap can't start it: a player still swiping when time runs out can land a
// tap here.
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

      <DoublePressButton
        label={copy.gameplay.turnCurtain.goButton(roundEnded)}
        armedLabel={copy.gameplay.turnCurtain.pressAgainButton(roundEnded)}
        onConfirm={onNext}
      />
    </section>
  )
}

export default TurnCurtain
