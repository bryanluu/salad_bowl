import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db.ts'
import { closeRoom, createRoom, findRoom } from './rooms.ts'

let db: DatabaseSync

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('createRoom', () => {
  it('stores an open room with its word limit', () => {
    createRoom(db, 20, () => 'ABCD')

    expect(findRoom(db, 'ABCD')).toEqual({ code: 'ABCD', wordLimit: 20, status: 'open' })
  })

  it('tries another code when the first is taken', () => {
    const codes = ['ABCD', 'ABCD', 'WXYZ']
    const nextCode = () => codes.shift()!

    const first = createRoom(db, 20, nextCode)
    const second = createRoom(db, 30, nextCode)

    expect(first.code).toBe('ABCD')
    expect(second.code).toBe('WXYZ')
    expect(findRoom(db, 'ABCD')?.wordLimit).toBe(20)
  })

  it('gives up when every code it tries is taken', () => {
    createRoom(db, 20, () => 'ABCD')

    expect(() => createRoom(db, 20, () => 'ABCD')).toThrow('No free room code')
  })
})

describe('findRoom', () => {
  it('accepts a code in lowercase', () => {
    createRoom(db, 20, () => 'ABCD')

    expect(findRoom(db, 'abcd')?.code).toBe('ABCD')
  })

  it('returns undefined for an unknown code', () => {
    expect(findRoom(db, 'ABCD')).toBeUndefined()
  })
})

describe('closeRoom', () => {
  it('closes only the room with that code', () => {
    const { hostToken } = createRoom(db, 20, () => 'ABCD')
    createRoom(db, 20, () => 'WXYZ')

    expect(closeRoom(db, 'ABCD', hostToken)).toBe('closed')
    expect(findRoom(db, 'ABCD')?.status).toBe('closed')
    expect(findRoom(db, 'WXYZ')?.status).toBe('open')
  })

  it('can be repeated', () => {
    const { hostToken } = createRoom(db, 20, () => 'ABCD')
    closeRoom(db, 'ABCD', hostToken)

    expect(closeRoom(db, 'ABCD', hostToken)).toBe('closed')
  })

  it("rejects another room's token", () => {
    createRoom(db, 20, () => 'ABCD')
    const other = createRoom(db, 20, () => 'WXYZ')

    expect(closeRoom(db, 'ABCD', other.hostToken)).toBe('wrong-token')
    expect(findRoom(db, 'ABCD')?.status).toBe('open')
  })

  it('reports an unknown code', () => {
    expect(closeRoom(db, 'ABCD', 'any-token')).toBe('not-found')
  })
})
