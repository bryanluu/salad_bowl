import type { Word } from "../types.ts"
import { getPhoneWords, getRoom } from "./roomsApi.ts"
import { phoneIdFor } from "../persistence/phoneIds.ts"

// The room as this page first finds it. "open" carries what the form needs.
export type GuestState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "closed" }
  | { status: "unreachable" }
  // `limited`: the room limits each phone, rather than only the bowl.
  | { status: "open"; phoneWordLimit: number; limited: boolean; savedWords: Word[] }

// Finds the room, and what this phone already sent to it.
export async function loadPhone(code: string): Promise<GuestState> {
  const room = await getRoom(code)
  if (room === null) return { status: "not-found" }
  if (room.status === "closed") return { status: "closed" }
  const savedWords = await getPhoneWords(code, phoneIdFor(code))
  // Without a per-phone limit, a phone can fill what other phones left.
  // Others may send more while this page is open; the server says so then.
  const spaceLeft = room.wordLimit - (room.wordCount - savedWords.length)
  return {
    status: "open",
    phoneWordLimit: room.phoneWordLimit ?? spaceLeft,
    limited: room.phoneWordLimit !== null,
    savedWords,
  }
}
