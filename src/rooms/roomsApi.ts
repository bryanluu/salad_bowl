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
export const requestTimeoutMs = 8000

export function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL
  if (!base) throw new Error("VITE_API_URL is not set")
  return base.replace(/\/$/, "") + path
}

export type NewRoom = {
  // How many prompts the whole bowl holds.
  wordLimit: number
  // How many prompts one phone can send. Without it, a phone can send up
  // to the space left in the bowl.
  phoneWordLimit?: number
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

export type RoomInfo = {
  code: string
  // An expired room is reported as closed.
  status: "open" | "closed"
  wordLimit: number
  // Empty when a phone can send any number, up to the bowl's space.
  phoneWordLimit: number | null
  // How many prompts the room has so far, from every phone.
  wordCount: number
}

function roomPath(code: string): string {
  return `/rooms/${encodeURIComponent(code)}`
}

function phoneWordsPath(code: string, phoneId: string): string {
  return `${roomPath(code)}/phones/${encodeURIComponent(phoneId)}/words`
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

// Resolves to null when there's no room with this code.
export async function getRoom(code: string): Promise<RoomInfo | null> {
  const response = await fetch(apiUrl(roomPath(code)), {
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (response.status === 404) return null
  if (!response.ok) {
    throw new Error(`Getting room ${code} failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const room = (body ?? {}) as Record<string, unknown>
  const phoneWordLimit = room.phoneWordLimit ?? null
  if (
    typeof room.code !== "string" ||
    (room.status !== "open" && room.status !== "closed") ||
    typeof room.wordLimit !== "number" ||
    (phoneWordLimit !== null && typeof phoneWordLimit !== "number") ||
    typeof room.wordCount !== "number"
  ) {
    throw new Error(`Getting room ${code} returned an unexpected response`)
  }
  return {
    code: room.code,
    status: room.status,
    wordLimit: room.wordLimit,
    phoneWordLimit,
    wordCount: room.wordCount,
  }
}

// A code is available if it has no room, or only a closed or expired one.
export async function checkRoomCode(code: string): Promise<"available" | "in-use"> {
  const room = await getRoom(code)
  return room?.status === "open" ? "in-use" : "available"
}

// The prompts this phone sent to the room before, so a reload keeps them.
export async function getPhoneWords(code: string, phoneId: string): Promise<string[]> {
  const response = await fetch(apiUrl(phoneWordsPath(code, phoneId)), {
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Getting this phone's prompts failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const { words } = (body ?? {}) as Record<string, unknown>
  if (!isStringArray(words)) {
    throw new Error("Getting this phone's prompts returned an unexpected response")
  }
  return words
}

// Why the server refused a phone's prompts. Each one gets its own message.
export type SendRefusal =
  | { reason: "room-not-found" }
  | { reason: "room-closed" }
  | { reason: "too-many-words"; phoneWordLimit: number }
  | { reason: "room-full"; spaceLeft: number }
  | { reason: "duplicate-words"; words: string[] }
  | { reason: "invalid-words"; words: string[] }

export type SendResult = { ok: true; words: string[] } | ({ ok: false } & SendRefusal)

// Replaces everything this phone sent to the room before. Rejects only when
// the server can't be reached or answers with something unexpected.
//
// `players`: how many players' prompts these are, the phone's own and those
// of players without a device (SB-108). Left out for 1.
export async function sendPhoneWords(code: string, phoneId: string, words: string[], players = 1): Promise<SendResult> {
  const response = await fetch(apiUrl(phoneWordsPath(code, phoneId)), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(players === 1 ? { words } : { words, players }),
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  const body: unknown = await response.json().catch(() => null)
  const answer = (body ?? {}) as Record<string, unknown>

  if (response.ok && isStringArray(answer.words)) return { ok: true, words: answer.words }
  switch (answer.error) {
    case "room-not-found":
    case "room-closed":
      return { ok: false, reason: answer.error }
    case "too-many-words":
      if (typeof answer.phoneWordLimit === "number") {
        return { ok: false, reason: "too-many-words", phoneWordLimit: answer.phoneWordLimit }
      }
      break
    case "room-full":
      if (typeof answer.spaceLeft === "number") {
        return { ok: false, reason: "room-full", spaceLeft: answer.spaceLeft }
      }
      break
    case "duplicate-words":
    case "invalid-words":
      if (isStringArray(answer.words)) return { ok: false, reason: answer.error, words: answer.words }
      break
  }
  throw new Error(`Sending prompts failed with status ${response.status}`)
}

// Locks the room and resolves to every prompt in it, from every phone: the
// host's one fetch at game start. Closing an already closed room is fine, so
// it's safe to retry.
export async function closeRoom(room: RoomCredentials): Promise<string[]> {
  const response = await fetch(apiUrl(`${roomPath(room.code)}/close`), {
    method: "POST",
    headers: { Authorization: `Bearer ${room.hostToken}` },
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Closing room ${room.code} failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const { words } = (body ?? {}) as Record<string, unknown>
  if (!isStringArray(words)) {
    throw new Error(`Closing room ${room.code} returned an unexpected response`)
  }
  return words
}
