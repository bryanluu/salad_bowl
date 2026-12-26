import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import FlagsScreen from "./FlagsScreen.tsx"
import { copy } from "../copy/en.ts"
import { readDraft, readOverrides } from "../flags.ts"
import { memoryStorage } from "../test/memoryStorage.ts"

const phonesSwitch = () => screen.getByLabelText(copy.flags.labels.phones)
const swipeSwitch = () => screen.getByLabelText(copy.flags.labels.swipeCard)
const saveButton = () => screen.getByRole("button", { name: copy.flags.saveButton })
const resetAllButton = () => screen.getByRole("button", { name: copy.flags.resetAllButton })

function renderFlags(saved: Record<string, string> = {}, draft: Record<string, string> = {}) {
  const storage = memoryStorage(saved)
  const draftStorage = memoryStorage(draft)
  const onSave = vi.fn()
  const view = render(<FlagsScreen storage={storage} draftStorage={draftStorage} onSave={onSave} />)
  return { storage, draftStorage, onSave, ...view }
}

// Tests run with every flag on in the build (src/test/setup.ts).
describe("FlagsScreen", () => {
  it("shows each flag with where its value comes from, with nothing to save", () => {
    renderFlags()

    expect(phonesSwitch()).toBeChecked()
    expect(phonesSwitch()).toHaveAccessibleDescription(`${copy.flags.descriptions.phones} ${copy.flags.source.build(true)}`)
    expect(saveButton()).toBeDisabled()
    expect(resetAllButton()).toBeDisabled()
  })

  it("has no switch for a parked feature (SB-114)", () => {
    renderFlags()

    expect(screen.queryByLabelText(copy.flags.labels.sharedPhones)).toBeNull()
  })

  it("saves several changes together, then reloads", () => {
    const { storage, onSave } = renderFlags()

    fireEvent.click(phonesSwitch())
    fireEvent.click(swipeSwitch())
    // Nothing saved until Save.
    expect(readOverrides(storage)).toEqual({})
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole("status")).toHaveTextContent(copy.flags.unsaved)
    expect(phonesSwitch()).toHaveAccessibleDescription(`${copy.flags.descriptions.phones} ${copy.flags.source.override(false, true)}`)

    fireEvent.click(saveButton())

    expect(readOverrides(storage)).toEqual({ phones: false, swipeCard: false })
    expect(onSave).toHaveBeenCalledOnce()
    // Locked while the page reloads, so a slow reload can't take a second change.
    expect(phonesSwitch()).toBeDisabled()
    expect(saveButton()).toBeDisabled()
    expect(screen.getByRole("status")).toHaveTextContent(copy.flags.reloading)
  })

  it("resets a flag by ticking it back to its default", () => {
    const { storage } = renderFlags({ "salad-bowl:flags": '{"phones":false}' })

    fireEvent.click(phonesSwitch())
    expect(phonesSwitch()).toHaveAccessibleDescription(`${copy.flags.descriptions.phones} ${copy.flags.source.build(true)}`)
    fireEvent.click(saveButton())

    expect(readOverrides(storage)).toEqual({})
  })

  it("resets every flag at once, saved with Save", () => {
    const { storage } = renderFlags({ "salad-bowl:flags": '{"phones":false,"swipeCard":false}' })

    fireEvent.click(resetAllButton())
    expect(phonesSwitch()).toBeChecked()
    expect(swipeSwitch()).toBeChecked()
    expect(readOverrides(storage)).toEqual({ phones: false, swipeCard: false })

    fireEvent.click(saveButton())
    expect(readOverrides(storage)).toEqual({})
  })

  it("keeps unsaved changes through a reload of the page, and drops them once saved", () => {
    const { draftStorage, unmount } = renderFlags()

    fireEvent.click(phonesSwitch())
    expect(readDraft(draftStorage)).toEqual({ phones: false })
    unmount()

    // The page again, with the same tab's storage.
    render(<FlagsScreen storage={memoryStorage()} draftStorage={draftStorage} onSave={vi.fn()} />)
    expect(phonesSwitch()).not.toBeChecked()
    expect(saveButton()).toBeEnabled()

    fireEvent.click(saveButton())
    expect(readDraft(draftStorage)).toBeNull()
  })

  it("forgets the draft when the changes are undone", () => {
    const { draftStorage } = renderFlags()

    fireEvent.click(phonesSwitch())
    fireEvent.click(phonesSwitch())

    expect(readDraft(draftStorage)).toBeNull()
    expect(saveButton()).toBeDisabled()
  })

  it("says so when storage can't be written, and doesn't reload", () => {
    const storage = memoryStorage()
    storage.setItem = () => { throw new Error("denied") }
    const onSave = vi.fn()
    render(<FlagsScreen storage={storage} draftStorage={memoryStorage()} onSave={onSave} />)

    fireEvent.click(phonesSwitch())
    fireEvent.click(saveButton())

    expect(screen.getByRole("alert")).toHaveTextContent(copy.flags.saveFailed)
    expect(onSave).not.toHaveBeenCalled()
    expect(phonesSwitch()).toBeEnabled()
  })
})
