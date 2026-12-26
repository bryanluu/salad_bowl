import { useEffect, useState } from "react"
import { copy } from "../copy/en.ts"
import { validateRoomCode } from "../validation/validateRoomCode.ts"
import { loadPhone, type GuestState } from "../rooms/loadPhone.ts"
import JoinCodeForm from "./JoinCodeForm.tsx"
import PromptForm from "./PromptForm.tsx"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { startUrl } from "../rooms/joinUrl.ts"
import { openAfterTap } from "../sounds.ts"

// A message in place of the form: the room is closed, unknown or unreachable.
function GuestMessage({ title, message, children }:
  { title: string, message: string, children?: React.ReactNode }) {
  return (
    <section className="screen" aria-labelledby="guest-title">
      <header className="screen__header">
        <h1 className="screen__title" id="guest-title">{title}</h1>
      </header>
      <p role="status">{message}</p>
      {children}
    </section>
  )
}

// The page a guest's phone opens from the host's QR code or join link.
type GuestScreenProps = {
  code: string
  // Tests shorten these.
  saveDelay?: number
  recheckDelay?: number
  // For another code, typed after this one wasn't found or is closed.
  onJoin?: (code: string) => void
  // Opened with the start screen's Join game: offer the way back, since
  // nothing says the logo goes there.
  fromStart?: boolean
}

function GuestScreen({ code, saveDelay, recheckDelay, onJoin, fromStart = false }: GuestScreenProps) {
  const { play } = useSoundEffects()
  // A code that can't exist needs no request.
  const validCode = validateRoomCode(code).ok
  const [state, setState] = useState<GuestState>(validCode ? { status: "loading" } : { status: "not-found" })
  // Bumped by "Try again" to load the room once more.
  const [attempt, setAttempt] = useState(0)

  // On the messages, going back is often the right next step. While prompts
  // can be added, it's leaving: Exit, in red, so it isn't pressed casually.
  const returnButton = (leaving: boolean) => fromStart &&
    <button
      // A new button when the style changes, so it doesn't fade between
      // white and red as the room loads.
      key={leaving ? "exit" : "return"}
      className={`btn ${leaving ? "btn--danger" : "btn--secondary"}`}
      type="button"
      onClick={() => { play("tap"); openAfterTap(startUrl()) }}
    >
      {leaving ? copy.guest.exitButton : copy.guest.returnButton}
    </button>

  function handleRetry() {
    play("tap")
    setState({ status: "loading" })
    setAttempt((n) => n + 1)
  }

  useEffect(function loadRoomAndSavedPrompts() {
    if (!validCode) return
    // Ignore answers that arrive after this page moved on (StrictMode runs
    // effects twice in development, and "Try again" starts a new load).
    let ignore = false

    loadPhone(code).then(
      (loaded) => {
        if (!ignore) setState(loaded)
      },
      (error: unknown) => {
        console.warn("Could not load the room:", error)
        if (!ignore) setState({ status: "unreachable" })
      },
    )
    return () => {
      ignore = true
    }
  }, [code, validCode, attempt])

  switch (state.status) {
    case "loading":
      return (
        <section className="screen" aria-busy="true">
          <p className="loading" role="status">{copy.guest.loading}</p>
        </section>
      )
    case "not-found":
      return (
        <GuestMessage title={copy.guest.notFound.title} message={copy.guest.notFound.message}>
          <JoinCodeForm onJoin={onJoin} fromStart={fromStart} solid />
          {returnButton(false)}
        </GuestMessage>
      )
    case "closed":
      return (
        <GuestMessage title={copy.guest.closed.title} message={copy.guest.closed.message}>
          <JoinCodeForm onJoin={onJoin} fromStart={fromStart} solid />
          {returnButton(false)}
        </GuestMessage>
      )
    case "unreachable":
      return (
        <GuestMessage title={copy.guest.unreachable.title} message={copy.guest.unreachable.message}>
          <button className="btn btn--primary" type="button" onClick={handleRetry}>
            {copy.guest.unreachable.retryButton}
          </button>
          {returnButton(false)}
        </GuestMessage>
      )
    case "open":
      return (
        <section className="screen" aria-labelledby="guest-title">
          <header className="screen__header">
            <h1 className="screen__title" id="guest-title">{copy.guest.title}</h1>
            <p className="guest__room">{copy.guest.roomLabel(code)}</p>
          </header>
          <PromptForm
            code={code}
            phoneWordLimit={state.phoneWordLimit}
            limited={state.limited}
            savedWords={state.savedWords}
            saveDelay={saveDelay}
            recheckDelay={recheckDelay}
            onRoomGone={(status) => setState({ status })}
          />
          {returnButton(true)}
        </section>
      )
  }
}

export default GuestScreen
