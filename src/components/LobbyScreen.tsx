import { copy } from "../copy/en.ts"
import type { RoomCredentials } from "../rooms/roomsApi.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { useRoomCount } from "../hooks/useRoomCount.ts"
import RoomPanel from "./RoomPanel.tsx"

// How many prompts are in so far. Mounted only once the room exists, so it
// polls only then, and stops when the lobby goes away.
function PromptCount({ room }: { room: RoomCredentials }) {
  const { room: info, failed } = useRoomCount(room.code)
  return (
    <div className="lobby__count" role="status">
      <p className="lobby__count-number">
        {info ? copy.lobby.count(info.wordCount, info.wordLimit) : copy.lobby.checking}
      </p>
      {failed && <p className="lobby__count-error">{copy.lobby.unreachable}</p>}
    </div>
  )
}

// The host's screen while players add prompts from their own phones: the
// room to join, and how many prompts are in so far.
function LobbyScreen({ room }: { room: RoomState }) {
  return (
    <section className="screen" aria-labelledby="lobby-title">
      <header className="screen__header">
        <h1 className="screen__title" id="lobby-title">
          {copy.lobby.title}
        </h1>
      </header>

      <RoomPanel state={room} />

      {room.status === "ready" && <PromptCount room={room.room} />}
    </section>
  )
}

export default LobbyScreen
