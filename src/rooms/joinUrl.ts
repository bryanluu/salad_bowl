// The address a player's phone opens to add prompts to a room. It's built
// from wherever this app is running, so a QR code from the dev preview opens
// the dev preview, and one from the live game opens the live game.
export function joinUrl(roomCode: string, origin = window.location.origin): string {
  const url = new URL(import.meta.env.BASE_URL, origin)
  url.searchParams.set("room", roomCode)
  return url.toString()
}

// The room code in a join link, or null when the page wasn't opened from
// one. Codes are capitals, but a typed link may not be.
export function roomCodeFromUrl(search = window.location.search): string | null {
  const code = new URLSearchParams(search).get("room")
  return code === null ? null : code.trim().toUpperCase()
}
