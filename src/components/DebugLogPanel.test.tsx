import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import DebugLogPanel from "./DebugLogPanel.tsx"
import FlagsScreen from "./FlagsScreen.tsx"
import { copy } from "../copy/en.ts"
import { forgetLoadedLog, readLog, record } from "../debug/debugLog.ts"
import { loadGame } from "../persistence/gameStorage.ts"
import { savedGame } from "../test/savedGame.ts"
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

  describe("restoring a checkpoint", () => {
    function loadFile(name: string, contents: string) {
      const file = new File([contents], name, { type: "application/json" })
      fireEvent.change(screen.getByTestId("debug-log-file"), { target: { files: [file] } })
    }
    const another = [
      { n: 4, t: 0, type: "checkpoint", save: { ...savedGame, turn: 0, turnEnded: false, currentWord: null } },
      { n: 9, t: 0, type: "checkpoint", save: savedGame },
      { n: 12, t: 0, type: "checkpoint", save: { ...savedGame, version: "2020-01-01-old" } },
    ]

    it("offers this device's checkpoints, newest first", () => {
      record("checkpoint", { save: { ...savedGame, turn: 0, turnEnded: false, currentWord: null } })
      record("checkpoint", { save: savedGame })
      render(<DebugLogPanel />)

      expect(screen.getByText(debugLog.fromThisDevice)).toBeInTheDocument()
      const options = screen.getAllByRole("option").map((option) => option.textContent)
      expect(options).toHaveLength(2)
      expect(options[0]).toMatch(/Team 2 up next$/)
    })

    it("has nothing to restore without checkpoints", () => {
      render(<DebugLogPanel />)

      expect(screen.getByText(debugLog.noCheckpoints)).toBeInTheDocument()
      expect(screen.getByRole("button", { name: debugLog.restoreButton })).toBeDisabled()
    })

    it("restores a checkpoint from another device's download, once confirmed", async () => {
      vi.spyOn(window, "confirm").mockReturnValue(true)
      const onRestore = vi.fn()
      render(<DebugLogPanel onRestore={onRestore} />)

      loadFile("phone.json", JSON.stringify(another))
      expect(await screen.findByText(debugLog.fromFile("phone.json"))).toBeInTheDocument()
      expect(screen.getByText(debugLog.otherVersions(1))).toBeInTheDocument()
      fireEvent.change(screen.getByRole("combobox", { name: debugLog.checkpointLabel }), { target: { value: "4" } })
      fireEvent.click(screen.getByRole("button", { name: debugLog.restoreButton }))

      expect(onRestore).toHaveBeenCalled()
      expect(loadGame()).toEqual(another[0].save)
      expect(readLog().at(-1)).toMatchObject({ type: "restore", checkpoint: 4, source: "phone.json" })
    })

    it("restores nothing if not confirmed", async () => {
      vi.spyOn(window, "confirm").mockReturnValue(false)
      const onRestore = vi.fn()
      render(<DebugLogPanel onRestore={onRestore} />)

      loadFile("phone.json", JSON.stringify(another))
      fireEvent.click(await screen.findByRole("button", { name: debugLog.restoreButton }))

      expect(onRestore).not.toHaveBeenCalled()
      expect(loadGame()).toBeNull()
    })

    it("says so when a file isn't a debug log, and goes back to this device's", async () => {
      render(<DebugLogPanel />)

      loadFile("notes.json", "{not json")
      expect(await screen.findByRole("alert")).toHaveTextContent(debugLog.notALog)

      loadFile("phone.json", JSON.stringify(another))
      fireEvent.click(await screen.findByRole("button", { name: debugLog.thisDeviceButton }))
      expect(screen.getByText(debugLog.fromThisDevice)).toBeInTheDocument()
      expect(screen.queryByRole("alert")).toBeNull()
    })
  })
})
