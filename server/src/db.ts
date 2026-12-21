import { DatabaseSync } from 'node:sqlite'

// Each migration changes the schema once. They run in order, and the database
// file remembers how many it has had in `PRAGMA user_version` (0 for a new
// file), so each runs exactly once per file. Never edit one that has shipped:
// add a new one to the end instead.
// https://www.sqlite.org/pragma.html#pragma_user_version
const migrations: string[] = [
  // 1. Rooms (SB-44). `IF NOT EXISTS` because files made before migrations
  // existed already have this table, while their user_version is still 0.
  `
    CREATE TABLE IF NOT EXISTS rooms (
      code       TEXT PRIMARY KEY,
      word_limit INTEGER NOT NULL,
      status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
      host_token TEXT NOT NULL,
      created_at INTEGER NOT NULL
    ) STRICT
  `,
  // 2. Prompts sent from phones (SB-46). phone_word_limit is NULL when a
  // phone may send any number of prompts, up to the room's word_limit.
  // `normalized` is the prompt ignoring case and spacing, so the UNIQUE rule
  // refuses "Ice cream" when the room already has "ice-cream".
  `
    ALTER TABLE rooms ADD COLUMN phone_word_limit INTEGER;

    CREATE TABLE words (
      room_code  TEXT NOT NULL REFERENCES rooms (code),
      player_id  TEXT NOT NULL,
      word       TEXT NOT NULL,
      normalized TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE (room_code, normalized)
    ) STRICT;

    CREATE INDEX words_by_player ON words (room_code, player_id);
  `,
]

export const schemaVersion = migrations.length

// Runs `work` as one transaction: if it throws, every change it made is
// undone and the error is thrown again; otherwise all of its changes are
// kept. Returns what `work` returns.
// https://www.sqlite.org/lang_transaction.html
//
// `work` must be synchronous. node:sqlite is synchronous, so while `work`
// runs, no other request can run. An `await` inside it would let other
// requests run in the middle of the transaction.
//
// Don't nest calls: SQLite refuses a BEGIN inside a transaction.
export function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  // IMMEDIATE takes the write lock now, rather than at the first write, so
  // reads at the start of `work` (like counting a room's prompts) can't go
  // stale before its writes.
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    // isTransaction is false when SQLite has already rolled back on its own,
    // which some errors cause. A second ROLLBACK would throw and hide the
    // real error.
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

function migrate(db: DatabaseSync) {
  const row = db.prepare('PRAGMA user_version').get()
  const applied = Number(row?.user_version ?? 0)

  for (let index = applied; index < migrations.length; index++) {
    // The migration and its new version number are saved together, so a
    // failed migration leaves the file as it was, and it's tried again on
    // the next start.
    inTransaction(db, () => {
      db.exec(migrations[index])
      // PRAGMA can't take a ? placeholder. The number comes from this file,
      // never from a request.
      db.exec(`PRAGMA user_version = ${index + 1}`)
    })
  }
}

// Opens the database file, creating it if needed, and brings its schema up
// to date. Pass ':memory:' for a temporary database, as the tests do.
export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  // SQLite only checks REFERENCES when this is on, and it's off by default
  // for every new connection.
  db.exec('PRAGMA foreign_keys = ON')
  migrate(db)
  return db
}
