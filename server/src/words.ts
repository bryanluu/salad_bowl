import type { DatabaseSync } from "node:sqlite"
import { inTransaction } from "./db.ts"
import { findRoom } from "./rooms.ts"

// The same rules as the app's LocalWordSource, checked again here because
// anyone can call the server.
export const minWordLength = 3
export const maxWordLength = 50

// A copy of the app's src/words/normalizeWord.ts: the server is a separate
// package and can't import from the app. Keep the two the same.
// Trims, turns runs of spaces, dashes and underscores into one space, and
// lowercases, so "Ice_Cream", "ice cream" and "ice–cream" are one prompt.
export function normalizeWord(raw: string): string {
  return raw
    .trim()
    .replace(/[\s_\-–—]+/g, " ")
    .toLowerCase()
}

export type ReplaceWordsResult =
  | { ok: true; words: string[] }
  | { ok: false; reason: "room-not-found" }
  | { ok: false; reason: "room-closed" }
  // A prompt is empty, or too short or long once normalized.
  | { ok: false; reason: "invalid-words"; words: string[] }
  | { ok: false; reason: "too-many-words"; phoneWordLimit: number }
  // The room's total would go over its word limit. spaceLeft counts what
  // this phone could send instead, its current prompts included.
  | { ok: false; reason: "room-full"; spaceLeft: number }
  // Prompts this phone sent twice, or that another phone already sent.
  | { ok: false; reason: "duplicate-words"; words: string[] }

// Replaces every prompt one phone has sent to a room with `words`, or
// changes nothing and says why. Sending an empty list removes the phone's
// prompts.
//
// `players` is how many players' prompts the phone sends: more than one when
// it also adds them for players without a device (SB-108). Each brings one
// more share of the per-phone limit; the room's total still caps them all.
export function replacePhoneWords(
  db: DatabaseSync,
  code: string,
  phoneId: string,
  words: string[],
  now = Date.now(),
  players = 1,
): ReplaceWordsResult {
  // In one transaction, so the checks below still hold when the prompts
  // are written.
  return inTransaction(db, (): ReplaceWordsResult => {
    const room = findRoom(db, code, now)
    if (!room) return { ok: false, reason: "room-not-found" }
    if (room.status === "closed") return { ok: false, reason: "room-closed" }

    const trimmed = words.map((word) => word.trim())
    const invalid = trimmed.filter((word) => {
      const length = normalizeWord(word).length
      return length < minWordLength || length > maxWordLength
    })
    if (invalid.length > 0) return { ok: false, reason: "invalid-words", words: invalid }

    if (room.phoneWordLimit !== null && trimmed.length > room.phoneWordLimit * players) {
      return { ok: false, reason: "too-many-words", phoneWordLimit: room.phoneWordLimit }
    }

    const fromOthers = db
      .prepare("SELECT normalized FROM words WHERE room_code = ? AND phone_id != ?")
      .all(room.code, phoneId)
      .map((row) => String(row.normalized))

    const spaceLeft = room.wordLimit - fromOthers.length
    if (trimmed.length > spaceLeft) return { ok: false, reason: "room-full", spaceLeft }

    // A prompt is a duplicate if another phone sent it, or if it appears
    // earlier in this list.
    const seen = new Set(fromOthers)
    const duplicates: string[] = []
    for (const word of trimmed) {
      const normalized = normalizeWord(word)
      if (seen.has(normalized)) duplicates.push(word)
      seen.add(normalized)
    }
    if (duplicates.length > 0) return { ok: false, reason: "duplicate-words", words: duplicates }

    db.prepare("DELETE FROM words WHERE room_code = ? AND phone_id = ?").run(room.code, phoneId)
    const insert = db.prepare(`
      INSERT INTO words (room_code, phone_id, word, normalized, created_at)
      VALUES (?, ?, ?, ?, ?)
    `)
    for (const word of trimmed) {
      insert.run(room.code, phoneId, word, normalizeWord(word), now)
    }
    return { ok: true, words: trimmed }
  })
}

// One phone's prompts, in the order it sent them.
export function listPhoneWords(db: DatabaseSync, code: string, phoneId: string): string[] {
  return db
    .prepare("SELECT word FROM words WHERE room_code = ? AND phone_id = ? ORDER BY rowid")
    .all(code.toUpperCase(), phoneId)
    .map((row) => String(row.word))
}

// Every prompt in a room, for the host when the game starts.
export function listRoomWords(db: DatabaseSync, code: string): string[] {
  return db
    .prepare("SELECT word FROM words WHERE room_code = ? ORDER BY rowid")
    .all(code.toUpperCase())
    .map((row) => String(row.word))
}
