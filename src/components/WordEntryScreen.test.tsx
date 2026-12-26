import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, screen } from "@testing-library/react"
import WordEntryScreen from "./WordEntryScreen.tsx"
import { LocalWordSource } from "../wordSources/LocalWordSource.ts"
import { copy } from "../copy/en.ts"
import type { GameConfig } from "../types.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { setFlag } from "../test/flags.ts"

const fetchMock = vi.fn()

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

  it("lets the host add prompts when the server is unreachable", () => {
    renderScreen({ status: "failed", reason: "unreachable" })

    expect(screen.getByText(copy.wordEntry.room.failed)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
  })

  it("explains when the custom room code was taken", () => {
    renderScreen({ status: "failed", reason: "code-in-use" })

    expect(screen.getByText(copy.wordEntry.room.codeTaken)).toBeInTheDocument()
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

  it("generates a prompt on the first press, and adds it on the second", () => {
    renderScreen({ status: "off" })

    fireEvent.click(generateButton())
    const generated = (input() as HTMLInputElement).value
    expect(generated).not.toBe("")
    const add = screen.getByRole("button", { name: copy.wordEntry.addGeneratedButton })
    expect(add).toHaveFocus()

    fireEvent.click(add)
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
    expect(screen.getByRole("listitem")).toHaveTextContent(generated)
    expect(input()).toHaveValue("")
    // Ready for the next: press, press again.
    expect(generateButton()).toHaveFocus()
  })

  it("stops offering to add a generated prompt once it's edited", () => {
    renderScreen({ status: "off" })
    fireEvent.click(generateButton())

    fireEvent.change(input(), { target: { value: "Cats" } })

    // It adds what's there now, like any typed prompt.
    expect(addButton()).toBeEnabled()
    expect(screen.queryByRole("button", { name: copy.wordEntry.addGeneratedButton })).not.toBeInTheDocument()
  })

  it("offers to generate again once the field is cleared with ×", () => {
    renderScreen({ status: "off" })
    expect(screen.queryByRole("button", { name: copy.wordEntry.clearInputButton })).not.toBeInTheDocument()
    fireEvent.change(input(), { target: { value: "Cats" } })

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.clearInputButton }))

    expect(input()).toHaveValue("")
    expect(input()).toHaveFocus()
    expect(generateButton()).toBeInTheDocument()
  })

  it("goes back to the field after adding a typed prompt", () => {
    renderScreen({ status: "off" })
    fireEvent.click(generateButton())

    // Editing the generated prompt makes it a typed one.
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())

    expect(input()).toHaveFocus()
  })

  function addTyped(word: string) {
    fireEvent.change(input(), { target: { value: word } })
    fireEvent.click(addButton())
  }

  const listed = () => screen.getAllByRole("listitem").map((item) => item.textContent)
  const saveButton = () => screen.getByRole("button", { name: copy.wordEntry.saveEditButton })

  it("opens a tapped prompt in its own row to change", () => {
    renderScreen({ status: "off" })
    addTyped("Cats")
    addTyped("Dogs")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))

    // One field, in the first row, with the caret after the prompt.
    expect(screen.getAllByLabelText(copy.wordEntry.inputLabel)).toHaveLength(1)
    const rows = screen.getAllByRole("listitem")
    expect(rows[0]).toContainElement(input())
    expect(input()).toHaveValue("Cats")
    expect(input()).toHaveFocus()
    expect((input() as HTMLInputElement).selectionStart).toBe(4)
  })

  it("saves a change in place", () => {
    renderScreen({ status: "off" })
    addTyped("Cats")
    addTyped("Dogs")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.change(input(), { target: { value: "Kittens" } })
    fireEvent.click(saveButton())

    expect(listed()).toEqual(["Kittens", "Dogs"])
    // The empty field is back under the list, ready for the next.
    expect(input()).toHaveValue("")
    expect(input()).toHaveFocus()
  })

  it("puts a prompt back as it was with the edit's × or Escape", () => {
    renderScreen({ status: "off" })
    addTyped("Cats")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.change(input(), { target: { value: "Kitt" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.cancelEditButton }))
    expect(listed()).toEqual(["Cats"])

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.keyDown(input(), { key: "Escape" })
    expect(listed()).toEqual(["Cats"])
    expect(input()).toHaveValue("")
  })

  it("says Save change while a prompt is being changed", () => {
    renderScreen({ status: "off" })
    addTyped("Cats")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    expect(saveButton()).toBeEnabled()
    expect(screen.queryByRole("button", { name: copy.wordEntry.addButton })).not.toBeInTheDocument()

    fireEvent.click(saveButton())
    fireEvent.change(input(), { target: { value: "Dogs" } })
    expect(addButton()).toBeEnabled()
  })

  it("won't save a change into a duplicate", () => {
    renderScreen({ status: "off" })
    addTyped("Cats")
    addTyped("Dogs")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Dogs") }))
    fireEvent.change(input(), { target: { value: "cats" } })

    expect(saveButton()).toBeDisabled()
  })

  it("without editInPlace, puts a tapped prompt back in the field to change", () => {
    setFlag("editInPlace", false)
    renderScreen({ status: "off" })
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))

    expect(input()).toHaveValue("Cats")
    expect(input()).toHaveFocus()
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
  })

  it("without editInPlace, says Save change while a tapped prompt is back in the field", () => {
    setFlag("editInPlace", false)
    renderScreen({ status: "off" })
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    const save = screen.getByRole("button", { name: copy.wordEntry.saveEditButton })
    expect(save).toBeEnabled()

    fireEvent.click(save)
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Cats"])
    // A new prompt is an add again.
    fireEvent.change(input(), { target: { value: "Dogs" } })
    expect(addButton()).toBeEnabled()
  })

  it("without editInPlace, stops saying Save change once the field is emptied", () => {
    setFlag("editInPlace", false)
    renderScreen({ status: "off" })
    fireEvent.change(input(), { target: { value: "Cats" } })
    fireEvent.click(addButton())
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))

    fireEvent.change(input(), { target: { value: "" } })
    fireEvent.change(input(), { target: { value: "Dogs" } })

    expect(addButton()).toBeEnabled()
  })

  it("moves to Done once the bowl is full", () => {
    renderScreen({ status: "off" }, new LocalWordSource(1))

    fireEvent.click(generateButton())
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addGeneratedButton }))

    expect(screen.getByRole("button", { name: copy.wordEntry.startButton })).toHaveFocus()
  })
})

describe("WordEntryScreen with prompts hidden", () => {
  // 2 prompts per player, in a bowl of 4.
  const hidingConfig: GameConfig = { ...config, hideWordsDuringEntry: true, wordsPerPlayer: 2 }
  // Without players, Done passes straight to the next player's empty list.
  // With it, a pass screen comes between (SB-116, below).
  beforeEach(() => { setFlag("players", false) })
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

  it("lets a player change a prompt once their share is in, then pass", () => {
    const source = renderHidden()
    addPrompt("Cats")
    addPrompt("Dogs")
    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.change(input(), { target: { value: "Kittens" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.saveEditButton }))

    expect(shownPrompts()).toEqual(["Kittens", "Dogs"])
    expect(source.getWords()).toEqual(["Kittens", "Dogs"])
    expect(passButton()).toHaveFocus()
  })

  it("hides them when the phone is passed, and keeps them in the bowl", () => {
    const source = renderHidden()
    addPrompt("Cats")
    addPrompt("Dogs")

    fireEvent.click(passButton())

    expect(shownPrompts()).toEqual([])
    expect(input()).toHaveFocus()
    expect(source.getWords()).toEqual(["Cats", "Dogs"])
    expect(screen.getByText(copy.wordEntry.turnCounter(0, 2, 2, 4))).toBeInTheDocument()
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
    fireEvent.change(input(), { target: { value: "Dogs" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.saveEditButton }))

    expect(shownPrompts()).toEqual(["Cats", "Dogs"])
    expect(source.getWords()).toEqual(["Cats", "Dogs"])
  })

  it("waits for a player's full share before Done passes the phone", () => {
    renderHidden()
    addPrompt("Cats")
    expect(passButton()).toBeDisabled()
    // A screen reader hears why: the player's count.
    expect(passButton()).toHaveAccessibleDescription(copy.wordEntry.turnCounter(1, 2, 1, 4))

    addPrompt("Dogs")
    expect(passButton()).toBeEnabled()
    expect(screen.queryByRole("button", { name: copy.wordEntry.startButton })).not.toBeInTheDocument()

    // Removing one takes Done away again.
    fireEvent.click(screen.getAllByRole("button", { name: copy.wordEntry.removeLabel })[1])
    expect(passButton()).toBeDisabled()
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

  it("isn't offered with hiding off: Start game waits for a full bowl", () => {
    renderScreen({ status: "off" })
    fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: "Cats" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))

    expect(screen.getByRole("button", { name: copy.wordEntry.startButton })).toBeDisabled()
    expect(screen.getByText("Cats")).toBeInTheDocument()
  })
})

describe("WordEntryScreen passing the phone (SB-116)", () => {
  // Teams of 2, 1 prompt each, in a bowl of 4: Ana and Player 2 on Team 1.
  const passConfig: GameConfig = {
    ...config,
    hideWordsDuringEntry: true,
    wordsPerPlayer: 1,
    teams: [
      { id: "team-1", name: "Team 1", players: 2, playerNames: ["Ana", ""] },
      { id: "team-2", name: "Team 2", players: 2, playerNames: ["", "Dee"] },
    ],
  }
  const input = () => screen.getByLabelText(copy.wordEntry.inputLabel)
  const title = () => screen.getByRole("heading", { level: 1 })

  beforeEach(() => {
    setFlag("players", true)
    vi.useFakeTimers()
  })
  afterEach(() => { vi.useRealTimers() })

  function renderPassing() {
    renderWithSound(<WordEntryScreen config={passConfig} source={new LocalWordSource(4)} room={{ status: "off" }} onSubmitWords={vi.fn()} />)
  }

  function addPrompt(word: string) {
    fireEvent.change(input(), { target: { value: word } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))
  }

  // Done, then the next player's two presses.
  function passTo() {
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.passButton }))
    act(() => { vi.advanceTimersByTime(500) })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.pass.goButton }))
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.pass.pressAgainButton }))
  }

  it("names whose prompts they are, by name or number, with their team", () => {
    renderPassing()

    expect(title()).toHaveTextContent(copy.wordEntry.playerTitle("Ana"))
    expect(screen.getByText(copy.wordEntry.playerHint("Team 1", 1))).toBeInTheDocument()

    addPrompt("Cats")
    passTo()

    expect(title()).toHaveTextContent(copy.wordEntry.playerTitle("Player 2"))
    expect(screen.getByText(copy.wordEntry.playerHint("Team 1"))).toBeInTheDocument()
  })

  it("shows who to pass to after Done, and waits for two presses", () => {
    renderPassing()
    addPrompt("Cats")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.passButton }))

    expect(screen.getByText(copy.wordEntry.pass.done("Ana"))).toBeInTheDocument()
    expect(title()).toHaveTextContent(copy.wordEntry.pass.title("Player 2"))
    expect(screen.queryByText("Cats")).not.toBeInTheDocument()

    // A tap that comes with Done's is ignored; one press only arms it.
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.pass.goButton }))
    act(() => { vi.advanceTimersByTime(500) })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.pass.goButton }))
    expect(title()).toHaveTextContent(copy.wordEntry.pass.title("Player 2"))

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.pass.pressAgainButton }))
    expect(title()).toHaveTextContent(copy.wordEntry.playerTitle("Player 2"))
    expect(input()).toHaveFocus()
  })

  it("goes on through the teams, and the last player starts the game", () => {
    renderPassing()
    addPrompt("Cats")
    passTo()
    addPrompt("Dogs")
    passTo()

    expect(title()).toHaveTextContent(copy.wordEntry.playerTitle("Player 3"))
    expect(screen.getByText(copy.wordEntry.playerHint("Team 2"))).toBeInTheDocument()
    addPrompt("Fish")
    passTo()

    expect(title()).toHaveTextContent(copy.wordEntry.playerTitle("Dee"))
    addPrompt("Owls")
    expect(screen.getByRole("button", { name: copy.wordEntry.startButton })).toBeEnabled()
  })
})
