import { useRef, useState } from "react"
import { createRoom, RoomCodeInUseError, type NewRoom, type RoomCredentials } from "../rooms/roomsApi.ts"

export type RoomState =
  | { status: "off" }
  | { status: "creating" }
  | { status: "ready"; room: RoomCredentials }
  // "given-up": the host chose to fill the bowl on this phone instead.
  | { status: "failed"; reason: "code-in-use" | "unreachable" | "given-up" }

// Holds the room for the current game. openRoom is called from an event
// handler (the host tapping Start game), so each tap creates exactly one room.
// `restored` is a room from before a reload (lobbyStorage.ts).
export function useRoom(restored?: RoomCredentials) {
  const [room, setRoom] = useState<RoomState>(restored ? { status: "ready", room: restored } : { status: "off" })
  // Numbers each request. An answer that arrives after a newer request, or
  // after clearRoom, belongs to a game the host has left, and is ignored.
  const latestRequest = useRef(0)

  function openRoom(newRoom: NewRoom) {
    const request = ++latestRequest.current
    setRoom({ status: "creating" })
    createRoom(newRoom).then(
      (credentials) => {
        if (request === latestRequest.current) setRoom({ status: "ready", room: credentials })
      },
      (error: unknown) => {
        console.warn("Could not create a room:", error)
        const reason = error instanceof RoomCodeInUseError ? "code-in-use" : "unreachable"
        if (request === latestRequest.current) setRoom({ status: "failed", reason })
      },
    )
  }

  function clearRoom() {
    latestRequest.current++
    setRoom({ status: "off" })
  }

  // Leaves the room for good, and says so on word entry.
  function giveUpRoom() {
    latestRequest.current++
    setRoom({ status: "failed", reason: "given-up" })
  }

  return { room, openRoom, clearRoom, giveUpRoom }
}
