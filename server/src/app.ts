import type { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { config } from './config.ts'
import { closeRoom, createRoom, findRoom } from './rooms.ts'

// The biggest game the app allows: 30 players with 15 words each.
const maxWordLimit = 450

// Routes only. Listening on a port happens in index.ts, so tests can call
// the app directly.
export function createApp(db: DatabaseSync) {
  const app = new Hono()

  app.use('*', cors({ origin: config.allowedOrigins }))

  app.get('/health', (c) => c.json({ status: 'ok' }))

  app.post('/rooms', async (c) => {
    // A missing or malformed JSON body becomes null, and is rejected below.
    const body = await c.req.json<{ wordLimit?: unknown } | null>().catch(() => null)
    const wordLimit = body?.wordLimit
    if (
      typeof wordLimit !== 'number' ||
      !Number.isInteger(wordLimit) ||
      wordLimit < 1 ||
      wordLimit > maxWordLimit
    ) {
      return c.json({ error: 'invalid-word-limit' }, 400)
    }

    return c.json(createRoom(db, wordLimit), 201)
  })

  app.get('/rooms/:code', (c) => {
    const roomCode = c.req.param('code')
    const room = findRoom(db, roomCode)
    if (room) {
      return c.json(room)
    } else {
      c.status(404)
      return c.json({ error: 'room-not-found' })
    }
  })

  app.post('/rooms/:code/close', (c) => {
    // The host sends its token as "Authorization: Bearer <token>".
    const authorization = c.req.header('Authorization') ?? ''
    const hostToken = authorization.replace(/^Bearer /, '')

    const result = closeRoom(db, c.req.param('code'), hostToken)
    if (result === 'not-found') return c.json({ error: 'room-not-found' }, 404)
    if (result === 'wrong-token') return c.json({ error: 'wrong-host-token' }, 403)
    return c.json({ status: 'closed' })
  })

  return app
}
