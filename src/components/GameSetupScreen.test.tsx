import { estimateGame } from "../estimate/gameLength.ts"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import GameSetupScreen from "./GameSetupScreen.tsx"
import { copy } from "../copy/en.ts"
import type { GameConfig } from "../types.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { openQuestion } from "../test/dialog.ts"
import { setFlag } from "../test/flags.ts"

const text = copy.gameSetup.customRoomCode
const errors = copy.gameSetup.errors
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
  hideWordsDuringEntry: true,
  generateAllWords: false,
  collectWordsFromPhones: false,
  limitWordsPerPhone: true,
  useCustomRoomCode: false,
  customRoomCode: "",
}

function renderSetup(onSubmit = vi.fn()) {
  renderWithSound(<GameSetupScreen config={config} onSubmit={onSubmit} />)
  return onSubmit
}

function tick(label: string) {
  fireEvent.click(screen.getByLabelText(label))
}

function typeRoomCode(code: string) {
  fireEvent.change(screen.getByLabelText(text.inputLabel), { target: { value: code } })
}

function startButton() {
  return screen.getByRole("button", { name: copy.gameSetup.startButton })
}

function respondWith(status: number, body: unknown) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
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

describe("GameSetupScreen reset", () => {
  const defaults: GameConfig = { ...config, shuffleTeamOrder: true }

  function renderWithDefaults() {
    const onSubmit = vi.fn()
    renderWithSound(<GameSetupScreen config={config} onSubmit={onSubmit} defaults={defaults} />)
    return onSubmit
  }

  function shuffle() {
    return screen.getByLabelText(copy.gameSetup.shuffleTeamOrderLabel) as HTMLInputElement
  }

  // SB-108: devices besides the host's, for prompts from other devices.
  describe("other devices", () => {
    const devicesHelp = copy.gameSetup.devicesHelp
    function renderSetup(onSubmit = vi.fn()) {
      renderWithSound(<GameSetupScreen config={{ ...config, collectWordsFromPhones: true }} onSubmit={onSubmit} />)
    }
    function decreaseDevices() {
      fireEvent.click(screen.getByRole("button", { name: copy.stepper.decreaseLabel(copy.gameSetup.stepperNames.devices) }))
    }

    it("starts with one for each other player", () => {
      renderSetup()

      expect(screen.getByText(devicesHelp(0, config.limitWordsPerPhone))).toBeInTheDocument()
    })

    it("says how many players have none, and saves it", () => {
      const onSubmit = vi.fn()
      renderSetup(onSubmit)
      decreaseDevices()

      expect(screen.getByText(devicesHelp(1, config.limitWordsPerPhone))).toBeInTheDocument()
      fireEvent.click(screen.getByRole("button", { name: copy.gameSetup.startButton }))
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ playersWithoutDevice: 1 }))
    })

    it("keeps at least one", () => {
      renderSetup()
      for (let i = 0; i < config.totalPlayers; i++) decreaseDevices()

      expect(screen.getByText(devicesHelp(config.totalPlayers - 2, config.limitWordsPerPhone))).toBeInTheDocument()
    })

    it("isn't asked with the sharedPhones flag off", () => {
      setFlag("sharedPhones", false)
      renderSetup()

      expect(screen.queryByRole("button", { name: copy.stepper.decreaseLabel(copy.gameSetup.stepperNames.devices) })).not.toBeInTheDocument()
    })
  })

  it("estimates a turn's prompts and the game's length under the timer", () => {
    renderSetup()

    const { promptsPerTurn, minutes } = estimateGame(config.totalPlayers * config.wordsPerPlayer, config.timerSeconds)
    expect(screen.getByText(copy.gameSetup.timeEstimate(promptsPerTurn, minutes))).toBeInTheDocument()
  })

  it("goes back to the defaults at once, without asking", () => {
    const onSubmit = renderWithDefaults()
    expect(shuffle().checked).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: copy.gameSetup.resetButton }))

    expect(openQuestion()).toBeNull()
    expect(shuffle().checked).toBe(true)
    fireEvent.click(startButton())
    expect(onSubmit).toHaveBeenCalledWith(defaults)
  })

  it("can't be pressed while the settings are the defaults", () => {
    renderWithSound(<GameSetupScreen config={defaults} onSubmit={vi.fn()} defaults={defaults} />)
    const reset = screen.getByRole("button", { name: copy.gameSetup.resetButton })
    expect(reset).toBeDisabled()

    // Changing a setting makes it available; changing it back doesn't.
    fireEvent.click(shuffle())
    expect(reset).toBeEnabled()
    fireEvent.click(shuffle())
    expect(reset).toBeDisabled()
  })

  it("can't be pressed again right after a reset", () => {
    renderWithDefaults()
    const reset = screen.getByRole("button", { name: copy.gameSetup.resetButton })

    fireEvent.click(reset)

    expect(reset).toBeDisabled()
  })

  it("isn't offered without defaults", () => {
    renderSetup()

    expect(screen.queryByRole("button", { name: copy.gameSetup.resetButton })).not.toBeInTheDocument()
  })
})

describe("GameSetupScreen with the phones flag off", () => {
  it("hides every phone option", () => {
    setFlag("phones", false)
    renderWithSound(<GameSetupScreen config={config} onSubmit={vi.fn()} />)

    expect(screen.queryByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(text.label)).not.toBeInTheDocument()
  })
})

describe("GameSetupScreen per-phone limit", () => {
  const limitLabel = (count: number) => copy.gameSetup.limitWordsPerPhoneLabel(count)

  it("is offered, ticked, only when collecting prompts from phones", () => {
    renderSetup()
    expect(screen.queryByLabelText(limitLabel(5))).not.toBeInTheDocument()

    tick(copy.gameSetup.collectWordsFromPhonesLabel)

    expect(screen.getByLabelText(limitLabel(5))).toBeChecked()
  })

  it("names the prompts per player", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)

    fireEvent.click(screen.getByRole("button", { name: copy.stepper.increaseLabel(copy.gameSetup.stepperNames.wordsPerPlayer) }))

    expect(screen.getByLabelText(limitLabel(6))).toBeInTheDocument()
  })

  it("can be turned off, for sharing phones", () => {
    const onSubmit = renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(limitLabel(5))

    fireEvent.click(startButton())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ limitWordsPerPhone: false }))
  })
})

describe("GameSetupScreen hiding prompts", () => {
  const hideLabel = copy.gameSetup.hideWordsDuringEntryLabel

  it("is offered for a single-phone game", () => {
    const onSubmit = renderSetup()

    tick(hideLabel)
    fireEvent.click(startButton())

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ hideWordsDuringEntry: false }))
  })

  it("isn't offered when collecting from phones, which always hide", () => {
    const onSubmit = renderSetup()
    tick(hideLabel)

    tick(copy.gameSetup.collectWordsFromPhonesLabel)

    expect(screen.queryByLabelText(hideLabel)).not.toBeInTheDocument()
    fireEvent.click(startButton())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ hideWordsDuringEntry: true }))
  })

  it("keeps its tick when phones are turned off again", () => {
    renderSetup()
    tick(hideLabel)

    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(copy.gameSetup.collectWordsFromPhonesLabel)

    expect(screen.getByLabelText(hideLabel)).not.toBeChecked()
  })
})

describe("GameSetupScreen custom room code", () => {
  it("shows a team problem before a room code problem", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    fireEvent.change(screen.getAllByPlaceholderText(/name/)[0], { target: { value: "" } })

    expect(screen.getByText(errors["invalid-team-name"])).toBeInTheDocument()
    expect(screen.queryByText(errors["room-code-wrong-length"])).not.toBeInTheDocument()
  })

  it("only offers a custom code when collecting prompts from phones", () => {
    renderSetup()
    expect(screen.queryByLabelText(text.label)).not.toBeInTheDocument()

    tick(copy.gameSetup.collectWordsFromPhonesLabel)

    expect(screen.getByLabelText(text.label)).not.toBeChecked()
    expect(screen.queryByLabelText(text.inputLabel)).not.toBeInTheDocument()
  })

  it("hides the phone options when every prompt is generated", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    tick(copy.gameSetup.generateAllWordsLabel)

    expect(screen.queryByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(text.label)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(text.inputLabel)).not.toBeInTheDocument()
    expect(startButton()).toBeEnabled()
  })

  it("brings the phone options back as they were when generating is unticked", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(copy.gameSetup.generateAllWordsLabel)

    tick(copy.gameSetup.generateAllWordsLabel)

    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked()
  })

  it("blocks starting until a code is typed", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    expect(screen.getByText(errors["room-code-wrong-length"])).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
  })

  it("capitalizes the code as it is typed", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("party")

    expect(screen.getByLabelText(text.inputLabel)).toHaveValue("PARTY")
  })

  it("rejects characters other than letters without asking the server", () => {
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("PARTY1")

    expect(screen.getByText(errors["room-code-invalid-characters"])).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("blocks starting once the check after typing finds the code in use", async () => {
    respondWith(200, { code: "PARTY", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount: 0 })
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("PARTY")

    expect(screen.getByText(text.checking)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await screen.findByText(errors["room-code-in-use"])).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
  })

  it("checks right away when Start game is tapped before the check", async () => {
    respondWith(404, { error: "room-not-found" })
    const onSubmit = renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)
    typeRoomCode("PARTY")

    fireEvent.click(startButton())

    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/PARTY")
  })

  it("does not start when the check on Start game finds the code in use", async () => {
    respondWith(200, { code: "PARTY", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount: 0 })
    const onSubmit = renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)
    typeRoomCode("PARTY")

    fireEvent.click(startButton())

    expect(await screen.findByText(errors["room-code-in-use"])).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("starts with a free code, in capitals", async () => {
    respondWith(404, { error: "room-not-found" })
    const onSubmit = renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("party")

    expect(await screen.findByText(text.available)).toBeInTheDocument()
    expect(document.querySelector(".setup-error")).not.toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/PARTY")
    fireEvent.click(startButton())
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ useCustomRoomCode: true, customRoomCode: "PARTY" }),
    ))
    // The check after typing already answered, so Start game didn't ask again.
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("still allows starting when the server is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("PARTY")

    expect(await screen.findByText(text.unreachable)).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
  })

  it("checks only the last code typed", async () => {
    respondWith(404, { error: "room-not-found" })
    renderSetup()
    tick(copy.gameSetup.collectWordsFromPhonesLabel)
    tick(text.label)

    typeRoomCode("PART")
    typeRoomCode("PARTY")

    await screen.findByText(text.available)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example/rooms/PARTY")
  })
})

describe("GameSetupScreen steppers", () => {
  const names = copy.gameSetup.stepperNames

  it("says how many prompts the bowl will hold, and keeps it current", () => {
    renderSetup()
    expect(screen.getByText(copy.gameSetup.bowlTotal(20))).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: copy.stepper.increaseLabel(copy.gameSetup.stepperNames.wordsPerPlayer) }))

    expect(screen.getByText(copy.gameSetup.bowlTotal(24))).toBeInTheDocument()
  })

  it("lists the settings from who plays to how prompts arrive", () => {
    setFlag("phones", true)
    renderSetup()

    const order = [
      copy.gameSetup.totalPlayersLabel,
      copy.gameSetup.numberOfTeamsLabel,
      copy.gameSetup.wordsPerPlayerLabel,
      copy.gameSetup.shuffleTeamOrderLabel,
      copy.gameSetup.timerLabel,
      copy.gameSetup.generateAllWordsLabel,
      copy.gameSetup.collectWordsFromPhonesLabel,
    ]
    const text = document.body.textContent ?? ""
    const positions = order.map((label) => text.indexOf(label))
    expect(positions.every((at) => at >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    // Team names come before prompts per player.
    expect(text.indexOf(copy.gameSetup.wordsPerPlayerLabel)).toBeGreaterThan(
      text.indexOf(copy.gameSetup.setupStatus(4, 4)))
  })

  it("names each stepper button after what it changes", () => {
    renderSetup()

    for (const name of [names.totalPlayers, names.numberOfTeams, names.timer, names.wordsPerPlayer, names.teamPlayers(1)]) {
      expect(screen.getByRole("button", { name: copy.stepper.increaseLabel(name) })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: copy.stepper.decreaseLabel(name) })).toBeInTheDocument()
    }
  })

  it("adds a team with the number of teams stepper", () => {
    renderSetup()

    expect(screen.getByText(copy.gameSetup.numberOfTeamsLabel)).toBeInTheDocument()
    // A third team needs at least 6 players.
    const morePlayers = screen.getByRole("button", { name: copy.stepper.increaseLabel(names.totalPlayers) })
    fireEvent.click(morePlayers)
    fireEvent.click(morePlayers)
    fireEvent.click(screen.getByRole("button", { name: copy.stepper.increaseLabel(names.numberOfTeams) }))

    expect(screen.getByPlaceholderText(copy.gameSetup.teamNamePlaceholder(3))).toBeInTheDocument()
  })
})

// SB-107: names for each team's players, with the players flag.
describe("GameSetupScreen player names", () => {
  const label = copy.gameSetup.playerNames.label
  const nameField = (team: string, player: number) => screen.getByLabelText(label(team, player))

  it("saves a name for each player, keeping blanks for the rest", () => {
    const onSubmit = renderSetup()

    fireEvent.change(nameField("Team 1", 2), { target: { value: "Bo" } })
    fireEvent.click(startButton())

    const submitted = onSubmit.mock.calls[0][0] as GameConfig
    expect(submitted.teams[0].playerNames).toEqual(["", "Bo"])
    expect(submitted.teams[1].playerNames).toBeUndefined()
  })

  it("has a field for each player, numbered through the teams until named", () => {
    renderSetup()

    // Team 1 has players 1-2, Team 2 has 3-4 (SB-115).
    expect(nameField("Team 2", 3)).toHaveAttribute("placeholder", copy.gameplay.playerNumber(3))
    fireEvent.click(screen.getByRole("button", { name: copy.stepper.increaseLabel(copy.gameSetup.stepperNames.totalPlayers) }))
    // 5 players split 3 and 2: Team 2 now has 4-5.
    expect(nameField("Team 1", 3)).toBeInTheDocument()
    expect(nameField("Team 2", 4)).toHaveAttribute("placeholder", copy.gameplay.playerNumber(4))
  })

  it("starts open when names were given before", () => {
    const named = { ...config, teams: [{ ...config.teams[0], playerNames: ["Ana"] }, config.teams[1]] }
    renderWithSound(<GameSetupScreen config={named} onSubmit={vi.fn()} />)

    const [first, second] = document.querySelectorAll("details.player-names")
    expect(first).toHaveAttribute("open")
    expect(second).not.toHaveAttribute("open")
    expect(nameField("Team 1", 1)).toHaveValue("Ana")
  })

  it("isn't offered with the players flag off", () => {
    setFlag("players", false)
    renderSetup()

    expect(screen.queryByText(copy.gameSetup.playerNames.toggle)).not.toBeInTheDocument()
  })
})
