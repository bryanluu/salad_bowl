// Calls to the word-submission server (server/). Every call can fail: the
// server may be off, unreachable, or slow, so callers must handle rejections.

export type RoomCredentials = {
  code: string
  // Secret that lets this device, and only this device, close the room.
  hostToken: string
}

// Thrown when the chosen room code already belongs to an open room.
export class RoomCodeInUseError extends Error {}

// Give up on a request after this long, rather than leave the host waiting.
const requestTimeoutMs = 8000

function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL
  if (!base) throw new Error("VITE_API_URL is not set")
  return base.replace(/\/$/, "") + path
}

export type NewRoom = {
  // How many prompts the whole bowl holds.
  wordLimit: number
  // How many prompts one phone can send.
  phoneWordLimit: number
  // Without a code, the server picks a random one.
  code?: string
}

export async function createRoom(newRoom: NewRoom): Promise<RoomCredentials> {
  const { code } = newRoom
  const response = await fetch(apiUrl("/rooms"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(newRoom),
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (response.status === 409) {
    throw new RoomCodeInUseError(`Room code ${code} is in use`)
  }
  if (!response.ok) {
    throw new Error(`Creating a room failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const room = (body ?? {}) as Record<string, unknown>
  if (typeof room.code !== "string" || typeof room.hostToken !== "string") {
    throw new Error("Creating a room returned an unexpected response")
  }
  return { code: room.code, hostToken: room.hostToken }
}

// A code is available if it has no room, or only a closed or expired one.
export async function checkRoomCode(code: string): Promise<"available" | "in-use"> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(code)}`), {
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (response.status === 404) return "available"
  if (!response.ok) {
    throw new Error(`Checking room ${code} failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const { status } = (body ?? {}) as Record<string, unknown>
  return status === "open" ? "in-use" : "available"
}

export async function closeRoom(room: RoomCredentials): Promise<void> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(room.code)}/close`), {
    method: "POST",
    headers: { Authorization: `Bearer ${room.hostToken}` },
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Closing room ${room.code} failed with status ${response.status}`)
  }
}
