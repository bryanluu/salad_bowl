import { useEffect, useRef, useState } from "react"
import { copy } from "../copy/en.ts"
import { closeRoom, type RoomCredentials } from "../rooms/roomsApi.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { useRoomCount } from "../hooks/useRoomCount.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import RoomPanel from "./RoomPanel.tsx"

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
  // Set once the lobby is gone (the host quit while Start game was
  // waiting), so a late answer can't start a game nobody's looking at.
  const left = useRef(false)

  useEffect(function noticeLeaving() {
    left.current = false
    return () => { left.current = true }
  }, [])

  const tooFew = info !== null && info.wordCount < minWords

  async function handleStart() {
    if (info === null || tooFew) return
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
      </div>

      {tooFew && <p className="screen__hint" id="lobby-too-few">{copy.lobby.tooFew(minWords, minWordsPerTeam)}</p>}
      {startFailed && <p className="lobby__error" id="lobby-start-failed" role="alert">{copy.lobby.startFailed}</p>}

      <button
        className="btn btn--primary"
        type="button"
        disabled={info === null || tooFew || starting}
        aria-describedby={tooFew ? "lobby-too-few" : undefined}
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
