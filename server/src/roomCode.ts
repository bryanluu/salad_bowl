import { randomInt } from "node:crypto"

// A–Z without I and O, which are easy to confuse with 1 and 0.
export const roomCodeLetters = "ABCDEFGHJKLMNPQRSTUVWXYZ"
export const roomCodeLength = 4

export function generateRoomCode(): string {
  let roomCode = ""
  for (let i = 0; i < roomCodeLength; i++) {
    roomCode += roomCodeLetters[randomInt(roomCodeLetters.length)]
  }
  return roomCode
}

// Codes a host types in: 4 to 8 capital letters from A to Z. I and O are
// allowed here, since the host chose them on purpose.
export function isValidRoomCode(code: string): boolean {
  return /^[A-Z]{4,8}$/.test(code)
}
