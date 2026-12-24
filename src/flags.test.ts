import { describe, expect, it } from "vitest"
import { isFlagsPage, readFlags, readOverrides, saveOverride, type Flags } from "./flags.ts"
import { memoryStorage } from "./test/memoryStorage.ts"

const off: Flags = { phones: false, swipeCard: false, flagsShortcut: false }
// Only phones: the tests below override that one flag.
const on: Flags = { phones: true, swipeCard: false, flagsShortcut: false }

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

describe("saveOverride", () => {
  it("saves an override, and clears it back to the default", () => {
    const storage = memoryStorage()
    expect(saveOverride("phones", true, storage)).toBe(true)
    expect(readOverrides(storage)).toEqual({ phones: true })
    expect(readFlags("", storage, off)).toEqual(on)

    saveOverride("phones", null, storage)
    expect(readOverrides(storage)).toEqual({})
    expect(readFlags("", storage, off)).toEqual(off)
  })

  it("reports storage it can't write", () => {
    const broken = memoryStorage()
    broken.setItem = () => { throw new Error("denied") }
    expect(saveOverride("phones", true, broken)).toBe(false)
  })
})

describe("isFlagsPage", () => {
  it("is the app opened with ?flags and no value", () => {
    expect(isFlagsPage("?flags")).toBe(true)
    expect(isFlagsPage("?flags=")).toBe(true)
    expect(isFlagsPage("?flags=phones")).toBe(false)
    expect(isFlagsPage("")).toBe(false)
  })
})
