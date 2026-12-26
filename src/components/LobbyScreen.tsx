import { useEffect, useRef, useState } from "react"
import { copy } from "../copy/en.ts"
import { loadPhone, type GuestState } from "../rooms/loadPhone.ts"
import { closeRoom, type RoomCredentials } from "../rooms/roomsApi.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { useRoomCount, type RoomCount } from "../hooks/useRoomCount.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useConfirm } from "../hooks/useConfirm.tsx"
import RoomPanel from "./RoomPanel.tsx"
import PromptForm from "./PromptForm.tsx"

// The host's own prompts, sent to the room like any guest's phone, so the
// same limits and duplicate checks apply. Loads what this phone already
// sent, then shows the guest page's form.
type OwnPromptsProps = {
  code: string
  onPendingChange: (pending: boolean) => void
  onSaved: () => void
}

function OwnPrompts({ code, onPendingChange, onSaved }: OwnPromptsProps) {
  const { play } = useSoundEffects()
  const [state, setState] = useState<GuestState>({ status: "loading" })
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
      return <p className="loading" role="status">{copy.lobby.ownPrompts.loading}</p>
    case "unreachable":
      return (
        <>
          <p role="status">{copy.lobby.ownPrompts.unreachable}</p>
          <button
            className="btn btn--secondary"
            type="button"
            onClick={() => {
              play("tap")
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
          onSaved={onSaved}
          hint={copy.lobby.ownPrompts.hint}
        />
      )
  }
}

type Tab = "join" | "own"
const tabs: Tab[] = ["join", "own"]

// The room's join code and the host's own prompts, one at a time: guests
// scan the host's screen, so the host's prompts mustn't show beside the QR
// code. Follows the ARIA tabs pattern: arrow keys move between tabs.
// https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
// While the room is set up (creating), the same tabs, so nothing moves when
// it's ready: My prompts waits for the room.
function LobbyTabs({ room, ...ownProps }: { room: RoomState & { status: "ready" | "creating" } } & Omit<OwnPromptsProps, "code">) {
  const [tab, setTab] = useState<Tab>("join")
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ join: null, own: null })

  function select(next: Tab) {
    setTab(next)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    const index = tabs.indexOf(tab)
    let next: Tab | null = null
    if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length]
    if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length]
    if (event.key === "Home") next = tabs[0]
    if (event.key === "End") next = tabs[tabs.length - 1]
    if (next === null) return
    event.preventDefault()
    select(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <div className="lobby__tabs">
      <div className="tabs" role="tablist" aria-label={copy.lobby.tabs.label}>
        {tabs.map((name) => (
          <button
            key={name}
            ref={(element) => { tabRefs.current[name] = element }}
            className="tabs__tab"
            type="button"
            role="tab"
            id={`lobby-tab-${name}`}
            aria-selected={tab === name}
            aria-controls={`lobby-panel-${name}`}
            tabIndex={tab === name ? 0 : -1}
            disabled={name === "own" && room.status !== "ready"}
            onClick={() => select(name)}
            onKeyDown={handleKeyDown}
          >
            {copy.lobby.tabs[name]}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="lobby-panel-join" aria-labelledby="lobby-tab-join" hidden={tab !== "join"}>
        <RoomPanel state={room} />
      </div>
      <div
        className="lobby__own"
        role="tabpanel"
        id="lobby-panel-own"
        aria-labelledby="lobby-tab-own"
        hidden={tab !== "own"}
      >
        {/* Loads with the lobby, so the tab is ready when the host opens
            it, and stays mounted while hidden, so switching tabs can't drop
            a save on its way. */}
        {room.status === "ready" && <OwnPrompts code={room.room.code} {...ownProps} />}
      </div>
    </div>
  )
}

type StartProps = {
  // The room is closed and these are every prompt in it.
  onStart: (words: string[]) => void
  // Give up on the room and add prompts on this phone instead.
  onAddHere: () => void
}

export type WithoutDevice = { players: number, limited: boolean }

type StartPanelProps = StartProps & {
  room: RoomCredentials
  // SB-113: players setup said have no device, and whether each device is
  // limited, for the hint under the count.
  withoutDevice: WithoutDevice
  // The room's count, from the lobby's polling.
  count: RoomCount
  ownPending: boolean
}

// How many prompts are in so far, and Start game.
function StartPanel({ room, count, ownPending, withoutDevice, onStart, onAddHere }: StartPanelProps) {
  const { play } = useSoundEffects()
  const { ask } = useConfirm()
  const { room: info, failed } = count
  const [starting, setStarting] = useState(false)
  const [startFailed, setStartFailed] = useState(false)
  // Set once the lobby is gone (the host quit while Start game was
  // waiting), so a late answer can't start a game nobody's looking at.
  const left = useRef(false)

  useEffect(function noticeLeaving() {
    left.current = false
    return () => { left.current = true }
  }, [])

  // Starting now means random prompts for the rest, so it looks and reads
  // differently from starting with a full bowl.
  const short = info !== null && info.wordCount < info.wordLimit
  // Until the first count comes back, show the short look: a new room is
  // almost always short, so the button doesn't flash green first, and it
  // only turns green when the bowl really is full.
  const looksShort = info === null || short

  function handleStart() {
    if (info === null || ownPending) return
    // The count can be up to one poll old. Close enough for the question:
    // the game gets whatever the room holds once it's closed, and random
    // prompts fill the rest.
    if (info.wordCount < info.wordLimit) {
      ask(copy.lobby.startShortConfirm(info.wordCount, info.wordLimit), "tap", (start) => {
        if (start) void startGame()
      })
      return
    }
    play("tap")
    void startGame()
  }

  async function startGame() {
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
        {/* Under the count everyone watches while scanning the QR code,
            while the room still takes prompts. */}
        {withoutDevice.players > 0 && info?.status !== "closed" &&
          <p className="screen__hint lobby__without-device">
            {copy.lobby.withoutDevice(withoutDevice.players, withoutDevice.limited)}
          </p>}
      </div>

      {ownPending && <p className="screen__hint" id="lobby-saving-own">{copy.lobby.savingOwn}</p>}
      {startFailed && <p className="lobby__error" id="lobby-start-failed" role="alert">{copy.lobby.startFailed}</p>}

      {/* A new button when the style changes (key), so it doesn't fade
          between white and green. */}
      <button
        key={looksShort ? "anyway" : "start"}
        className={looksShort ? "btn btn--outline" : "btn btn--primary"}
        type="button"
        disabled={info === null || ownPending || starting}
        aria-describedby={ownPending ? "lobby-saving-own" : undefined}
        onClick={handleStart}
      >
        {starting ? copy.lobby.starting : looksShort ? copy.lobby.startAnywayButton : copy.lobby.startButton}
      </button>

      {/* Only once Start game has failed, or when no count has ever come
          back (Start game can't be tapped then). A failed check after that
          is often a passing blip, and it keeps trying by itself. */}
      {(startFailed || (failed && info === null)) && !starting && <>
        <button
          className="btn btn--secondary"
          type="button"
          aria-describedby="lobby-add-here-note"
          onClick={() => ask(copy.lobby.addHereConfirm, "tap", (yes) => { if (yes) onAddHere() })}
        >
          {copy.lobby.addHereButton}
        </button>
        <p className="screen__hint lobby__note" id="lobby-add-here-note">{copy.lobby.addHereNote}</p>
      </>}
    </>
  )
}

// The lobby while its room is set up: the ready lobby's layout, still
// checking, with Start game not yet available.
function PendingLobby({ room }: { room: RoomState & { status: "creating" } }) {
  return (
    <>
      <LobbyTabs room={room} onPendingChange={() => { }} onSaved={() => { }} />
      {/* Not checking yet: there's no room. Hidden, but keeping its place. */}
      <div className="lobby__count lobby__count--waiting" aria-hidden="true">
        <p className="lobby__count-number">{copy.lobby.checking}</p>
      </div>
      <button className="btn btn--outline" type="button" disabled>
        {copy.lobby.startAnywayButton}
      </button>
    </>
  )
}

// The lobby once its room exists. Polls the count only then, and stops when
// the lobby goes away.
function ReadyLobby({ room, withoutDevice, ...startProps }: StartProps & {
  room: RoomState & { status: "ready" }
  withoutDevice: WithoutDevice
}) {
  const { checkNow, ...count } = useRoomCount(room.room.code)
  // The host's own last prompt is still being saved.
  const [ownPending, setOwnPending] = useState(false)
  return (
    <>
      {/* The host's own save changes the count: show it now, not next poll. */}
      <LobbyTabs room={room} onPendingChange={setOwnPending} onSaved={checkNow} />
      <StartPanel room={room.room} count={count} ownPending={ownPending} withoutDevice={withoutDevice} {...startProps} />
    </>
  )
}

// The host's screen while players add prompts from their own phones: the
// room to join, how many prompts are in so far, and Start game.
function LobbyScreen({ room, onCancel, withoutDevice = { players: 0, limited: true }, ...startProps }: StartProps & {
  room: RoomState
  // Players setup said have no device (SB-113). None by default.
  withoutDevice?: WithoutDevice
  // Gives up on this game: the footer's Quit, confirmation included.
  onCancel?: () => void
}) {
  return (
    <section className="screen" aria-labelledby="lobby-title">
      <header className="screen__header">
        <h1 className="screen__title" id="lobby-title">
          {copy.lobby.title}
        </h1>
      </header>

      {room.status === "ready"
        ? <ReadyLobby room={room} withoutDevice={withoutDevice} {...startProps} />
        : room.status === "creating"
          ? <PendingLobby room={room} />
          : <RoomPanel state={room} />}

      {/* Quit is also in the footer, by the logo, but that's easy to miss. */}
      {onCancel &&
        <button className="btn btn--danger" type="button" onClick={onCancel}>
          {copy.lobby.cancelButton}
        </button>}
    </section>
  )
}

export default LobbyScreen
