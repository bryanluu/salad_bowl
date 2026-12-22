import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import FlagsScreen from "./FlagsScreen.tsx"
import { copy } from "../copy/en.ts"
import { readOverrides } from "../flags.ts"
import { memoryStorage } from "../test/memoryStorage.ts"

const phonesSwitch = () => screen.getByLabelText(copy.flags.labels.phones)
const resetButton = () => screen.queryByRole("button", { name: copy.flags.resetLabel("phones") })

// Tests run with every flag on in the build (src/test/setup.ts).
describe("FlagsScreen", () => {
  it("shows each flag with where its value comes from", () => {
    render(<FlagsScreen storage={memoryStorage()} onChange={vi.fn()} />)

    expect(phonesSwitch()).toBeChecked()
    expect(phonesSwitch()).toHaveAccessibleDescription(`${copy.flags.descriptions.phones} ${copy.flags.source.build(true)}`)
    expect(resetButton()).not.toBeInTheDocument()
  })

  it("saves a switch as an override in this browser, then reloads", () => {
    const storage = memoryStorage()
    const onChange = vi.fn()
    render(<FlagsScreen storage={storage} onChange={onChange} />)

    fireEvent.click(phonesSwitch())

    expect(readOverrides(storage)).toEqual({ phones: false })
    expect(onChange).toHaveBeenCalledOnce()
    // Locked while the page reloads, so a slow reload can't take a second change.
    expect(phonesSwitch()).toBeDisabled()
    expect(resetButton()).toBeDisabled()
    expect(screen.getByRole("status")).toHaveTextContent(copy.flags.reloading)
    expect(phonesSwitch()).not.toBeChecked()
    expect(phonesSwitch()).toHaveAccessibleDescription(`${copy.flags.descriptions.phones} ${copy.flags.source.override(false, true)}`)
  })

  it("resets an override to the build's default", () => {
    const storage = memoryStorage({ "salad-bowl:flags": '{"phones":false}' })
    render(<FlagsScreen storage={storage} onChange={vi.fn()} />)

    fireEvent.click(resetButton()!)

    expect(readOverrides(storage)).toEqual({})
    expect(phonesSwitch()).toBeChecked()
    expect(resetButton()).not.toBeInTheDocument()
  })

  it("says so when storage can't be written, and doesn't reload", () => {
    const storage = memoryStorage()
    storage.setItem = () => { throw new Error("denied") }
    const onChange = vi.fn()
    render(<FlagsScreen storage={storage} onChange={onChange} />)

    fireEvent.click(phonesSwitch())

    expect(screen.getByRole("alert")).toHaveTextContent(copy.flags.saveFailed)
    expect(onChange).not.toHaveBeenCalled()
    expect(phonesSwitch()).toBeEnabled()
  })
})
