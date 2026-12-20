import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { config } from './config.ts'
// Routes only. Listening on a port happens in index.ts, so tests can call
// the app directly.
export const app = new Hono()

app.use('*', cors({ origin: config.allowedOrigins }))
app.get('/health', (c) => c.json({ status: 'ok' }))
