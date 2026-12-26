import { useState } from "react"
import { copy } from "../copy/en.ts"
import { assetUrl } from "../assets.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useHoldForFlags } from "../hooks/useHoldForFlags.ts"
import JoinCodeForm from "./JoinCodeForm.tsx"
import FadeInImage from "./FadeInImage.tsx"
import { useQuietFocus } from "../hooks/useQuietFocus.ts"
import { useHowToPlay } from "../hooks/useHowToPlay.tsx"

type StartScreenProps = {
  onStart: () => void
  onResume?: () => void
  // Offers Join game, for a phones game someone else hosts. Play is then
  // called Host game, so the two read as a pair.
  canJoin?: boolean
  onJoin?: (code: string) => void
}

// Resume is only offered when there's a saved game to resume from (the parent
// omits `onResume` otherwise), so it takes the primary slot and Play steps
// down to secondary and is relabelled "New game" so it can't be mistaken
// for resuming. With no save, Play keeps its original primary look.
function StartScreen({ onStart, onResume, canJoin = false, onJoin }: StartScreenProps) {
  const { play } = useSoundEffects()
  const quietFocus = useQuietFocus()
  const holdForFlags = useHoldForFlags()
  const { showHowToPlay } = useHowToPlay()
  // Join game opens the code field in its place.
  const [joining, setJoining] = useState(false)
  const playLabel = canJoin ? copy.start.hostButton : copy.start.button
  return (
    <section className="game-start" aria-labelledby="game-start-title">
      <header>
        <h1 id="game-start-title">
          {copy.start.title}
        </h1>
      </header>
      {/* Its space is held while it loads, so the buttons don't jump. */}
      <FadeInImage
        slotClassName="game-start__logo"
        src={assetUrl("logo.svg")}
        alt={copy.start.logoAlt}
        className="logo"
        draggable={false}
        {...holdForFlags}
      />
      {/* Grouped closer than the title and logo, so the room code field
          opens higher, clear of the keyboard. */}
      <div className="game-start__actions">
        {onResume ?
          <>
            <button className="btn btn--primary" onClick={() => { play("tap"); onResume() }} autoFocus {...quietFocus}>{copy.start.resumeButton}</button>
            {/* No sound of its own: it asks before replacing the save, with
                that dialog's sounds (see App's handlePlayFromStart). */}
            <button className="btn btn--secondary" onClick={onStart}>{copy.start.newGameButton}</button>
          </>
          :
          <button className="btn btn--primary" onClick={() => { play("tap"); onStart() }} autoFocus {...quietFocus}>{playLabel}</button>}
        {canJoin && (joining
          ? <JoinCodeForm onJoin={onJoin} fromStart onCancel={() => setJoining(false)} buttonFirst buttonLabel={copy.start.joinButton} autoFocus />
          : <button className="btn btn--secondary" onClick={() => { play("tap"); setJoining(true) }}>{copy.start.joinButton}</button>)}
        {/* For new players: quieter than the buttons above, like the
            footer's links. */}
        <button className="game-start__help" type="button" onClick={showHowToPlay}>
          {copy.howToPlay.startLink}
        </button>
      </div>
    </section>
  )
}

export default StartScreen
