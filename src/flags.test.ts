import { describe, expect, it } from "vitest"
import { readFlags, type Flags } from "./flags.ts"

const off: Flags = { phones: false }
const on: Flags = { phones: true }

// A Storage stand-in, so each test starts empty.
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial))
  return {
    get length() { return items.size },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => { items.delete(key) },
    setItem: (key, value) => { items.set(key, value) },
  }
}

describe("readFlags", () => {
  it("uses the build's defaults", () => {
    expect(readFlags("", memoryStorage(), off)).toEqual(off)
    expect(readFlags("", memoryStorage(), on)).toEqual(on)
  })

  it("turns a flag on or off from the link, and remembers it", () => {
    const storage = memoryStorage()
    expect(readFlags("?flags=phones", storage, off)).toEqual(on)
    // Later visits, without the link parameter, keep the override.
    expect(readFlags("", storage, off)).toEqual(on)

    expect(readFlags("?flags=-phones", storage, off)).toEqual(off)
    expect(readFlags("", storage, on)).toEqual(off)
  })

  it("keeps working with a join link's other parameters", () => {
    expect(readFlags("?room=ABCD&flags=phones", memoryStorage(), off)).toEqual(on)
  })

  it("ignores unknown flags and bad saved data", () => {
    expect(readFlags("?flags=nope,,-", memoryStorage(), off)).toEqual(off)
    expect(readFlags("", memoryStorage({ "salad-bowl:flags": "not json" }), off)).toEqual(off)
    expect(readFlags("", memoryStorage({ "salad-bowl:flags": '{"phones":"yes","nope":true}' }), off)).toEqual(off)
  })

  it("still reads the link when storage fails", () => {
    const broken = memoryStorage()
    broken.getItem = () => { throw new Error("denied") }
    broken.setItem = () => { throw new Error("denied") }
    expect(readFlags("?flags=phones", broken, off)).toEqual(on)
  })
})
