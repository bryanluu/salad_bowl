// Moves the database at DATABASE_PATH to a schema version, up or down:
//
//   npm run migrate -- 1    # roll back to version 1
//   npm run migrate         # bring it up to date, as starting the server does
//
// Stop the server first, so it doesn't use the database while its tables
// change. Going down backs the file up first, because a `down` drops data.
import { config } from "./config.ts"
import { backUp, connect, migrateTo, readVersion, schemaVersion } from "./db.ts"

const argument = process.argv[2]
const target = argument === undefined ? schemaVersion : Number(argument)
if (!Number.isInteger(target) || target < 0 || target > schemaVersion) {
  console.error(`Usage: npm run migrate -- <version>, where version is 0 to ${schemaVersion}`)
  process.exit(1)
}

const db = connect(config.databasePath)
const current = readVersion(db)

if (target < current) {
  console.log(`Backed up to ${backUp(db, config.databasePath)}`)
}

for (const step of migrateTo(db, target)) {
  const from = step.direction === "up" ? step.version - 1 : step.version
  const to = step.direction === "up" ? step.version : step.version - 1
  console.log(`${step.direction} ${from} → ${to}: ${step.name}`)
}

console.log(`${config.databasePath} is at version ${readVersion(db)} (latest is ${schemaVersion})`)
db.close()
