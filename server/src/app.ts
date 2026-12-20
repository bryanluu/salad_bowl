import { Hono } from 'hono'

// Routes only. Listening on a port happens in index.ts, so tests can call
// the app directly.
export const app = new Hono()

app.get('/health', (c) => c.json({ status: 'ok' }))
