import { CircleCheck } from "lucide-react"
import { copy } from "../copy/en.ts"
import DoublePressButton from "./DoublePressButton.tsx"

type PassScreenProps = {
  // The player who just tapped Done, and the one the phone goes to next:
  // each a name, or "Player 3" when theirs was left blank.
  donePlayer: string
  nextPlayer: string
  // Under the next player's name: their team, and number when named.
  nextHint: string
  onStart: () => void
}

// SB-116: between players in one-phone word entry, with prompts hidden.
// Says who to pass the phone to, and waits for them to press twice, like
// the turn curtain, so the player who just finished can't skip ahead.
function PassScreen({ donePlayer, nextPlayer, nextHint, onStart }: PassScreenProps) {
  return (
    <section className="screen pass-screen" aria-labelledby="pass-screen-title">
      <p className="pass-screen__done" role="status">
        <CircleCheck size={20} aria-hidden="true" />
        {copy.wordEntry.pass.done(donePlayer)}
      </p>
      <h1 className="pass-screen__title" id="pass-screen-title">
        {copy.wordEntry.pass.title(nextPlayer)}
      </h1>
      <p className="pass-screen__who">{nextHint}</p>
      <DoublePressButton
        label={copy.wordEntry.pass.goButton}
        armedLabel={copy.wordEntry.pass.pressAgainButton}
        onConfirm={onStart}
      />
    </section>
  )
}

export default PassScreen
