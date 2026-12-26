import { copy } from "../copy/en.ts"
import type { Round } from "../types.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useQuietFocus } from "../hooks/useQuietFocus.ts"

type RoundIntroCurtainProps = {
  round: Round
  // Name of the team whose turn is about to start. Purely display — the
  // caller owns the actual turn/team state, this component doesn't touch it.
  nextTeamName: string
  // The next player's name, or "Player 2" when theirs was left blank
  // (SB-72, SB-107). Left out when the players flag is off, and then the
  // curtain names only the team.
  nextPlayer?: string
  // Fired when the player taps "Begin". The caller decides what that means
  // (close the curtain, start the timer, etc.) — no state transition is
  // wired up here.
  onBegin: () => void
}

// Full-screen-card interstitial shown before a round's turns begin. Names
// the round, restates its rule so players don't have to remember it from
// setup, and names who goes first. Swaps in for the gameplay screen's
// content rather than overlaying it, matching how the other `.screen`
// cards are composed.
function RoundIntroCurtain({ round, nextTeamName, nextPlayer, onBegin }: RoundIntroCurtainProps) {
  const { play } = useSoundEffects()
  const quietFocus = useQuietFocus()
  const { label, instructions } = copy.gameplay.round[round]

  return (
    <section className="screen round-curtain round-colour" data-round={round} aria-labelledby="round-curtain-title">
      <div className="round-curtain__meta">
        <span className="badge badge--round">{copy.gameplay.roundCurtain.roundLabel(round)}</span>
      </div>

      <h1 className="round-curtain__round-name" id="round-curtain-title">
        {label}
      </h1>

      <p className="round-curtain__instructions">{instructions}</p>

      <p className="round-curtain__ready" role="status">
        {copy.gameplay.roundCurtain.readyPrompt(nextTeamName, nextPlayer)}
      </p>

      <button className="btn btn--primary" type="button" onClick={() => { play("tap"); onBegin() }} autoFocus {...quietFocus}>
        {copy.gameplay.roundCurtain.beginButton}
      </button>
    </section>
  )
}

export default RoundIntroCurtain
