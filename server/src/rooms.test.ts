import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db.ts'
import { closeRoom, createRoom, findRoom, roomLifetimeMs } from './rooms.ts'

let db: DatabaseSync

beforeEach(() => {
  db = openDatabase(':memory:')
})

// Creates a room with a known code, and returns its host token.
function addRoom(code: string, wordLimit = 20, now = Date.now()): string {
  const result = createRoom(db, { wordLimit, code, now })
  if (!result.ok) throw new Error(`Test setup: ${code} is in use`)
  return result.hostToken
}

describe('createRoom', () => {
  it('stores an open room with its word limit', () => {
    createRoom(db, { wordLimit: 20, generateCode: () => 'ABCD' })

    expect(findRoom(db, 'ABCD')).toEqual({
      code: 'ABCD',
      wordLimit: 20,
      phoneWordLimit: null,
      status: 'open',
      wordCount: 0,
    })
  })

  it('tries another random code when the first is taken', () => {
    const codes = ['ABCD', 'ABCD', 'WXYZ']
    const generateCode = () => codes.shift()!

    const first = createRoom(db, { wordLimit: 20, generateCode })
    const second = createRoom(db, { wordLimit: 30, generateCode })

    expect(first).toMatchObject({ ok: true, code: 'ABCD' })
    expect(second).toMatchObject({ ok: true, code: 'WXYZ' })
    expect(findRoom(db, 'ABCD')?.wordLimit).toBe(20)
  })

  it('gives up when every random code it tries is taken', () => {
    addRoom('ABCD')

    expect(() => createRoom(db, { wordLimit: 20, generateCode: () => 'ABCD' })).toThrow(
      'No free room code',
    )
  })

  it('uses a chosen code, in capitals', () => {
    expect(createRoom(db, { wordLimit: 20, code: 'party' })).toMatchObject({ ok: true, code: 'PARTY' })
    expect(findRoom(db, 'PARTY')?.status).toBe('open')
  })

  it("refuses a chosen code while that code's room is open", () => {
    addRoom('PARTY', 20)

    expect(createRoom(db, { wordLimit: 30, code: 'PARTY' })).toEqual({ ok: false, reason: 'code-in-use' })
    expect(findRoom(db, 'PARTY')?.wordLimit).toBe(20)
  })

  it('reuses the code of a closed room', () => {
    const oldToken = addRoom('PARTY', 20)
    closeRoom(db, 'PARTY', oldToken)

    const result = createRoom(db, { wordLimit: 30, code: 'PARTY' })

    expect(result).toMatchObject({ ok: true, code: 'PARTY' })
    expect(findRoom(db, 'PARTY')).toMatchObject({ code: 'PARTY', wordLimit: 30, status: 'open' })
    expect(closeRoom(db, 'PARTY', oldToken)).toBe('wrong-token')
  })

  it('reuses the code of an expired room', () => {
    const now = Date.now()
    addRoom('PARTY', 20, now - roomLifetimeMs - 1)

    expect(createRoom(db, { wordLimit: 30, code: 'PARTY', now })).toMatchObject({ ok: true })
  })

  it('does not reuse the code of a room just under a day old', () => {
    const now = Date.now()
    addRoom('PARTY', 20, now - roomLifetimeMs + 1000)

    expect(createRoom(db, { wordLimit: 30, code: 'PARTY', now })).toMatchObject({ ok: false })
  })
})

describe('findRoom', () => {
  it('accepts a code in lowercase', () => {
    addRoom('ABCD')

    expect(findRoom(db, 'abcd')?.code).toBe('ABCD')
  })

  it('returns undefined for an unknown code', () => {
    expect(findRoom(db, 'ABCD')).toBeUndefined()
  })

  it('reports an expired room as closed', () => {
    const now = Date.now()
    addRoom('ABCD', 20, now - roomLifetimeMs - 1)

    expect(findRoom(db, 'ABCD', now)?.status).toBe('closed')
  })
})

describe('closeRoom', () => {
  it('closes only the room with that code', () => {
    const hostToken = addRoom('ABCD')
    addRoom('WXYZ')

    expect(closeRoom(db, 'ABCD', hostToken)).toBe('closed')
    expect(findRoom(db, 'ABCD')?.status).toBe('closed')
    expect(findRoom(db, 'WXYZ')?.status).toBe('open')
  })

  it('can be repeated', () => {
    const hostToken = addRoom('ABCD')
    closeRoom(db, 'ABCD', hostToken)

    expect(closeRoom(db, 'ABCD', hostToken)).toBe('closed')
  })

  it("rejects another room's token", () => {
    addRoom('ABCD')
    const otherToken = addRoom('WXYZ')

    expect(closeRoom(db, 'ABCD', otherToken)).toBe('wrong-token')
    expect(findRoom(db, 'ABCD')?.status).toBe('open')
  })

  it('reports an unknown code', () => {
    expect(closeRoom(db, 'ABCD', 'any-token')).toBe('not-found')
  })
})
