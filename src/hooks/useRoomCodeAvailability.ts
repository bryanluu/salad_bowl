import { useEffect, useState } from "react"
import { checkRoomCode } from "../rooms/roomsApi.ts"

export type RoomCodeAvailability = "idle" | "checking" | "available" | "in-use" | "unreachable"

type CheckedAvailability = "available" | "in-use" | "unreachable"

// Wait for a pause in typing before asking the server, so each keystroke
// doesn't send a request.
const checkDelayMs = 400

type CheckResult = { code: string; availability: CheckedAvailability }

async function askServer(code: string): Promise<CheckedAvailability> {
  try {
    return await checkRoomCode(code)
  } catch (error) {
    console.warn("Could not check the room code:", error)
    return "unreachable"
  }
}

// Asks the server whether `code` is free: after a pause in typing while
// `enabled`, or right away with checkNow (when the host taps Start game).
export function useRoomCodeAvailability(code: string, enabled: boolean) {
  const [result, setResult] = useState<CheckResult | null>(null)

  useEffect(function checkAfterTypingPauses() {
    if (!enabled) return
    let ignore = false
    const timer = setTimeout(() => {
      askServer(code).then((availability) => {
        if (!ignore) setResult({ code, availability })
      })
    }, checkDelayMs)
    // The code changed or the screen closed: cancel a pending check and
    // ignore an answer still on its way.
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [code, enabled])

  // Uses the answer for this code if there is one, or asks for it now.
  async function checkNow(): Promise<CheckedAvailability> {
    if (result !== null && result.code === code) return result.availability
    const availability = await askServer(code)
    setResult({ code, availability })
    return availability
  }

  let availability: RoomCodeAvailability = "idle"
  if (enabled) {
    // Until the answer for this exact code arrives, it's still being checked.
    availability = result !== null && result.code === code ? result.availability : "checking"
  }
  return { availability, checkNow }
}
