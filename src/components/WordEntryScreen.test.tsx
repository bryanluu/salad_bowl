import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import WordEntryScreen from "./WordEntryScreen.tsx"
import { LocalWordSource } from "../wordSources/LocalWordSource.ts"
import { copy } from "../copy/en.ts"
import type { GameConfig } from "../types.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { joinUrl } from "../rooms/joinUrl.ts"

const fetchMock = vi.fn()
const readyRoom: RoomState = { status: "ready", room: { code: "ABCD", hostToken: "secret" } }

const config: GameConfig = {
  totalPlayers: 4,
  teams: [
    { id: "team-1", name: "Team 1", players: 2 },
    { id: "team-2", name: "Team 2", players: 2 },
  ],
  timerSeconds: 60,
  wordsPerPlayer: 5,
  shuffleTeamOrder: false,
  hideWordsDuringEntry: false,
  generateAllWords: false,
  collectWordsFromPhones: true,
  limitWordsPerPhone: true,
  useCustomRoomCode: false,
  customRoomCode: "",
}

// A bowl with room for one prompt, already filled, so Done is enabled.
function fullSource() {
  const source = new LocalWordSource(1)
  source.addWord("Apple")
  return source
}

function renderScreen(room: RoomState, source = new LocalWordSource(20), onSubmitWords = vi.fn()) {
  renderWithSound(<WordEntryScreen config={config} source={source} room={room} onSubmitWords={onSubmitWords} />)
  return onSubmitWords
}

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "https://api.example")
  vi.stubGlobal("fetch", fetchMock)
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe("WordEntryScreen room", () => {
  it("shows nothing about rooms without one", () => {
    renderScreen({ status: "off" })

    expect(screen.queryByText(copy.wordEntry.room.codeLabel)).not.toBeInTheDocument()
    expect(screen.queryByText(copy.wordEntry.room.creating)).not.toBeInTheDocument()
  })

  it("says when the room is being set up", () => {
    renderScreen({ status: "creating" })

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
  })

  it("shows the room code and its QR code", () => {
    renderScreen(readyRoom)

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: copy.wordEntry.room.qrLabel("ABCD") })).toBeInTheDocument()
  })

  it("shows the join link as text", () => {
    renderScreen(readyRoom)

    const link = screen.getByLabelText(copy.wordEntry.room.joinLinkLabel)
    expect(link).toHaveValue(joinUrl("ABCD"))
    expect(link).toHaveAttribute("readonly")
  })

  it("copies the join link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    renderScreen(readyRoom)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel }))

    expect(writeText).toHaveBeenCalledWith(joinUrl("ABCD"))
    expect(await screen.findByRole("button", { name: copy.wordEntry.room.copiedLabel })).toBeInTheDocument()
  })

  it("selects the join link when copying is refused", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Not allowed"))
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    renderScreen(readyRoom)
    const link = screen.getByLabelText<HTMLInputElement>(copy.wordEntry.room.joinLinkLabel)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel }))

    await waitFor(() => expect(link.selectionEnd).toBe(link.value.length))
    expect(link.selectionStart).toBe(0)
    expect(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel })).toBeInTheDocument()
  })

  it("lets the host add prompts when the server is unreachable", () => {
    renderScreen({ status: "failed", reason: "unreachable" })

    expect(screen.getByText(copy.wordEntry.room.failed)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
  })

  it("explains when the custom room code was taken", () => {
    renderScreen({ status: "failed", reason: "code-in-use" })

    expect(screen.getByText(copy.wordEntry.room.codeTaken)).toBeInTheDocument()
  })

  it("closes the room and starts the game on Done", () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: "closed" })))
    const onSubmitWords = renderScreen(readyRoom, fullSource())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.example/rooms/ABCD/close")
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
  })

  it("starts the game even if closing the room fails", () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const onSubmitWords = renderScreen(readyRoom, fullSource())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
  })

  it("does not try to close a room that was never created", () => {
    const onSubmitWords = renderScreen({ status: "failed", reason: "unreachable" }, fullSource())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("WordEntryScreen prompt input", () => {
  it("is labelled for screen readers", () => {
    renderScreen({ status: "off" })

    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toHaveAttribute("placeholder", copy.wordEntry.placeholder)
  })
})

describe("WordEntryScreen focus", () => {
  const input = () => screen.getByLabelText(copy.wordEntry.inputLabel)
  const addButton = () => screen.getByRole("button", { name: copy.wordEntry.addButton })
  const generateButton = () => screen.getByRole("button", { name: copy.wordEntry.generateButton })

  it("moves to + after generating, then back to Generate after adding", () => {
    renderScreen({ status: "off" })

    fireEvent.click(generateButton())
    expect(addButton()).toHaveFocus()

    fireEvent.click(addButton())
    expect(generateButton()).toHaveFocus()
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
  })

  it("goes back to the field after adding a typed prompt", () => {
    renderScreen({ status: "off" })
    fireEvent.click(generateButton())

    // Editing the generated prompt makes it a typed one.
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())

    expect(input()).toHaveFocus()
  })

  it("puts a tapped prompt back in the field to change", () => {
    renderScreen({ status: "off" })
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))

    expect(input()).toHaveValue("Cats")
    expect(input()).toHaveFocus()
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
  })

  it("moves to Done once the bowl is full", () => {
    renderScreen({ status: "off" }, new LocalWordSource(1))

    fireEvent.click(generateButton())
    fireEvent.click(addButton())

    expect(screen.getByRole("button", { name: copy.wordEntry.doneButton })).toHaveFocus()
  })
})

describe("WordEntryScreen with prompts hidden", () => {
  // 2 prompts per player, in a bowl of 4.
  const hidingConfig: GameConfig = { ...config, hideWordsDuringEntry: true, wordsPerPlayer: 2 }
  const input = () => screen.getByLabelText(copy.wordEntry.inputLabel)
  const passButton = () => screen.getByRole("button", { name: copy.wordEntry.passButton })

  function renderHidden(source = new LocalWordSource(4)) {
    renderWithSound(<WordEntryScreen config={hidingConfig} source={source} room={{ status: "off" }} onSubmitWords={vi.fn()} />)
    return source
  }

  function addPrompt(word: string) {
    fireEvent.change(input(), { target: { value: word } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))
  }

  function shownPrompts() {
    return screen.queryAllByRole("listitem").map((item) => item.textContent)
  }

  it("shows the current player only their own prompts", () => {
    renderHidden()
    addPrompt("Cats")

    expect(shownPrompts()).toEqual(["Cats"])
    expect(screen.getByText(copy.wordEntry.turnCounter(1, 2, 1, 4))).toBeInTheDocument()
  })

  it("hides them when the phone is passed, and keeps them in the bowl", () => {
    const source = renderHidden()
    addPrompt("Cats")

    fireEvent.click(passButton())

    expect(shownPrompts()).toEqual([])
    expect(input()).toHaveFocus()
    expect(source.getWords()).toEqual(["Cats"])
    expect(screen.getByText(copy.wordEntry.turnCounter(0, 2, 1, 4))).toBeInTheDocument()
    // Nothing to pass yet for the next player.
    expect(passButton()).toBeDisabled()
  })

  it("moves to Pass the phone once a player has added their share", () => {
    renderHidden()
    addPrompt("Cats")
    addPrompt("Dogs")

    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.wordEntry.generateButton })).not.toBeInTheDocument()
    expect(passButton()).toHaveFocus()
  })

  it("lets a player fix their own prompts before passing", () => {
    const source = renderHidden()
    addPrompt("Cats")
    addPrompt("Dgos")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Dgos") }))
    expect(input()).toHaveValue("Dgos")
    addPrompt("Dogs")

    expect(shownPrompts()).toEqual(["Cats", "Dogs"])
    expect(source.getWords()).toEqual(["Cats", "Dogs"])
  })

  it("passes the phone with Done until the bowl is full", () => {
    renderHidden()
    addPrompt("Cats")

    expect(passButton()).toBeEnabled()
    expect(screen.queryByRole("button", { name: copy.wordEntry.startButton })).not.toBeInTheDocument()
  })

  it("shrinks the share to the spots left when someone added fewer", () => {
    // 2 per player in a bowl of 4. The first player adds 1 and passes, so
    // whoever takes the phone after the second player has 1 spot left.
    renderHidden()
    addPrompt("Cats")
    fireEvent.click(passButton())
    addPrompt("Dogs")
    addPrompt("Mice")
    fireEvent.click(passButton())

    expect(screen.getByText(copy.wordEntry.turnCounter(0, 1, 3, 4))).toBeInTheDocument()
    addPrompt("Owls")
    expect(screen.getByText(copy.wordEntry.turnCounter(1, 1, 4, 4))).toBeInTheDocument()
  })

  it("moves to Start game for the last player, once the bowl is full", () => {
    renderHidden()
    addPrompt("Cats")
    addPrompt("Dogs")
    fireEvent.click(passButton())
    addPrompt("Mice")
    addPrompt("Owls")

    expect(screen.getByRole("button", { name: copy.wordEntry.startButton })).toHaveFocus()
    expect(screen.getByText(copy.wordEntry.hiddenWordsLast)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.wordEntry.passButton })).not.toBeInTheDocument()
  })

  it("isn't offered with hiding off: Done waits for a full bowl", () => {
    renderScreen({ status: "off" })
    fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: "Cats" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))

    expect(screen.getByRole("button", { name: copy.wordEntry.doneButton })).toBeDisabled()
    expect(screen.getByText("Cats")).toBeInTheDocument()
  })
})
