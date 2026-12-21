// Format check for a room code the host types in: 4 to 8 capital letters.
// The setup screen capitalizes what's typed, so lowercase never reaches here.
// It only helps the host: the server checks the same rules again, since
// anyone can call it.
export const minRoomCodeLength = 4
export const maxRoomCodeLength = 8

export type Confirmation = { ok: true }

export type Rejection =
  | { ok: false; reason: 'room-code-invalid-characters' }
  | { ok: false; reason: 'room-code-too-short' }
  | { ok: false; reason: 'room-code-too-long' }

export type ValidationResult = Confirmation | Rejection

export function validateRoomCode(code: string): ValidationResult {
  if (!/^[A-Z]*$/.test(code)) {
    return { ok: false, reason: 'room-code-invalid-characters' }
  }
  if (code.length < minRoomCodeLength) {
    return { ok: false, reason: 'room-code-too-short' }
  }
  if (code.length > maxRoomCodeLength) {
    return { ok: false, reason: 'room-code-too-long' }
  }
  return { ok: true }
}
