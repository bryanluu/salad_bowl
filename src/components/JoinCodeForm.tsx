import { useState } from "react"
import { copy } from "../copy/en.ts"
import { joinUrl, joinUrlFromStart } from "../rooms/joinUrl.ts"
import { openAfterTap } from "../sounds.ts"
import { maxRoomCodeLength, minRoomCodeLength, validateRoomCode } from "../validation/validateRoomCode.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"

type JoinCodeFormProps = {
  // Opens the guest page for the code. By default it loads the same link the
  // QR code holds, so Back returns here.
  onJoin?: (code: string) => void
  // Opened from the start screen, or a guest page that was: the guest page
  // then offers a way back to it.
  fromStart?: boolean
  // Called when the field is left empty, to fold the form away.
  onCancel?: () => void
  // The button above the field, with its own label: on the start screen it
  // takes Join game's place, as Join game, and the field opens below it, so
  // nothing moves.
  buttonFirst?: boolean
  buttonLabel?: string
  autoFocus?: boolean
  // A solid green Join, where joining is the main way forward (the guest
  // page's messages). Outline otherwise: see joinButton.
  solid?: boolean
}

// A field for the room code the host reads out, for players who can't scan.
// The guest page then says whether the game exists and is still open.
function JoinCodeForm({ onJoin, fromStart = false, onCancel, buttonFirst = false, buttonLabel = copy.joinCode.button, autoFocus = false, solid = false }: JoinCodeFormProps) {
  const { play } = useSoundEffects()
  const [code, setCode] = useState("")
  const valid = validateRoomCode(code).ok

  // Outline by default: on the start screen it sits under Host game, and a
  // screen has one solid green button. Solid where it's the way forward.
  const joinButton = (
    <button className={solid ? "btn btn--primary" : "btn btn--outline"} type="submit" disabled={!valid}>
      {buttonLabel}
    </button>
  )

  return (
    <form
      className="join-code"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        play("tap")
        if (onJoin) onJoin(code)
        else openAfterTap(fromStart ? joinUrlFromStart(code) : joinUrl(code))
      }}
    >
      {buttonFirst && joinButton}
      <label className="sr-only" htmlFor="join-code-input">{copy.joinCode.inputLabel}</label>
      {/* The count sits in the field, at its end, so it's plain a code has 4 to 8
          letters: it turns green once there are enough. */}
      <div className="join-code__field">
      <input
        id="join-code-input"
        className="input room-code__input"
        aria-describedby="join-code-length"
        type="text"
        placeholder={copy.joinCode.placeholder}
        value={code}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        enterKeyHint="go"
        autoFocus={autoFocus}
        // Only when empty: tapping Join also leaves the field, and on iPhone
        // the button doesn't take focus, so this can't tell the two apart.
        onBlur={() => { if (code === "") onCancel?.() }}
        // Spaces too, in case the code is typed as it's read out: "K B M G".
        // Cut at the longest code here, not with maxLength, which would
        // count those spaces.
        onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s/g, "").slice(0, maxRoomCodeLength))}
      />
      <span
        className={code.length >= minRoomCodeLength ? "join-code__count join-code__count--enough" : "join-code__count"}
        aria-hidden="true"
      >
        {copy.joinCode.count(code.length, maxRoomCodeLength)}
      </span>
      <span className="sr-only" id="join-code-length">{copy.joinCode.lengthHint(minRoomCodeLength, maxRoomCodeLength)}</span>
      </div>
      {!buttonFirst && joinButton}
    </form>
  )
}

export default JoinCodeForm
