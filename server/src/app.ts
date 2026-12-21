import type { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { config } from './config.ts'
import { isValidRoomCode } from './roomCode.ts'
import { closeRoom, createRoom, findRoom } from './rooms.ts'
import { listPlayerWords, listRoomWords, replacePlayerWords } from './words.ts'

// The biggest game the app allows: 30 players with 15 words each.
const maxWordLimit = 450
const maxPhoneWordLimit = 15

// A phone's id is a random UUID it makes once (crypto.randomUUID()). The
// server only checks the format, so nothing else can sneak into the URL.
const playerIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isIntegerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

// Routes only. Listening on a port happens in index.ts, so tests can call
// the app directly.
export function createApp(db: DatabaseSync) {
  const app = new Hono()

  app.use('*', cors({ origin: config.allowedOrigins }))

  app.get('/health', (c) => c.json({ status: 'ok' }))

  app.post('/rooms', async (c) => {
    // A missing or malformed JSON body becomes null, and is rejected below.
    const body = await c.req
      .json<{ wordLimit?: unknown; phoneWordLimit?: unknown; code?: unknown } | null>()
      .catch(() => null)
    const wordLimit = body?.wordLimit
    if (!isIntegerBetween(wordLimit, 1, maxWordLimit)) {
      return c.json({ error: 'invalid-word-limit' }, 400)
    }

    // Optional. Without it, a shared phone can send up to the room's total.
    const phoneWordLimit = body?.phoneWordLimit
    if (phoneWordLimit !== undefined && !isIntegerBetween(phoneWordLimit, 1, maxPhoneWordLimit)) {
      return c.json({ error: 'invalid-phone-word-limit' }, 400)
    }

    // The code is optional. Without one, the server picks a random code.
    let code: string | undefined
    if (body?.code !== undefined) {
      // Codes are stored in capitals, so "party" means PARTY.
      if (typeof body.code !== 'string' || !isValidRoomCode(body.code.toUpperCase())) {
        return c.json({ error: 'invalid-room-code' }, 400)
      }
      code = body.code.toUpperCase()
    }

    const result = createRoom(db, { wordLimit, phoneWordLimit, code })
    if (!result.ok) return c.json({ error: 'room-code-in-use' }, 409)
    return c.json({ code: result.code, hostToken: result.hostToken }, 201)
  })

  app.get('/rooms/:code', (c) => {
    const room = findRoom(db, c.req.param('code'))
    if (!room) return c.json({ error: 'room-not-found' }, 404)
    return c.json(room)
  })

  app.post('/rooms/:code/close', (c) => {
    // The host sends its token as "Authorization: Bearer <token>".
    const authorization = c.req.header('Authorization') ?? ''
    const hostToken = authorization.replace(/^Bearer /, '')

    const code = c.req.param('code')
    const result = closeRoom(db, code, hostToken)
    if (result === 'not-found') return c.json({ error: 'room-not-found' }, 404)
    if (result === 'wrong-token') return c.json({ error: 'wrong-host-token' }, 403)
    // The host's one fetch at game start: closing and every prompt together.
    return c.json({ status: 'closed', words: listRoomWords(db, code) })
  })

  // Replaces every prompt this phone has sent to the room.
  app.put('/rooms/:code/players/:playerId/words', async (c) => {
    const playerId = c.req.param('playerId')
    if (!playerIdPattern.test(playerId)) return c.json({ error: 'invalid-player-id' }, 400)

    const body = await c.req.json<{ words?: unknown } | null>().catch(() => null)
    const words = body?.words
    if (
      !Array.isArray(words) ||
      words.length > maxWordLimit ||
      !words.every((word) => typeof word === 'string')
    ) {
      return c.json({ error: 'invalid-words' }, 400)
    }

    const result = replacePlayerWords(db, c.req.param('code'), playerId, words)
    if (result.ok) return c.json({ words: result.words })
    switch (result.reason) {
      case 'room-not-found':
        return c.json({ error: 'room-not-found' }, 404)
      case 'room-closed':
        return c.json({ error: 'room-closed' }, 409)
      case 'invalid-words':
        return c.json({ error: 'invalid-words', words: result.words }, 400)
      case 'too-many-words':
        return c.json({ error: 'too-many-words', phoneWordLimit: result.phoneWordLimit }, 400)
      case 'room-full':
        return c.json({ error: 'room-full', spaceLeft: result.spaceLeft }, 409)
      case 'duplicate-words':
        return c.json({ error: 'duplicate-words', words: result.words }, 409)
    }
  })

  // The prompts this phone sent, so a player who reloads the page sees them.
  app.get('/rooms/:code/players/:playerId/words', (c) => {
    const playerId = c.req.param('playerId')
    if (!playerIdPattern.test(playerId)) return c.json({ error: 'invalid-player-id' }, 400)

    const code = c.req.param('code')
    if (!findRoom(db, code)) return c.json({ error: 'room-not-found' }, 404)
    return c.json({ words: listPlayerWords(db, code, playerId) })
  })

  return app
}
