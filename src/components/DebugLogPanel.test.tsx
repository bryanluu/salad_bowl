import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import DebugLogPanel from "./DebugLogPanel.tsx"
import FlagsScreen from "./FlagsScreen.tsx"
import { copy } from "../copy/en.ts"
import { forgetLoadedLog, readLog, record } from "../debug/debugLog.ts"
import { setFlag } from "../test/flags.ts"
import { memoryStorage } from "../test/memoryStorage.ts"

const { debugLog } = copy.flags

describe("DebugLogPanel", () => {
  beforeEach(() => {
    localStorage.clear()
    forgetLoadedLog()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("shows on the flags page only with the debug flag on", () => {
    const { unmount } = render(<FlagsScreen storage={memoryStorage()} draftStorage={memoryStorage()} />)
    expect(screen.getByRole("heading", { name: debugLog.title })).toBeInTheDocument()
    unmount()

    setFlag("debug", false)
    render(<FlagsScreen storage={memoryStorage()} draftStorage={memoryStorage()} />)
    expect(screen.queryByRole("heading", { name: debugLog.title })).toBeNull()
  })

  it("counts the entries, with nothing to do while there are none", () => {
    const { unmount } = render(<DebugLogPanel />)
    expect(screen.getByText(debugLog.count(0))).toBeInTheDocument()
    expect(screen.getByRole("button", { name: debugLog.downloadButton })).toBeDisabled()
    unmount()

    record("prompt", { word: "Apple" })
    render(<DebugLogPanel />)
    expect(screen.getByText(debugLog.count(1))).toBeInTheDocument()
    expect(screen.getByRole("button", { name: debugLog.downloadButton })).toBeEnabled()
  })

  it("says how many games aren't downloaded yet, until they are", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => { })
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:log", revokeObjectURL: () => { } })
    record("game-start", { game: 1 })
    record("game-start", { game: 2 })
    render(<DebugLogPanel />)
    expect(screen.getByText(debugLog.unsavedGames(2, 10))).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: debugLog.downloadButton }))

    expect(screen.getByText(debugLog.unsavedGames(0, 10))).toBeInTheDocument()
  })

  it("copies the log as JSON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } })
    record("prompt", { word: "Apple" })
    render(<DebugLogPanel />)

    fireEvent.click(screen.getByRole("button", { name: debugLog.copyButton }))

    expect(await screen.findByText(debugLog.copied)).toBeInTheDocument()
    expect(screen.getByText(debugLog.unsavedGames(0, 10))).toBeInTheDocument()
    expect(JSON.parse(writeText.mock.calls[0][0] as string)).toEqual(readLog())
  })

  it("clears the log once confirmed", () => {
    record("prompt", { word: "Apple" })
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false)
    render(<DebugLogPanel />)

    fireEvent.click(screen.getByRole("button", { name: debugLog.clearButton }))
    expect(readLog()).toHaveLength(1)

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole("button", { name: debugLog.clearButton }))
    expect(readLog()).toEqual([])
    expect(screen.getByText(debugLog.count(0))).toBeInTheDocument()
  })
})
