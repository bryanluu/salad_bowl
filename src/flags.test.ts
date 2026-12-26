import { describe, expect, it } from "vitest"
import { flagNames, isFlagsPage, parkedFeatures, unpublishedFeatures, readDraft, readFlags, readOverrides, saveDraft, saveOverrides, type Flags } from "./flags.ts"
import { memoryStorage } from "./test/memoryStorage.ts"

// Built from the real flags, so a flag added later is covered too.
function everyFlag(on: boolean): Flags {
  return Object.fromEntries(flagNames.map((name) => [name, on])) as Flags
}
const off: Flags = everyFlag(false)
// Only phones: the tests below override that one flag.
const on: Flags = { ...off, phones: true }
// What `all` turns on: every flag but the parked ones.
const all: Flags = { ...everyFlag(true), ...Object.fromEntries(parkedFeatures.map((name) => [name, false])) }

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

  it("turns every flag but the parked ones on with all, and remembers each", () => {
    const storage = memoryStorage()
    expect(readFlags("?flags=all", storage, off)).toEqual(all)
    expect(readFlags("", storage, off)).toEqual(all)
  })

  it("keeps all as it is, so a flag added after the link was opened is on too", () => {
    const storage = memoryStorage()
    readFlags("?flags=all", storage, off)

    expect(JSON.parse(storage.getItem("salad-bowl:flags") ?? "")).toEqual({ all: true })
    // A saved all, read back with today's flags, turns every one on.
    expect(readFlags("", memoryStorage({ "salad-bowl:flags": '{"all":true}' }), off)).toEqual(all)
  })

  it("starts afresh with all, and keeps it through a later link", () => {
    const storage = memoryStorage({ "salad-bowl:flags": '{"debug":false}' })
    expect(readFlags("?flags=all", storage, off)).toEqual(all)
    expect(readFlags("?flags=-debug", storage, off)).toEqual({ ...all, debug: false })
    expect(readFlags("", storage, off)).toEqual({ ...all, debug: false })
  })

  it("applies what follows all, so a flag can be left out", () => {
    expect(readFlags("?flags=all,-debug", memoryStorage(), off)).toEqual({ ...all, debug: false })
  })

  it("keeps working with a join link's other parameters", () => {
    expect(readFlags("?room=ABCD&flags=phones", memoryStorage(), off)).toEqual(on)
  })

  it("ignores unknown flags and bad saved data", () => {
    expect(readFlags("?flags=nope,,-", memoryStorage(), off)).toEqual(off)
    expect(readFlags("", memoryStorage({ "salad-bowl:flags": "not json" }), off)).toEqual(off)
    expect(readFlags("", memoryStorage({ "salad-bowl:flags": '{"phones":"yes","nope":true}' }), off)).toEqual(off)
  })

  describe("a parked feature (SB-114)", () => {
    const parked = parkedFeatures[0]

    it("ignores a saved override, so testers who saved one stop seeing it", () => {
      const storage = memoryStorage({ "salad-bowl:flags": JSON.stringify({ [parked]: true, phones: true }) })
      expect(readFlags("", storage, off)).toEqual(on)
    })

    it("is on for a visit whose link names it, but not the next", () => {
      const storage = memoryStorage()
      expect(readFlags(`?flags=${parked}`, storage, off)[parked]).toBe(true)
      expect(readFlags("", storage, off)[parked]).toBe(false)
    })

    it("is on when the build turns it on", () => {
      expect(readFlags("", memoryStorage(), { ...off, [parked]: true })[parked]).toBe(true)
    })

    it("isn't one of the features being tested", () => {
      expect(unpublishedFeatures()).not.toContain(parked)
    })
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
