import { DatabaseSync } from 'node:sqlite'

// Opens the database file, creating it and its tables if they don't exist.
// Pass ':memory:' for a temporary database, as the tests do.
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      code       TEXT PRIMARY KEY,
      word_limit INTEGER NOT NULL,
      status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      host_token TEXT NOT NULL,
      created_at INTEGER NOT NULL
    ) STRICT
  `)
  return db
}
