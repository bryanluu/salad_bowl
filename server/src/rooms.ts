import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { generateRoomCode } from './roomCode.ts'

// What anyone with the code may see. The host token is deliberately not here,
// so a route can't send it by accident.
export type Room = {
  code: string
  wordLimit: number
  status: 'open' | 'closed'
}

export type CloseResult = 'closed' | 'not-found' | 'wrong-token'

const maxCodeAttempts = 20

// generateCode is a parameter so tests can force two rooms to pick the same code.
export function createRoom(
  db: DatabaseSync,
  wordLimit: number,
  generateCode: () => string = generateRoomCode,
): { code: string; hostToken: string } {
  const hostToken = randomUUID()
  const insert = db.prepare(`
    INSERT INTO rooms (code, word_limit, host_token, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT (code) DO NOTHING
  `)

  for (let attempt = 0; attempt < maxCodeAttempts; attempt++) {
    const code = generateCode()
    const result = insert.run(code, wordLimit, hostToken, Date.now())
    // No row is added when the code is already taken, so try another.
    if (Number(result.changes) === 1) return { code, hostToken }
  }
  throw new Error(`No free room code after ${maxCodeAttempts} attempts`)
}

export function findRoom(db: DatabaseSync, code: string): Room | undefined {
  const row = db
    .prepare('SELECT code, word_limit, status FROM rooms WHERE code = ?')
    .get(code.toUpperCase())
  if (row === undefined) return undefined

  return {
    code: String(row.code),
    wordLimit: Number(row.word_limit),
    status: row.status === 'open' ? 'open' : 'closed',
  }
}

export function closeRoom(db: DatabaseSync, code: string, hostToken: string): CloseResult {
  const roomCode = code.toUpperCase()
  const row = db.prepare('SELECT host_token FROM rooms WHERE code = ?').get(roomCode)
  if (row === undefined) return 'not-found'
  if (row.host_token !== hostToken) return 'wrong-token'

  db.prepare("UPDATE rooms SET status = 'closed' WHERE code = ?").run(roomCode)
  return 'closed'
}
