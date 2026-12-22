// Which id this phone uses in each room it joined, so a reload or a second
// scan of the QR code brings back the same list of prompts. Kept in
// localStorage as a map from room code to id: { "PARTY": "1b9d6bcd-…" }.
//
// Each room gets a new id, so the server can't link one phone across games.
// Storage can fail (private mode, quota, disabled storage): then the phone
// still gets an id, it just isn't remembered after a reload.

const STORAGE_KEY = "salad-bowl:phones"

function readPhoneIds(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {}
    // Keep only well-formed entries; anything else gets a fresh id.
    return Object.fromEntries(
      Object.entries(parsed).filter(([, id]) => typeof id === "string"),
    ) as Record<string, string>
  } catch {
    return {}
  }
}

export function phoneIdFor(roomCode: string): string {
  const phoneIds = readPhoneIds()
  const existing = phoneIds[roomCode]
  if (existing) return existing

  const id = crypto.randomUUID()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...phoneIds, [roomCode]: id }))
  } catch {
    // Best-effort, like saving a game.
  }
  return id
}
