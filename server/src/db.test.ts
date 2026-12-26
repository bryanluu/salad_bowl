import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  backUp,
  connect,
  inTransaction,
  loadMigrations,
  migrateTo,
  openDatabase,
  readVersion,
  schemaVersion,
} from "./db.ts"

// The SQL of every table and index, to compare whole schemas.
function schema(db: DatabaseSync): string[] {
  return db
    .prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name")
    .all()
    .map((row) => String(row.sql))
}

function tables(db: DatabaseSync): string[] {
  return db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => String(row.name))
}

function columns(db: DatabaseSync, table: string): string[] {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((column) => String(column.name))
}

describe("openDatabase", () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "salad-bowl-db-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it("creates every table in a new file", () => {
    const db = openDatabase(":memory:")

    expect(readVersion(db)).toBe(schemaVersion)
    expect(columns(db, "rooms")).toContain("phone_word_limit")
    expect(columns(db, "words")).toEqual(["room_code", "phone_id", "word", "normalized", "created_at"])
  })

  it("brings a file from before migrations up to date, keeping its rooms", () => {
    // A file as SB-44 left it: the rooms table, and user_version still 0.
    const path = join(folder, "old.db")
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

    expect(readVersion(db)).toBe(schemaVersion)
    expect(db.prepare("SELECT code, phone_word_limit FROM rooms").all()).toEqual([
      { code: "PARTY", phone_word_limit: null },
    ])
    expect(columns(db, "words")).toContain("normalized")
  })

  it("runs each migration only once per file", () => {
    const path = join(folder, "twice.db")
    openDatabase(path).close()

    // A second run of "ADD COLUMN" would throw "duplicate column name".
    const db = openDatabase(path)

    expect(readVersion(db)).toBe(schemaVersion)
  })

  it("refuses prompts for a room that does not exist", () => {
    const db = openDatabase(":memory:")

    expect(() =>
      db.prepare("INSERT INTO words VALUES ('NOPE', 'phone', 'Apple', 'apple', 0)").run(),
    ).toThrow(/FOREIGN KEY/)
  })
})

describe("loadMigrations", () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "salad-bowl-migrations-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  function write(...files: string[]) {
    for (const file of files) writeFileSync(join(folder, file), `-- ${file}`)
  }

  it("loads every migration in order, with both halves", () => {
    write("002_words.down.sql", "001_rooms.up.sql", "002_words.up.sql", "001_rooms.down.sql")

    expect(loadMigrations(folder)).toEqual([
      { name: "001_rooms", up: "-- 001_rooms.up.sql", down: "-- 001_rooms.down.sql" },
      { name: "002_words", up: "-- 002_words.up.sql", down: "-- 002_words.down.sql" },
    ])
  })

  it("refuses a file that is named wrongly", () => {
    write("001_rooms.up.sql", "001_rooms.down.sql", "notes.txt")

    expect(() => loadMigrations(folder)).toThrow(/notes\.txt .* isn't named like/)
  })

  it("refuses a gap in the versions", () => {
    write("001_rooms.up.sql", "001_rooms.down.sql", "003_words.up.sql", "003_words.down.sql")

    expect(() => loadMigrations(folder)).toThrow("Migration 002 is missing")
  })

  it("refuses a migration without its down", () => {
    write("001_rooms.up.sql")

    expect(() => loadMigrations(folder)).toThrow("001_rooms needs both")
  })

  it("refuses two migrations with the same version", () => {
    write("001_rooms.up.sql", "001_rooms.down.sql", "001_words.up.sql", "001_words.down.sql")

    expect(() => loadMigrations(folder)).toThrow("Migration 001 has two names")
  })
})

describe("migrateTo", () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "salad-bowl-db-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it("rolls back to version 1, keeping rooms but dropping prompts", () => {
    const db = openDatabase(":memory:")
    db.exec(`
      INSERT INTO rooms (code, word_limit, host_token, created_at, phone_word_limit)
        VALUES ('PARTY', 20, 'token', 0, 5);
      INSERT INTO words VALUES ('PARTY', 'phone', 'Apple', 'apple', 0);
    `)

    const steps = migrateTo(db, 1)

    expect(steps).toEqual([
      { direction: "down", version: 3, name: "003_game_reports" },
      { direction: "down", version: 2, name: "002_prompts_and_phone_limits" },
    ])
    expect(readVersion(db)).toBe(1)
    expect(tables(db)).toEqual(["rooms"])
    expect(columns(db, "rooms")).not.toContain("phone_word_limit")
    expect(db.prepare("SELECT code FROM rooms").all()).toEqual([{ code: "PARTY" }])
  })

  it("rolls back to version 2, dropping playtest reports", () => {
    const db = openDatabase(":memory:")
    db.exec("INSERT INTO game_reports (id, build, report, created_at, updated_at) VALUES ('game-1', 'dev', '{}', 0, 0)")

    const steps = migrateTo(db, 2)

    expect(steps).toEqual([{ direction: "down", version: 3, name: "003_game_reports" }])
    expect(tables(db)).toEqual(["rooms", "words"])
  })

  it("rolls all the way back to an empty file", () => {
    const db = openDatabase(":memory:")

    migrateTo(db, 0)

    expect(readVersion(db)).toBe(0)
    expect(schema(db)).toEqual([])
  })

  it("gives the same schema going down and back up as going up once", () => {
    const db = openDatabase(":memory:")
    const upOnce = schema(db)

    migrateTo(db, 0)
    const steps = migrateTo(db, schemaVersion)

    expect(steps.map((step) => step.version)).toEqual([1, 2, 3])
    expect(schema(db)).toEqual(upOnce)
  })

  it("leaves the file at the last version that worked when a step fails", () => {
    const db = openDatabase(":memory:")
    // Migration 2's `down` starts by dropping this index, so it will fail.
    db.exec("DROP INDEX words_by_phone")

    expect(() => migrateTo(db, 0)).toThrow(/no such index/)

    expect(readVersion(db)).toBe(2)
    expect(tables(db)).toEqual(["rooms", "words"])
  })

  it("refuses a target it has no migration for", () => {
    const db = openDatabase(":memory:")

    expect(() => migrateTo(db, schemaVersion + 1)).toThrow(/must be 0 to/)
    expect(() => migrateTo(db, -1)).toThrow(/must be 0 to/)
  })

  it("refuses a database that newer code has changed", () => {
    const path = join(folder, "newer.db")
    const newer = connect(path)
    newer.exec(`PRAGMA user_version = ${schemaVersion + 1}`)
    newer.close()

    expect(() => openDatabase(path)).toThrow(`The database is at version ${schemaVersion + 1}`)
  })
})

describe("backUp", () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "salad-bowl-db-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it("copies the database to a file named with the time", () => {
    const path = join(folder, "salad-bowl.db")
    const db = openDatabase(path)
    db.exec("INSERT INTO rooms (code, word_limit, host_token, created_at) VALUES ('PARTY', 20, 'token', 0)")

    const backupPath = backUp(db, path, new Date("2026-12-21T12:34:56.789Z"))

    expect(backupPath).toBe(`${path}.backup-2026-12-21T12-34-56.789Z`)
    expect(existsSync(backupPath)).toBe(true)
    const copy = connect(backupPath)
    expect(readVersion(copy)).toBe(schemaVersion)
    expect(copy.prepare("SELECT code FROM rooms").all()).toEqual([{ code: "PARTY" }])
  })
})

describe("inTransaction", () => {
  let db: DatabaseSync

  beforeEach(() => {
    db = new DatabaseSync(":memory:")
    db.exec("CREATE TABLE fruit (name TEXT NOT NULL) STRICT")
  })

  function fruit(): string[] {
    return db.prepare("SELECT name FROM fruit").all().map((row) => String(row.name))
  }

  it("keeps the work's changes and returns its result", () => {
    const result = inTransaction(db, () => {
      db.prepare("INSERT INTO fruit VALUES ('apple')").run()
      return "done"
    })

    expect(result).toBe("done")
    expect(fruit()).toEqual(["apple"])
  })

  it("undoes every change when the work throws", () => {
    expect(() =>
      inTransaction(db, () => {
        db.prepare("INSERT INTO fruit VALUES ('apple')").run()
        throw new Error("halfway")
      }),
    ).toThrow("halfway")

    expect(fruit()).toEqual([])
  })
})
