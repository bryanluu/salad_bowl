import { describe, expect, it } from 'vitest'
import { validateRoomCode } from './validateRoomCode'

describe('validateRoomCode', () => {
  it.each(['ABCD', 'PARTYDAY', 'OIOI'])('accepts %s', (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: true })
  })

  it.each(['', 'ABC'])('rejects "%s" as too short', (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: false, reason: 'room-code-too-short' })
  })

  it('rejects more than 8 letters', () => {
    expect(validateRoomCode('ABCDEFGHI')).toEqual({ ok: false, reason: 'room-code-too-long' })
  })

  it.each(['PARTY25', 'party', 'AB-D', 'AB D', 'ÄBCD'])('rejects "%s" for its characters', (code) => {
    expect(validateRoomCode(code)).toEqual({ ok: false, reason: 'room-code-invalid-characters' })
  })
})
