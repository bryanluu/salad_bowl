import { useState } from "react"
import { copy } from "../copy/en.ts"
import { joinUrl } from "../rooms/joinUrl.ts"
import { validateRoomCode } from "../validation/validateRoomCode.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"

type JoinCodeFormProps = {
  // Opens the guest page for the code. By default it loads the same link the
  // QR code holds, so Back returns here.
  onJoin?: (code: string) => void
  autoFocus?: boolean
}

// How long the tap sound lasts (0.1 s), so loading the guest page doesn't cut
// it off: leaving a page stops its audio at once.
const tapSoundMs = 150

function openJoinPage(code: string) {
  window.setTimeout(() => window.location.assign(joinUrl(code)), tapSoundMs)
}

// A field for the room code the host reads out, for players who can't scan.
// The guest page then says whether the game exists and is still open.
function JoinCodeForm({ onJoin = openJoinPage, autoFocus = false }: JoinCodeFormProps) {
  const { play } = useSoundEffects()
  const [code, setCode] = useState("")
  const valid = validateRoomCode(code).ok

  return (
    <form
      className="join-code"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        play("tap")
        onJoin(code)
      }}
    >
      <label className="sr-only" htmlFor="join-code-input">{copy.joinCode.inputLabel}</label>
      <input
        id="join-code-input"
        className="input room-code__input"
        type="text"
        placeholder={copy.joinCode.placeholder}
        value={code}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        enterKeyHint="go"
        autoFocus={autoFocus}
        // Spaces too, in case the code is typed as it's read out: "K B M G".
        onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s/g, ""))}
      />
      {/* Outline, not solid: on the start screen it sits under Host game,
          and a screen has one solid green button. */}
      <button className="btn btn--outline" type="submit" disabled={!valid}>
        {copy.joinCode.button}
      </button>
    </form>
  )
}

export default JoinCodeForm
