import { useEffect, useId, useRef } from "react"
import { copy } from "../copy/en.ts"
import { flags } from "../flags.ts"

type HowToPlayDialogProps = {
  onClose: () => void
}

const rounds = [1, 2, 3] as const

// The rules, for a new player: a modal <dialog> like ConfirmDialog, so it
// sits over any screen and goes with Esc, a press around it, or its button.
// In the app's plain colours, not a round's: it's about the whole game.
// The rounds are listed with their pills, as the scores show them.
function HowToPlayDialog({ onClose }: HowToPlayDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(function openAsModal() {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="how-to-play"
      aria-labelledby={titleId}
      // Esc: closed by React rather than the browser.
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="how-to-play__body">
        <h2 className="how-to-play__title" id={titleId}>{copy.howToPlay.title}</h2>
        <p>{copy.howToPlay.intro}</p>

        <h3>{copy.howToPlay.setupTitle}</h3>
        <ul>
          {copy.howToPlay.setup(flags.phones).map((line) => <li key={line}>{line}</li>)}
        </ul>

        <h3>{copy.howToPlay.turnTitle}</h3>
        <ul>
          {copy.howToPlay.turn.map((line) => <li key={line}>{line}</li>)}
        </ul>

        <h3>{copy.howToPlay.roundsTitle}</h3>
        <p>{copy.howToPlay.roundsIntro}</p>
        <ol className="how-to-play__rounds">
          {rounds.map((round) => (
            <li key={round}>
              <span className="badge badge--round round-colour" data-round={round}>
                {copy.gameplay.roundLabel(round, copy.gameplay.round[round].label)}
              </span>
              <span>{copy.gameplay.round[round].instructions}</span>
            </li>
          ))}
        </ol>
        <p>{copy.howToPlay.roundsOutro}</p>

        <h3>{copy.howToPlay.winTitle}</h3>
        <p>{copy.howToPlay.win}</p>
      </div>
      <div className="how-to-play__actions">
        <button className="btn btn--primary" type="button" onClick={onClose} autoFocus>
          {copy.howToPlay.closeButton}
        </button>
      </div>
    </dialog>
  )
}

export default HowToPlayDialog
