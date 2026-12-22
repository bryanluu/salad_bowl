import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"

// Each migration changes the schema once, and can be undone. Each is a pair of
// files in server/migrations: NNN_name.up.sql makes the change, and
// NNN_name.down.sql reverses it, in the opposite order. NNN is its version,
// counting up from 001 with no gaps.
//
// The database file remembers how many migrations it has had in
// `PRAGMA user_version` (0 for a new file), so each `up` runs exactly once per
// file. https://www.sqlite.org/pragma.html#pragma_user_version
//
// Never edit a migration that has shipped: add a new one instead. A `down`
// only undoes the schema. Data it drops is gone, so `npm run migrate` backs
// the file up before going down.
type Migration = { name: string; up: string; down: string }

const migrationFile = /^(\d{3})_([a-z0-9_]+)\.(up|down)\.sql$/

// Reads every migration in `folder`, in order. Throws if a file is misnamed,
// a version is missing or repeated, or a migration lacks a half, so a typo
// can't silently skip a migration.
export function loadMigrations(folder: string): Migration[] {
  const byVersion = new Map<number, { name: string; up?: string; down?: string }>()

  for (const file of readdirSync(folder)) {
    const match = migrationFile.exec(file)
    if (!match) {
      throw new Error(`${file} in ${folder} isn't named like 001_name.up.sql or 001_name.down.sql`)
    }
    const [, number, name, half] = match
    const version = Number(number)
    const migration = byVersion.get(version) ?? { name: `${number}_${name}` }
    if (migration.name !== `${number}_${name}`) {
      throw new Error(`Migration ${number} has two names: ${migration.name} and ${number}_${name}`)
    }
    migration[half as "up" | "down"] = readFileSync(join(folder, file), "utf8")
    byVersion.set(version, migration)
  }

  const migrations: Migration[] = []
  for (let version = 1; version <= byVersion.size; version++) {
    const migration = byVersion.get(version)
    if (!migration) {
      throw new Error(`Migration ${String(version).padStart(3, "0")} is missing from ${folder}`)
    }
    if (migration.up === undefined || migration.down === undefined) {
      throw new Error(`${migration.name} needs both an .up.sql and a .down.sql file`)
    }
    migrations.push({ name: migration.name, up: migration.up, down: migration.down })
  }
  return migrations
}

// server/migrations, found from this file's location so it doesn't depend on
// the folder the server is started from.
const migrationsFolder = join(import.meta.dirname, "..", "migrations")
const migrations = loadMigrations(migrationsFolder)

// The version a database is at once every migration has run.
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
  db.exec("BEGIN IMMEDIATE")
  try {
    const result = work()
    db.exec("COMMIT")
    return result
  } catch (error) {
    // isTransaction is false when SQLite has already rolled back on its own,
    // which some errors cause. A second ROLLBACK would throw and hide the
    // real error.
    if (db.isTransaction) db.exec("ROLLBACK")
    throw error
  }
}

export function readVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get()
  return Number(row?.user_version ?? 0)
}

export type MigrationStep = { direction: "up" | "down"; version: number; name: string }

// Runs `up`s or `down`s, one migration at a time, until the database is at
// `target`. Returns the steps it ran, in order.
//
// Each step and its new version number are saved together in one
// transaction, so a failed step leaves the file at the last version that
// worked, and nothing half-done.
export function migrateTo(db: DatabaseSync, target: number): MigrationStep[] {
  if (!Number.isInteger(target) || target < 0 || target > schemaVersion) {
    throw new Error(`The target version must be 0 to ${schemaVersion}, got ${target}`)
  }

  const current = readVersion(db)
  // A version this code has no migration for means newer code changed the
  // schema. Carrying on would run queries against tables this code doesn't
  // know, and only the newer code has the `down` to undo it.
  if (current > schemaVersion) {
    throw new Error(
      `The database is at version ${current}, but this code only knows versions up to ` +
        `${schemaVersion}. Newer code changed it: roll it back from that branch with ` +
        `"npm run migrate -- ${schemaVersion}", or point DATABASE_PATH at another file.`,
    )
  }

  const steps: MigrationStep[] = []

  // Going up, migration N takes the file from version N - 1 to N.
  for (let version = current + 1; version <= target; version++) {
    const migration = migrations[version - 1]
    inTransaction(db, () => {
      db.exec(migration.up)
      // PRAGMA can't take a ? placeholder. The number comes from this file,
      // never from a request.
      db.exec(`PRAGMA user_version = ${version}`)
    })
    steps.push({ direction: "up", version, name: migration.name })
  }

  // Going down, migration N's `down` takes the file from N back to N - 1.
  for (let version = current; version > target; version--) {
    const migration = migrations[version - 1]
    inTransaction(db, () => {
      db.exec(migration.down)
      db.exec(`PRAGMA user_version = ${version - 1}`)
    })
    steps.push({ direction: "down", version, name: migration.name })
  }

  return steps
}

// Copies the whole database to a new file next to it, named with the current
// time, and returns that file's path. VACUUM INTO writes a clean, complete
// copy even while the file is open, and refuses to overwrite a file.
// https://www.sqlite.org/lang_vacuum.html#vacuum_with_an_into_clause
export function backUp(db: DatabaseSync, path: string, now = new Date()): string {
  // Colons aren't allowed in Windows file names.
  const stamp = now.toISOString().replaceAll(":", "-")
  const backupPath = `${path}.backup-${stamp}`
  db.prepare("VACUUM INTO ?").run(backupPath)
  return backupPath
}

// Opens the database file, creating it if needed, without changing its
// schema. `npm run migrate` uses this; the server uses openDatabase.
export function connect(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  // SQLite only checks REFERENCES when this is on, and it's off by default
  // for every new connection.
  db.exec("PRAGMA foreign_keys = ON")
  return db
}

// Opens the database file, creating it if needed, and brings its schema up
// to date. Pass ':memory:' for a temporary database, as the tests do.
export function openDatabase(path: string): DatabaseSync {
  const db = connect(path)
  migrateTo(db, schemaVersion)
  return db
}
