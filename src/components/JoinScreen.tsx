import { useEffect, useState } from "react"
import { copy } from "../copy/en.ts"
import { validateRoomCode } from "../validation/validateRoomCode.ts"
import { loadPhone, type JoinState } from "../rooms/loadPhone.ts"
import JoinCodeForm from "./JoinCodeForm.tsx"
import PromptForm from "./PromptForm.tsx"

// A message in place of the form: the room is closed, unknown or unreachable.
function JoinMessage({ title, message, children }:
  { title: string, message: string, children?: React.ReactNode }) {
  return (
    <section className="screen" aria-labelledby="join-title">
      <header className="screen__header">
        <h1 className="screen__title" id="join-title">{title}</h1>
      </header>
      <p role="status">{message}</p>
      {children}
    </section>
  )
}

// The page a guest's phone opens from the host's QR code or join link.
type JoinScreenProps = {
  code: string
  // Tests shorten these.
  saveDelay?: number
  recheckDelay?: number
  // For another code, typed after this one wasn't found or is closed.
  onJoin?: (code: string) => void
}

function JoinScreen({ code, saveDelay, recheckDelay, onJoin }: JoinScreenProps) {
  // A code that can't exist needs no request.
  const validCode = validateRoomCode(code).ok
  const [state, setState] = useState<JoinState>(validCode ? { status: "loading" } : { status: "not-found" })
  // Bumped by "Try again" to load the room once more.
  const [attempt, setAttempt] = useState(0)

  function handleRetry() {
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
          <p role="status">{copy.join.loading}</p>
        </section>
      )
    case "not-found":
      return (
        <JoinMessage title={copy.join.notFound.title} message={copy.join.notFound.message}>
          <JoinCodeForm onJoin={onJoin} />
        </JoinMessage>
      )
    case "closed":
      return (
        <JoinMessage title={copy.join.closed.title} message={copy.join.closed.message}>
          <JoinCodeForm onJoin={onJoin} />
        </JoinMessage>
      )
    case "unreachable":
      return (
        <JoinMessage title={copy.join.unreachable.title} message={copy.join.unreachable.message}>
          <button className="btn btn--primary" type="button" onClick={handleRetry}>
            {copy.join.unreachable.retryButton}
          </button>
        </JoinMessage>
      )
    case "open":
      return (
        <section className="screen" aria-labelledby="join-title">
          <header className="screen__header">
            <h1 className="screen__title" id="join-title">{copy.join.title}</h1>
            <p className="join__room">{copy.join.roomLabel(code)}</p>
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
        </section>
      )
  }
}

export default JoinScreen
