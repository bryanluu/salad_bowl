import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { generateRoomCode } from './roomCode.ts'

// An open room that is never closed (say the host's phone died) expires after
// this long. It then counts as closed, and its code can be used again.
export const roomLifetimeMs = 24 * 60 * 60 * 1000

// What anyone with the code may see. The host token is deliberately not here,
// so a route can't send it by accident.
export type Room = {
  code: string
  wordLimit: number
  status: 'open' | 'closed'
}

export type CreateRoomResult =
  | { ok: true; code: string; hostToken: string }
  | { ok: false; reason: 'code-in-use' }

export type CloseResult = 'closed' | 'not-found' | 'wrong-token'

type CreateRoomOptions = {
  wordLimit: number
  // A code the host chose. Without one, a random code is picked.
  code?: string
  // Tests pass these to control the code picked and the time.
  generateCode?: () => string
  now?: number
}

const maxCodeAttempts = 20

export function createRoom(db: DatabaseSync, options: CreateRoomOptions): CreateRoomResult {
  const { wordLimit, generateCode = generateRoomCode, now = Date.now() } = options
  const hostToken = randomUUID()
  // Adds a room. If the code already has a room that is closed or expired,
  // that room is replaced. If it has an open one, nothing changes.
  const insert = db.prepare(`
    INSERT INTO rooms (code, word_limit, status, host_token, created_at)
    VALUES (?, ?, 'open', ?, ?)
    ON CONFLICT (code) DO UPDATE SET
      word_limit = excluded.word_limit,
      status = 'open',
      host_token = excluded.host_token,
      created_at = excluded.created_at
    WHERE rooms.status = 'closed' OR rooms.created_at < ?
  `)
  function tryCode(code: string): boolean {
    const result = insert.run(code, wordLimit, hostToken, now, now - roomLifetimeMs)
    return Number(result.changes) === 1
  }

  if (options.code !== undefined) {
    const code = options.code.toUpperCase()
    return tryCode(code) ? { ok: true, code, hostToken } : { ok: false, reason: 'code-in-use' }
  }

  for (let attempt = 0; attempt < maxCodeAttempts; attempt++) {
    const code = generateCode()
    if (tryCode(code)) return { ok: true, code, hostToken }
  }
  throw new Error(`No free room code after ${maxCodeAttempts} attempts`)
}

export function findRoom(db: DatabaseSync, code: string, now = Date.now()): Room | undefined {
  // An expired room is reported as closed, even though its row still says open.
  const row = db
    .prepare(`
      SELECT
        code,
        word_limit,
        CASE WHEN status = 'open' AND created_at >= ? THEN 'open' ELSE 'closed' END AS status
      FROM rooms
      WHERE code = ?
    `)
    .get(now - roomLifetimeMs, code.toUpperCase())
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
