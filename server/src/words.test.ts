import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db.ts'
import { closeRoom, createRoom, findRoom, roomLifetimeMs } from './rooms.ts'
import { listPlayerWords, listRoomWords, normalizeWord, replacePlayerWords } from './words.ts'

let db: DatabaseSync

beforeEach(() => {
  db = openDatabase(':memory:')
})

const alice = 'phone-alice'
const bob = 'phone-bob'

// Creates a room with a known code, and returns its host token.
function addRoom(options: { wordLimit?: number; phoneWordLimit?: number; now?: number } = {}): string {
  const result = createRoom(db, { wordLimit: 20, code: 'PARTY', ...options })
  if (!result.ok) throw new Error('Test setup: PARTY is in use')
  return result.hostToken
}

describe('normalizeWord', () => {
  it('ignores case, spacing, dashes and underscores', () => {
    expect(normalizeWord('  Ice_Cream ')).toBe('ice cream')
    expect(normalizeWord('ice – cream')).toBe('ice cream')
  })
})

describe('replacePlayerWords', () => {
  it("saves a phone's prompts, trimmed", () => {
    addRoom()

    expect(replacePlayerWords(db, 'PARTY', alice, [' Apple ', 'Banana'])).toEqual({
      ok: true,
      words: ['Apple', 'Banana'],
    })
    expect(listPlayerWords(db, 'PARTY', alice)).toEqual(['Apple', 'Banana'])
  })

  it("replaces the phone's earlier prompts, and leaves other phones' alone", () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Banana'])
    replacePlayerWords(db, 'PARTY', bob, ['Cherry'])

    replacePlayerWords(db, 'PARTY', alice, ['Grape'])

    expect(listPlayerWords(db, 'PARTY', alice)).toEqual(['Grape'])
    expect(listRoomWords(db, 'PARTY')).toEqual(['Cherry', 'Grape'])
  })

  it('accepts a lowercase room code', () => {
    addRoom()

    expect(replacePlayerWords(db, 'party', alice, ['Apple'])).toMatchObject({ ok: true })
    expect(listPlayerWords(db, 'party', alice)).toEqual(['Apple'])
  })

  it('lets a phone resend the prompts it already sent', () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])

    expect(replacePlayerWords(db, 'PARTY', alice, ['apple', 'Banana'])).toMatchObject({ ok: true })
  })

  it("removes a phone's prompts when it sends an empty list", () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])

    expect(replacePlayerWords(db, 'PARTY', alice, [])).toEqual({ ok: true, words: [] })
    expect(listRoomWords(db, 'PARTY')).toEqual([])
  })

  it('rejects an unknown room', () => {
    expect(replacePlayerWords(db, 'NOPE', alice, ['Apple'])).toEqual({
      ok: false,
      reason: 'room-not-found',
    })
  })

  it('rejects a closed room, and keeps its prompts', () => {
    const hostToken = addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])
    closeRoom(db, 'PARTY', hostToken)

    expect(replacePlayerWords(db, 'PARTY', alice, ['Grape'])).toEqual({ ok: false, reason: 'room-closed' })
    expect(listRoomWords(db, 'PARTY')).toEqual(['Apple'])
  })

  it('rejects an expired room', () => {
    const now = Date.now()
    addRoom({ now: now - roomLifetimeMs - 1 })

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple'], now)).toMatchObject({ reason: 'room-closed' })
  })

  it('rejects prompts that are too short or too long once normalized', () => {
    addRoom()
    const long = 'x'.repeat(51)

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple', ' ', 'ab', long])).toEqual({
      ok: false,
      reason: 'invalid-words',
      words: ['', 'ab', long],
    })
  })

  it('rejects more prompts than the per-phone limit', () => {
    addRoom({ phoneWordLimit: 2 })

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Banana', 'Cherry'])).toEqual({
      ok: false,
      reason: 'too-many-words',
      phoneWordLimit: 2,
    })
  })

  it('lets a shared phone send any number up to the room total without a per-phone limit', () => {
    addRoom({ wordLimit: 3 })

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Banana', 'Cherry'])).toMatchObject({ ok: true })
  })

  it("rejects prompts that would go over the room's total", () => {
    addRoom({ wordLimit: 3 })
    replacePlayerWords(db, 'PARTY', bob, ['Apple', 'Banana'])

    expect(replacePlayerWords(db, 'PARTY', alice, ['Cherry', 'Grape'])).toEqual({
      ok: false,
      reason: 'room-full',
      spaceLeft: 1,
    })
  })

  it("counts the phone's own earlier prompts as replaced, not added, for the total", () => {
    addRoom({ wordLimit: 2 })
    replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Banana'])

    expect(replacePlayerWords(db, 'PARTY', alice, ['Cherry', 'Grape'])).toMatchObject({ ok: true })
  })

  it('rejects a prompt another phone already sent, ignoring case and spacing', () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', bob, ['ice-cream'])

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Ice Cream'])).toEqual({
      ok: false,
      reason: 'duplicate-words',
      words: ['Ice Cream'],
    })
    expect(listPlayerWords(db, 'PARTY', alice)).toEqual([])
  })

  it('rejects a prompt repeated within the same list', () => {
    addRoom()

    expect(replacePlayerWords(db, 'PARTY', alice, ['Apple', 'APPLE'])).toEqual({
      ok: false,
      reason: 'duplicate-words',
      words: ['APPLE'],
    })
  })

  it('keeps the earlier prompts when a new list is rejected', () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])
    replacePlayerWords(db, 'PARTY', bob, ['Banana'])

    replacePlayerWords(db, 'PARTY', alice, ['Grape', 'Banana'])

    expect(listPlayerWords(db, 'PARTY', alice)).toEqual(['Apple'])
  })
})

describe('reusing a room code', () => {
  it("starts the new room without the old room's prompts", () => {
    const hostToken = addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])
    closeRoom(db, 'PARTY', hostToken)

    addRoom()

    expect(listRoomWords(db, 'PARTY')).toEqual([])
    expect(replacePlayerWords(db, 'PARTY', bob, ['Apple'])).toMatchObject({ ok: true })
  })

  it("keeps an open room's prompts when its code is refused", () => {
    addRoom()
    replacePlayerWords(db, 'PARTY', alice, ['Apple'])

    expect(createRoom(db, { wordLimit: 20, code: 'PARTY' })).toMatchObject({ ok: false })
    expect(listRoomWords(db, 'PARTY')).toEqual(['Apple'])
  })
})

describe('findRoom', () => {
  it("reports the room's per-phone limit and how many prompts it has", () => {
    addRoom({ phoneWordLimit: 5 })
    replacePlayerWords(db, 'PARTY', alice, ['Apple', 'Banana'])
    replacePlayerWords(db, 'PARTY', bob, ['Cherry'])

    expect(findRoom(db, 'PARTY')).toMatchObject({ phoneWordLimit: 5, wordCount: 3 })
  })
})
