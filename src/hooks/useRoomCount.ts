import { useCallback, useEffect, useRef, useState } from "react"
import { getRoom, type RoomInfo } from "../rooms/roomsApi.ts"

// How often the lobby asks the server how many prompts are in (decided
// 2026-12-21). Only the count, never the prompts themselves.
export const roomPollMs = 5000

export type RoomCount = {
  // The latest answer, kept while later checks fail. Null before the first.
  room: RoomInfo | null
  // True when the latest check failed: the server is unreachable, or no
  // longer knows the room.
  failed: boolean
}

// Polls the room while the page is visible: right away, then every
// roomPollMs. Hiding the page (another app, a locked phone) pauses it, and
// showing it again checks right away. Unmounting stops it for good.
// checkNow() asks between polls, like when the host's own prompts just saved.
export function useRoomCount(code: string): RoomCount & { checkNow: () => void } {
  const [count, setCount] = useState<RoomCount>({ room: null, failed: false })
  // Set by the effect below, which owns the checking.
  const checkNowRef = useRef<() => void>(() => {})

  useEffect(function pollWhileVisible() {
    let stopped = false
    let timer: ReturnType<typeof setInterval> | undefined
    // A slow answer can take longer than roomPollMs. Skip a check while
    // the last one is still waiting, so answers can't arrive out of order.
    let checking = false
    // checkNow() came while a check was waiting. That check may have left
    // before the change it's asked about, so one more follows it.
    let checkAgain = false

    async function check() {
      if (checking) return
      checking = true
      try {
        const room = await getRoom(code)
        if (stopped) return
        setCount((previous) => room ? { room, failed: false } : { ...previous, failed: true })
      } catch (error) {
        if (stopped) return
        console.warn("Could not check the room:", error)
        setCount((previous) => ({ ...previous, failed: true }))
      } finally {
        checking = false
        if (checkAgain && !stopped) {
          checkAgain = false
          check()
        }
      }
    }

    checkNowRef.current = function checkNow() {
      if (checking) checkAgain = true
      else check()
    }

    function start() {
      if (timer !== undefined) return
      check()
      timer = setInterval(check, roomPollMs)
    }

    function pause() {
      clearInterval(timer)
      timer = undefined
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") start()
      else pause()
    }

    if (document.visibilityState === "visible") start()
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return function stopPolling() {
      stopped = true
      checkNowRef.current = () => {}
      pause()
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [code])

  const checkNow = useCallback(() => checkNowRef.current(), [])
  return { ...count, checkNow }
}
