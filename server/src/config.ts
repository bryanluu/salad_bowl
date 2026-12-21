// All settings come from environment variables, so the server can move to
// another host without code changes. The defaults are for local development.

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`PORT must be a number from 1 to 65535, got "${process.env.PORT}"`)
}

// Comma-separated list, e.g. "https://example.com,http://localhost:5173"
// Vite's dev server can be opened at either default address, and the browser
// treats them as different origins.
const defaultOrigins = 'http://localhost:5173,http://127.0.0.1:5173'
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? defaultOrigins)
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin !== '')

// Relative paths start from the folder the server is run in.
const databasePath = process.env.DATABASE_PATH ?? 'salad-bowl.db'

export const config = { port, allowedOrigins, databasePath }
