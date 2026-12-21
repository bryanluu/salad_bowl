import { useEffect, useState } from 'react'
import { createRoom, type RoomCredentials } from '../rooms/roomsApi'

export type RoomState =
  | { status: 'off' }
  | { status: 'creating' }
  | { status: 'ready'; room: RoomCredentials }
  | { status: 'failed' }

// Creates a room on the server when `enabled`, and reports how that went.
export function useRoom(enabled: boolean, wordLimit: number): RoomState {
  const [state, setState] = useState<RoomState>(
    enabled ? { status: 'creating' } : { status: 'off' },
  )

  useEffect(() => {
    if (!enabled) return
    // Set when the screen goes away (or the inputs change) before the server
    // answers, so a late answer can't update a screen that has moved on. In
    // development, React's StrictMode runs this twice, so two rooms are
    // created and the first is ignored.
    let ignore = false
    createRoom(wordLimit).then(
      (room) => {
        if (!ignore) setState({ status: 'ready', room })
      },
      (error: unknown) => {
        console.warn('Could not create a room:', error)
        if (!ignore) setState({ status: 'failed' })
      },
    )
    return () => {
      ignore = true
    }
  }, [enabled, wordLimit])

  return state
}
