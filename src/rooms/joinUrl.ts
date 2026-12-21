// The address a player's phone opens to add prompts to a room. It's built
// from wherever this app is running, so a QR code from the dev preview opens
// the dev preview, and one from the live game opens the live game.
export function joinUrl(roomCode: string, origin = window.location.origin): string {
  const url = new URL(import.meta.env.BASE_URL, origin)
  url.searchParams.set('room', roomCode)
  return url.toString()
}
