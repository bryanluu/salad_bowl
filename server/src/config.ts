// All settings come from environment variables, so the server can move to
// another host without code changes. The defaults are for local development.

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT must be a number from 1 to 65535, got "${process.env.PORT}"`)
}

// Comma-separated list, e.g. "https://example.com,http://localhost:5173"
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin !== '')

export const config = { port, allowedOrigins }
