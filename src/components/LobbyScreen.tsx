import { useEffect, useRef, useState } from "react"
import { copy } from "../copy/en.ts"
import { loadPhone, type JoinState } from "../rooms/loadPhone.ts"
import { closeRoom, type RoomCredentials } from "../rooms/roomsApi.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { useRoomCount } from "../hooks/useRoomCount.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import RoomPanel from "./RoomPanel.tsx"
import PromptForm from "./PromptForm.tsx"

// The host's own prompts, sent to the room like any guest's phone, so the
// same limits and duplicate checks apply. Loads what this phone already
// sent, then shows the join page's form.
function OwnPrompts({ code, onPendingChange }: { code: string, onPendingChange: (pending: boolean) => void }) {
  const [state, setState] = useState<JoinState>({ status: "loading" })
  // Bumped by "Try again" to load once more.
  const [attempt, setAttempt] = useState(0)

  useEffect(function loadOwnPrompts() {
    let ignore = false
    loadPhone(code).then(
      (loaded) => {
        if (!ignore) setState(loaded)
      },
      (error: unknown) => {
        console.warn("Could not load the host's prompts:", error)
        if (!ignore) setState({ status: "unreachable" })
      },
    )
    return () => {
      ignore = true
    }
  }, [code, attempt])

  switch (state.status) {
    case "loading":
      return <p role="status">{copy.lobby.ownPrompts.loading}</p>
    case "unreachable":
      return (
        <>
          <p role="status">{copy.lobby.ownPrompts.unreachable}</p>
          <button
            className="btn btn--secondary"
            type="button"
            onClick={() => {
              setState({ status: "loading" })
              setAttempt((n) => n + 1)
            }}
          >
            {copy.lobby.ownPrompts.retryButton}
          </button>
        </>
      )
    case "closed":
    case "not-found":
      return <p role="status">{copy.lobby.ownPrompts.gone}</p>
    case "open":
      return (
        <PromptForm
          code={code}
          phoneWordLimit={state.phoneWordLimit}
          limited={state.limited}
          savedWords={state.savedWords}
          onRoomGone={(status) => setState({ status })}
          onPendingChange={onPendingChange}
          hint={copy.lobby.ownPrompts.hint}
        />
      )
  }
}

// Closed until the host opens it: often the host's phone only runs the game.
// Once opened it stays mounted, so closing it can't drop a save on its way.
function OwnPromptsSection({ code, onPendingChange }: { code: string, onPendingChange: (pending: boolean) => void }) {
  const [opened, setOpened] = useState(false)
  return (
    <details
      className="lobby__own"
      onToggle={(event) => { if (event.currentTarget.open) setOpened(true) }}
    >
      <summary className="lobby__own-toggle">{copy.lobby.ownPrompts.toggle}</summary>
      {opened && (
        <div className="lobby__own-form">
          <OwnPrompts code={code} onPendingChange={onPendingChange} />
        </div>
      )}
    </details>
  )
}

type StartProps = {
  // Fewest prompts the game can start with, for each team. The bowl is
  // shared, so the game needs teams × this many in all.
  minWordsPerTeam: number
  teamCount: number
  // The room is closed and these are every prompt in it.
  onStart: (words: string[]) => void
  // Give up on the room and add prompts on this phone instead.
  onAddHere: () => void
}

// How many prompts are in so far, and Start game. Mounted only once the
// room exists, so it polls only then, and stops when the lobby goes away.
function StartPanel({ room, minWordsPerTeam, teamCount, onStart, onAddHere }: StartProps & { room: RoomCredentials }) {
  const minWords = minWordsPerTeam * teamCount
  const { play } = useSoundEffects()
  const { room: info, failed } = useRoomCount(room.code)
  const [starting, setStarting] = useState(false)
  const [startFailed, setStartFailed] = useState(false)
  // The host's own last prompt is still being saved.
  const [ownPending, setOwnPending] = useState(false)
  // Set once the lobby is gone (the host quit while Start game was
  // waiting), so a late answer can't start a game nobody's looking at.
  const left = useRef(false)

  useEffect(function noticeLeaving() {
    left.current = false
    return () => { left.current = true }
  }, [])

  const tooFew = info !== null && info.wordCount < minWords

  async function handleStart() {
    if (info === null || tooFew || ownPending) return
    // The count can be up to one poll old. Close enough for the question:
    // the game plays with whatever the room holds once it's closed.
    if (info.wordCount < info.wordLimit &&
      !window.confirm(copy.lobby.startShortConfirm(info.wordCount, info.wordLimit))) return

    play("tap")
    setStarting(true)
    setStartFailed(false)
    try {
      // Closing is safe to retry, so Start game is too.
      const words = await closeRoom(room)
      if (!left.current) onStart(words)
    } catch (error) {
      console.warn("Could not start the game:", error)
      if (left.current) return
      setStartFailed(true)
      setStarting(false)
    }
  }

  return (
    <>
      <div className="lobby__count" role="status">
        <p className="lobby__count-number">
          {info ? copy.lobby.count(info.wordCount, info.wordLimit) : copy.lobby.checking}
        </p>
        {failed && !startFailed && <p className="lobby__error">{copy.lobby.unreachable}</p>}
        {info?.status === "closed" && <p className="screen__hint">{copy.lobby.closed}</p>}
      </div>

      <OwnPromptsSection code={room.code} onPendingChange={setOwnPending} />

      {tooFew && <p className="screen__hint" id="lobby-too-few">{copy.lobby.tooFew(minWords, minWordsPerTeam)}</p>}
      {ownPending && !tooFew && <p className="screen__hint" id="lobby-saving-own">{copy.lobby.savingOwn}</p>}
      {startFailed && <p className="lobby__error" id="lobby-start-failed" role="alert">{copy.lobby.startFailed}</p>}

      <button
        className="btn btn--primary"
        type="button"
        disabled={info === null || tooFew || ownPending || starting}
        aria-describedby={tooFew ? "lobby-too-few" : ownPending ? "lobby-saving-own" : undefined}
        onClick={handleStart}
      >
        {starting ? copy.lobby.starting : copy.lobby.startButton}
      </button>

      {(failed || startFailed) && !starting &&
        <button className="btn btn--secondary" type="button" onClick={onAddHere}>
          {copy.lobby.addHereButton}
        </button>}
    </>
  )
}

// The host's screen while players add prompts from their own phones: the
// room to join, how many prompts are in so far, and Start game.
function LobbyScreen({ room, ...startProps }: StartProps & { room: RoomState }) {
  return (
    <section className="screen" aria-labelledby="lobby-title">
      <header className="screen__header">
        <h1 className="screen__title" id="lobby-title">
          {copy.lobby.title}
        </h1>
      </header>

      <RoomPanel state={room} />

      {room.status === "ready" && <StartPanel room={room.room} {...startProps} />}
    </section>
  )
}

export default LobbyScreen
