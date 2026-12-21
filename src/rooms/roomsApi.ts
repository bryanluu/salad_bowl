// Calls to the word-submission server (server/). Every call can fail: the
// server may be off, unreachable, or slow, so callers must handle rejections.

export type RoomCredentials = {
  code: string
  // Secret that lets this device, and only this device, close the room.
  hostToken: string
}

// Give up on a request after this long, rather than leave the host waiting.
const requestTimeoutMs = 8000

function apiUrl(path: string): string {
  const base = import.meta.env.VITE_API_URL
  if (!base) throw new Error('VITE_API_URL is not set')
  return base.replace(/\/$/, '') + path
}

export async function createRoom(wordLimit: number): Promise<RoomCredentials> {
  const response = await fetch(apiUrl('/rooms'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wordLimit }),
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Creating a room failed with status ${response.status}`)
  }

  const body: unknown = await response.json()
  const { code, hostToken } = (body ?? {}) as Record<string, unknown>
  if (typeof code !== 'string' || typeof hostToken !== 'string') {
    throw new Error('Creating a room returned an unexpected response')
  }
  return { code, hostToken }
}

export async function closeRoom(room: RoomCredentials): Promise<void> {
  const response = await fetch(apiUrl(`/rooms/${encodeURIComponent(room.code)}/close`), {
    method: 'POST',
    headers: { Authorization: `Bearer ${room.hostToken}` },
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`Closing room ${room.code} failed with status ${response.status}`)
  }
}
