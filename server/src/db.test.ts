import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { inTransaction, openDatabase, schemaVersion } from './db.ts'

function userVersion(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)
}

function columns(db: DatabaseSync, table: string): string[] {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((column) => String(column.name))
}

describe('openDatabase', () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'salad-bowl-db-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('creates every table in a new file', () => {
    const db = openDatabase(':memory:')

    expect(userVersion(db)).toBe(schemaVersion)
    expect(columns(db, 'rooms')).toContain('phone_word_limit')
    expect(columns(db, 'words')).toEqual(['room_code', 'player_id', 'word', 'normalized', 'created_at'])
  })

  it('brings a file from before migrations up to date, keeping its rooms', () => {
    // A file as SB-44 left it: the rooms table, and user_version still 0.
    const path = join(folder, 'old.db')
    const old = new DatabaseSync(path)
    old.exec(`
      CREATE TABLE rooms (
        code       TEXT PRIMARY KEY,
        word_limit INTEGER NOT NULL,
        status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
        host_token TEXT NOT NULL,
        created_at INTEGER NOT NULL
      ) STRICT;
      INSERT INTO rooms VALUES ('PARTY', 20, 'open', 'token', 0);
    `)
    old.close()

    const db = openDatabase(path)

    expect(userVersion(db)).toBe(schemaVersion)
    expect(db.prepare('SELECT code, phone_word_limit FROM rooms').all()).toEqual([
      { code: 'PARTY', phone_word_limit: null },
    ])
    expect(columns(db, 'words')).toContain('normalized')
  })

  it('runs each migration only once per file', () => {
    const path = join(folder, 'twice.db')
    openDatabase(path).close()

    // A second run of "ADD COLUMN" would throw "duplicate column name".
    const db = openDatabase(path)

    expect(userVersion(db)).toBe(schemaVersion)
  })

  it('refuses prompts for a room that does not exist', () => {
    const db = openDatabase(':memory:')

    expect(() =>
      db.prepare("INSERT INTO words VALUES ('NOPE', 'player', 'Apple', 'apple', 0)").run(),
    ).toThrow(/FOREIGN KEY/)
  })
})

describe('inTransaction', () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE fruit (name TEXT NOT NULL) STRICT')
  })

  function fruit(): string[] {
    return db.prepare('SELECT name FROM fruit').all().map((row) => String(row.name))
  }

  it("keeps the work's changes and returns its result", () => {
    const result = inTransaction(db, () => {
      db.prepare("INSERT INTO fruit VALUES ('apple')").run()
      return 'done'
    })

    expect(result).toBe('done')
    expect(fruit()).toEqual(['apple'])
  })

  it('undoes every change when the work throws', () => {
    expect(() =>
      inTransaction(db, () => {
        db.prepare("INSERT INTO fruit VALUES ('apple')").run()
        throw new Error('halfway')
      }),
    ).toThrow('halfway')

    expect(fruit()).toEqual([])
  })
})
