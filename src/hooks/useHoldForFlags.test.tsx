import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { HOLD_FOR_FLAGS_MS, useHoldForFlags } from "./useHoldForFlags.ts"
import { setFlag } from "../test/flags.ts"

function Logo({ open, onClick }: { open: () => void, onClick: () => void }) {
  return <button type="button" onClick={onClick} {...useHoldForFlags(open)}>logo</button>
}

function renderLogo() {
  const open = vi.fn()
  const onClick = vi.fn()
  render(<Logo open={open} onClick={onClick} />)
  return { open, onClick, logo: screen.getByRole("button", { name: "logo" }) }
}

describe("useHoldForFlags", () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it("opens the flags page after a 5-second hold, without the logo's own click", () => {
    const { open, onClick, logo } = renderLogo()

    fireEvent.pointerDown(logo, { isPrimary: true })
    act(() => { vi.advanceTimersByTime(HOLD_FOR_FLAGS_MS) })
    expect(open).toHaveBeenCalledTimes(1)

    // Letting go ends in a click, which mustn't also quit or go home.
    fireEvent.pointerUp(logo, { isPrimary: true })
    fireEvent.click(logo)
    expect(onClick).not.toHaveBeenCalled()

    // The next ordinary tap works as usual.
    fireEvent.click(logo)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("does nothing if let go early", () => {
    const { open, onClick, logo } = renderLogo()

    fireEvent.pointerDown(logo, { isPrimary: true })
    act(() => { vi.advanceTimersByTime(HOLD_FOR_FLAGS_MS - 1) })
    fireEvent.pointerUp(logo, { isPrimary: true })
    fireEvent.click(logo)
    act(() => { vi.advanceTimersByTime(HOLD_FOR_FLAGS_MS) })

    expect(open).not.toHaveBeenCalled()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("is off without its flag", () => {
    setFlag("flagsShortcut", false)
    const { open, logo } = renderLogo()

    fireEvent.pointerDown(logo, { isPrimary: true })
    act(() => { vi.advanceTimersByTime(HOLD_FOR_FLAGS_MS) })

    expect(open).not.toHaveBeenCalled()
  })
})
