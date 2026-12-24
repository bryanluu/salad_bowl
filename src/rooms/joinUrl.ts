import { onlyByOverride } from "../flags.ts"

// The address a player's phone opens to add prompts to a room. It's built
// from wherever this app is running, so a QR code from the dev preview opens
// the dev preview, and one from the live game opens the live game.
//
// When the phones flag is on in this browser only by an override, the link
// carries it (`&flags=phones`): the guest's phone has the build's default,
// and the link is the only way to tell it.
export function joinUrl(
  roomCode: string,
  origin = window.location.origin,
  carryPhonesFlag = onlyByOverride("phones"),
): string {
  const url = new URL(import.meta.env.BASE_URL, origin)
  url.searchParams.set("room", roomCode)
  if (carryPhonesFlag) url.searchParams.set("flags", "phones")
  return url.toString()
}

// The join link from the start screen's Join game (`&from=start`): the
// guest page then offers a way back, which a scanned QR code doesn't need.
export function joinUrlFromStart(roomCode: string, origin = window.location.origin): string {
  const url = new URL(joinUrl(roomCode, origin))
  url.searchParams.set("from", "start")
  return url.toString()
}

// Whether this page was opened by joinUrlFromStart.
export function cameFromStart(search = window.location.search): boolean {
  return new URLSearchParams(search).get("from") === "start"
}

// The start screen's address, for leaving the guest page. Like joinUrl, it
// carries the phones flag when only an override turned it on, so a guest
// who goes on to host still gets phones games.
export function startUrl(
  origin = window.location.origin,
  carryPhonesFlag = onlyByOverride("phones"),
): string {
  const url = new URL(import.meta.env.BASE_URL, origin)
  if (carryPhonesFlag) url.searchParams.set("flags", "phones")
  return url.toString()
}

// The room code in a join link, or null when the page wasn't opened from
// one. Codes are capitals, but a typed link may not be.
export function roomCodeFromUrl(search = window.location.search): string | null {
  const code = new URLSearchParams(search).get("room")
  return code === null ? null : code.trim().toUpperCase()
}
