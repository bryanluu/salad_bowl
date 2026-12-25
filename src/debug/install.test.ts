import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent } from "@testing-library/react"
import { clearLog, readLog } from "./debugLog.ts"
import { installDebug } from "./install.ts"
import { setFlag } from "../test/flags.ts"

describe("installDebug", () => {
  const realFetch = window.fetch
  // Its listeners can't be removed, so it's installed once for the file.
  // Before setup.ts turns the flags on for each test: turn debug on first.
  beforeAll(() => {
    setFlag("debug", true)
    // jsdom has no matchMedia, which the session entry reads.
    vi.stubGlobal("matchMedia", () => ({ matches: false }))
    installDebug()
  })
  afterAll(() => {
    window.fetch = realFetch
    delete window.saladBowlDebug
    vi.unstubAllGlobals()
  })
  beforeEach(() => clearLog())

  // SB-100: does iOS's shake-to-undo alert take focus from the page?
  it("records the page losing focus and getting it back", () => {
    fireEvent.blur(window)
    fireEvent.focus(window)

    expect(readLog().map(({ type, state }) => ({ type, state }))).toEqual([
      { type: "focus", state: "lost" },
      { type: "focus", state: "back" },
    ])
  })

  it("doesn't count a field losing focus as the page losing it", () => {
    const field = document.createElement("input")
    document.body.append(field)
    field.focus()
    field.blur()
    field.remove()

    expect(readLog().filter((entry) => entry.type === "focus")).toEqual([])
  })

  it("records an undo, with the field it was for", () => {
    const field = document.createElement("input")
    field.name = "prompt"
    document.body.append(field)
    field.dispatchEvent(new InputEvent("beforeinput", { inputType: "historyUndo", bubbles: true, cancelable: true }))
    field.dispatchEvent(new InputEvent("input", { inputType: "insertText", bubbles: true }))
    field.remove()

    expect(readLog()).toEqual([expect.objectContaining({
      type: "undo", event: "beforeinput", inputType: "historyUndo", target: "input prompt", connected: true, cancelable: true,
    })])
  })
})
