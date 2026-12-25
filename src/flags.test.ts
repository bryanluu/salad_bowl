import { describe, expect, it } from "vitest"
import { flagNames, isFlagsPage, readDraft, readFlags, readOverrides, saveDraft, saveOverrides, type Flags } from "./flags.ts"
import { memoryStorage } from "./test/memoryStorage.ts"

// Built from the real flags, so a flag added later is covered too.
function everyFlag(on: boolean): Flags {
  return Object.fromEntries(flagNames.map((name) => [name, on])) as Flags
}
const off: Flags = everyFlag(false)
// Only phones: the tests below override that one flag.
const on: Flags = { ...off, phones: true }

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

  it("turns every flag on with all, and remembers each", () => {
    const every = everyFlag(true)
    const storage = memoryStorage()
    expect(readFlags("?flags=all", storage, off)).toEqual(every)
    expect(readFlags("", storage, off)).toEqual(every)
  })

  it("applies what follows all, so a flag can be left out", () => {
    expect(readFlags("?flags=all,-debug", memoryStorage(), off)).toEqual({ ...everyFlag(true), debug: false })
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

describe("saveOverrides", () => {
  it("replaces every override, so a flag left out goes back to its default", () => {
    const storage = memoryStorage({ "salad-bowl:flags": '{"phones":true,"swipeCard":true}' })
    expect(saveOverrides({ swipeCard: false }, storage)).toBe(true)
    expect(readOverrides(storage)).toEqual({ swipeCard: false })
  })

  it("reports storage it can't write", () => {
    const broken = memoryStorage()
    broken.setItem = () => { throw new Error("denied") }
    expect(saveOverrides({ phones: true }, broken)).toBe(false)
  })
})

describe("the flags page's draft", () => {
  it("is kept, read back, and cleared", () => {
    const storage = memoryStorage()
    expect(readDraft(storage)).toBeNull()
    saveDraft({ phones: false }, storage)
    expect(readDraft(storage)).toEqual({ phones: false })
    saveDraft(null, storage)
    expect(readDraft(storage)).toBeNull()
  })

  it("ignores bad data", () => {
    expect(readDraft(memoryStorage({ "salad-bowl:flags-draft": "not json" }))).toBeNull()
    expect(readDraft(memoryStorage({ "salad-bowl:flags-draft": '{"nope":true,"phones":"yes"}' }))).toEqual({})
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
