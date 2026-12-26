import { StrictMode } from "react"
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { screen, fireEvent, waitFor } from "@testing-library/react"
import App from "./App.tsx"
import { copy } from "./copy/en.ts"
import type { Team } from "./types.ts"
import {
  SAVE_VERSION,
  saveGame,
  loadGame,
  setPlaying,
  type SavedGame,
} from "./persistence/gameStorage.ts"
import { renderWithSound } from "./test/renderWithSound.tsx"
import { answerQuestion, openQuestion } from "./test/dialog.ts"
import { setFlag } from "./test/flags.ts"
import { loadLobby, saveLobby } from "./persistence/lobbyStorage.ts"

const STORAGE_KEY = "salad-bowl:game"
const teamA: Team = { id: "team-a", name: "Red Team", players: 2 }
const teamB: Team = { id: "team-b", name: "Blue Team", players: 2 }

// A valid mid-game save: round 1, team A has just played (turn advanced to
// team B), team B's turn curtain is up. Used as the default resume fixture.
function buildSavedGame(overrides: Partial<SavedGame> = {}): SavedGame {
  return {
    version: SAVE_VERSION,
    config: {
      totalPlayers: 4,
      teams: [teamA, teamB],
      timerSeconds: 30,
      wordsPerPlayer: 5,
      shuffleTeamOrder: false,
      hideWordsDuringEntry: true,
      generateAllWords: false,
      collectWordsFromPhones: false,
      limitWordsPerPhone: true,
      useCustomRoomCode: false,
      customRoomCode: "",
    },
    teams: [teamA, teamB],
    round: 1,
    turn: 1,
    playerUp: [1, 0],
    bowl: ["Banana"],
    currentWord: "Apple",
    wonWords: { "team-a": ["Apple"], onTurn: ["Apple"] },
    scores: [
      { id: "team-a", name: "Red Team", rounds: [1] },
      { id: "team-b", name: "Blue Team", rounds: [0] },
    ],
    turnEnded: true,
    roundJustEnded: false,
    sourceWords: ["Apple", "Banana", "Cherry"],
    ...overrides,
  }
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }))
}

describe("App's How to play", () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it("offers one way to it on the start screen, and Help in the footer after", () => {
    renderWithSound(<App />)
    expect(screen.getByRole("button", { name: copy.howToPlay.startLink })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.footer.helpLabel })).toBeNull()

    click(copy.start.hostButton)
    expect(screen.getByRole("button", { name: copy.footer.helpLabel })).toBeInTheDocument()
  })
})

describe("App save & resume", () => {
  beforeEach(() => {
    // These name teams only; "players" has its own tests below.
    setFlag("players", false)
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("shows no Resume button when there is no save", () => {
    renderWithSound(<App />)

    expect(screen.queryByRole("button", { name: copy.start.resumeButton })).toBeNull()
    expect(screen.getByRole("button", { name: copy.start.hostButton })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.start.newGameButton })).toBeNull()
  })

  it("offers Resume with a valid save, and resuming shows the right curtain for the right team", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)

    expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    // Play is relabelled so it can't be mistaken for resuming.
    expect(screen.getByRole("button", { name: copy.start.newGameButton })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.start.hostButton })).toBeNull()
    click(copy.start.resumeButton)

    expect(screen.getByRole("heading", { name: copy.gameplay.turnCurtain.turnOverLabel })).toBeInTheDocument()
    expect(screen.getByText(copy.gameplay.turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
  })

  it("hides Resume and removes the entry for an invalid save", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 999, bogus: true }))
    renderWithSound(<App />)

    expect(screen.queryByRole("button", { name: copy.start.resumeButton })).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("keeps the save on quit, so Resume still works after a mid-game quit", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)

    click(copy.start.resumeButton) // mid-game now, on team B's curtain
    click(copy.footer.quitLabel)
    answerQuestion(true)

    // Quitting does not clear the save: Resume is back on the start screen.
    expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    click(copy.start.resumeButton)

    expect(screen.getByText(copy.gameplay.turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
  })

  it("Play with a save, declining the confirm, stays on the start screen with the save intact", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)

    click(copy.start.newGameButton)
    answerQuestion(false, copy.start.replaceSaveConfirm)

    expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.start.newGameButton })).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it("Play with a save, accepted, opens game setup and keeps the old save until the new game starts", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)

    click(copy.start.newGameButton)
    answerQuestion(true, copy.start.replaceSaveConfirm)

    expect(screen.getByRole("heading", { name: copy.gameSetup.title })).toBeInTheDocument()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it("a new game's first checkpoint replaces the old save", () => {
    saveGame(buildSavedGame({ turn: 1 }))
    renderWithSound(<App />)

    click(copy.start.newGameButton)
    answerQuestion(true)
    fireEvent.click(screen.getByRole("checkbox", { name: copy.gameSetup.generateAllWordsLabel }))
    click(copy.gameSetup.startButton)

    // Round 1's intro curtain is up: the fresh game has checkpointed over
    // the old one (which was on turn 1 with a word in play).
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.turn).toBe(0)
    expect(saved.round).toBe(1)
    expect(saved.currentWord).toBeNull()
  })

  it("leaves setup without asking, keeping an older save", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)
    click(copy.start.newGameButton)
    answerQuestion(true) // → game setup

    click(copy.footer.quitLabel)

    expect(openQuestion()).toBeNull()
    expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
  })

  it("starts setup from the defaults when entered from the start screen", () => {
    renderWithSound(<App />)
    click(copy.start.hostButton)
    const shuffle = () => screen.getByLabelText(copy.gameSetup.shuffleTeamOrderLabel)
    expect(shuffle()).toBeChecked() // the default
    fireEvent.click(shuffle())
    click(copy.footer.quitLabel)

    click(copy.start.hostButton)

    expect(shuffle()).toBeChecked()
  })

  // The last round: every prompt won, on the final scores.
  const finishedGame = () => buildSavedGame({
    round: 3,
    bowl: [],
    currentWord: null,
    turnEnded: false,
    roundJustEnded: true,
    scores: [
      { id: "team-a", name: "Red Team", rounds: [1, 1, 1] },
      { id: "team-b", name: "Blue Team", rounds: [0, 1, 0] },
    ],
  })

  it("comes straight back to the final scores after a reload", () => {
    saveGame(finishedGame())
    setPlaying("between") // gameplay marks the final scores like any curtain

    renderWithSound(<App />)

    expect(screen.getByRole("heading", { name: copy.gameplay.scoreboard.title(3) })).toBeInTheDocument()
  })

  it("leaves a finished game without asking, and forgets it", () => {
    saveGame(finishedGame())
    setPlaying("between") // gameplay marks the final scores like any curtain
    renderWithSound(<App />)

    click(copy.footer.quitLabel)

    expect(openQuestion()).toBeNull()
    expect(screen.getByRole("heading", { name: copy.start.title })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.start.resumeButton })).not.toBeInTheDocument()
    expect(loadGame()).toBeNull()
  })

  it("forgets a finished game from its Home button", () => {
    saveGame(finishedGame())
    setPlaying("between") // gameplay marks the final scores like any curtain
    renderWithSound(<App />)

    click(copy.gameplay.scoreboard.button.home)

    expect(screen.getByRole("heading", { name: copy.start.title })).toBeInTheDocument()
    expect(loadGame()).toBeNull()
  })

  it("forgets a finished game for a rematch, keeping its settings", () => {
    saveGame(finishedGame())
    setPlaying("between") // gameplay marks the final scores like any curtain
    renderWithSound(<App />)

    click(copy.gameplay.scoreboard.button.newGame)

    expect(loadGame()).toBeNull()
    // The finished game's teams, not the defaults'.
    expect(screen.getByDisplayValue(teamA.name)).toBeInTheDocument()
  })

  describe("after a reload during a game", () => {
    it("asks before starting an interrupted turn again, and does", () => {
      saveGame(buildSavedGame())
      setPlaying("turn")

      renderWithSound(<App />)
      answerQuestion(true, copy.start.reloadMidTurnConfirm)

      expect(screen.getByText(copy.gameplay.turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
    })

    it("returns to the start screen, with Resume, when declined", () => {
      saveGame(buildSavedGame())
      setPlaying("turn")

      renderWithSound(<App />)
      answerQuestion(false, copy.start.reloadMidTurnConfirm)

      expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    })

    it("treats a visit to the flags page mid-turn as leaving the game, not a reload", () => {
      saveGame(buildSavedGame())
      setPlaying("turn")
      window.history.replaceState(null, "", "?flags")
      try {
        const { unmount } = renderWithSound(<App />)
        expect(openQuestion()).toBeNull()
        unmount()
      } finally {
        window.history.replaceState(null, "", "/")
      }

      // Back from it: the game waits behind Resume, without asking.
      renderWithSound(<App />)
      expect(openQuestion()).toBeNull()
      expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    })

    it("goes straight back between turns, without asking", () => {
      saveGame(buildSavedGame())
      setPlaying("between")

      renderWithSound(<App />)

      expect(openQuestion()).toBeNull()
      expect(screen.getByText(copy.gameplay.turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
    })

    // As if gameplay had marked it 13 hours ago.
    function markPlayingLongAgo(playing: "turn" | "between") {
      localStorage.setItem("salad-bowl:playing", JSON.stringify({ playing, at: Date.now() - 13 * 60 * 60 * 1000 }))
    }

    it("offers Resume, without going back or asking, for a game left long ago", () => {
      saveGame(buildSavedGame())
      markPlayingLongAgo("turn")

      renderWithSound(<App />)

      expect(openQuestion()).toBeNull()
      expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    })

    it("forgets final scores left long ago", () => {
      saveGame(buildSavedGame({
        round: 3,
        bowl: [],
        currentWord: null,
        turnEnded: false,
        roundJustEnded: true,
      }))
      markPlayingLongAgo("between")

      renderWithSound(<App />)

      expect(screen.getByRole("heading", { name: copy.start.title })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: copy.start.resumeButton })).not.toBeInTheDocument()
      expect(loadGame()).toBeNull()
    })

    it("doesn't come back after the game was quit", () => {
      saveGame(buildSavedGame())
      const { unmount } = renderWithSound(<App />)
      click(copy.start.resumeButton)
      click(copy.footer.quitLabel)
      answerQuestion(true)
      unmount()

      renderWithSound(<App />)

      expect(openQuestion()).toBeNull()
      expect(screen.getByRole("button", { name: copy.start.resumeButton })).toBeInTheDocument()
    })
  })

  it("quitting during gameplay promises a resume", () => {
    saveGame(buildSavedGame())
    renderWithSound(<App />)

    click(copy.start.resumeButton)
    click(copy.footer.quitLabel)

    expect(screen.getByRole("alertdialog", { name: copy.footer.quitConfirm })).toBeInTheDocument()
  })

  it("a new game started after a resume begins fresh, not from the old snapshot", () => {
    saveGame(buildSavedGame({ turn: 1, turnEnded: true }))
    renderWithSound(<App />)

    // Resume lands on team B's turn curtain (turn 1).
    click(copy.start.resumeButton)
    expect(screen.getByText(copy.gameplay.turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()

    // Quit, then start a new game (accept the replace-save confirm).
    click(copy.footer.quitLabel)
    answerQuestion(true)
    click(copy.start.newGameButton)
    answerQuestion(true)

    // Setup starts from the defaults: keep the team order, and skip word
    // entry by generating all words, then submit the setup form.
    fireEvent.click(screen.getByRole("checkbox", { name: copy.gameSetup.shuffleTeamOrderLabel }))
    fireEvent.click(screen.getByRole("checkbox", { name: copy.gameSetup.generateAllWordsLabel }))
    click(copy.gameSetup.startButton)

    // The fresh game opens on round 1's intro naming its first team — not
    // team B's turn curtain from the snapshot we just resumed from.
    expect(screen.getByText(copy.gameplay.roundCurtain.roundLabel(1))).toBeInTheDocument()
    expect(screen.getByText(copy.gameplay.roundCurtain.readyPrompt("Team 1"))).toBeInTheDocument()
    expect(screen.queryByText(copy.gameplay.turnCurtain.turnOverLabel)).toBeNull()
  })
})

describe("App rooms", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    vi.stubEnv("VITE_API_URL", "https://api.example")
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    fetchMock.mockReset()
  })

  // StrictMode runs effects twice in development. Creating the room in an
  // effect once made two rooms, so a custom code clashed with itself.
  it("creates exactly one room with a custom code, even in StrictMode", async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(
      url.endsWith("/rooms")
        ? new Response(JSON.stringify({ code: "PARTY", hostToken: "secret" }), { status: 201 })
        : new Response(JSON.stringify({ error: "room-not-found" }), { status: 404 }),
    ))
    renderWithSound(<StrictMode><App /></StrictMode>)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default
    fireEvent.click(screen.getByLabelText(copy.gameSetup.customRoomCode.label))
    fireEvent.change(screen.getByLabelText(copy.gameSetup.customRoomCode.inputLabel), { target: { value: "PARTY" } })
    await screen.findByText(copy.gameSetup.customRoomCode.available)

    click(copy.gameSetup.startButton)

    expect(await screen.findByText("PARTY")).toBeInTheDocument()
    const creates = fetchMock.mock.calls.filter(([url]) => url === "https://api.example/rooms")
    expect(creates).toHaveLength(1)
  })

  describe("setup", () => {
    it("comes back with its settings after a reload", () => {
      const { unmount } = renderWithSound(<App />)
      click(copy.start.hostButton)
      fireEvent.click(screen.getByLabelText(copy.gameSetup.shuffleTeamOrderLabel))
      const shuffled = (screen.getByLabelText(copy.gameSetup.shuffleTeamOrderLabel) as HTMLInputElement).checked
      unmount()

      renderWithSound(<App />)

      expect(screen.getByRole("heading", { name: copy.gameSetup.title })).toBeInTheDocument()
      expect((screen.getByLabelText(copy.gameSetup.shuffleTeamOrderLabel) as HTMLInputElement).checked).toBe(shuffled)
    })

    it("isn't restored once left", () => {
      const { unmount } = renderWithSound(<App />)
      click(copy.start.hostButton)
      click(copy.footer.quitLabel)
      unmount()

      renderWithSound(<App />)

      expect(screen.getByRole("button", { name: copy.start.hostButton })).toBeInTheDocument()
    })
  })

  describe("prompts typed on this device", () => {
    // These are about saving prompts: Done goes straight to the next
    // player, without SB-116's pass screen.
    beforeEach(() => { setFlag("players", false) })

    function startTypingHere() {
      click(copy.start.hostButton)
      fireEvent.click(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel))
      click(copy.gameSetup.startButton)
    }

    function addPrompt(word: string) {
      fireEvent.change(screen.getByRole("textbox", { name: copy.wordEntry.inputLabel }), { target: { value: word } })
      click(copy.wordEntry.addButton)
    }

    function counter() {
      return document.getElementById("word-entry-counter")!.textContent
    }

    it("come back after a reload", () => {
      const { unmount } = renderWithSound(<App />)
      startTypingHere()
      addPrompt("Apple")
      addPrompt("Banana")
      const before = counter()
      unmount()

      renderWithSound(<App />)

      expect(screen.getByRole("heading", { name: copy.wordEntry.title })).toBeInTheDocument()
      expect(screen.getByText("Apple")).toBeInTheDocument()
      expect(screen.getByText("Banana")).toBeInTheDocument()
      expect(counter()).toBe(before)
    })

    it("stay hidden from the next player after a reload", () => {
      const { unmount } = renderWithSound(<App />)
      startTypingHere()
      for (const word of ["Apple", "Banana", "Cherry"]) addPrompt(word)
      click(copy.wordEntry.passButton)
      addPrompt("Fig")
      const before = counter()
      unmount()

      renderWithSound(<App />)

      expect(screen.getByText("Fig")).toBeInTheDocument()
      expect(screen.queryByText("Apple")).not.toBeInTheDocument()
      expect(counter()).toBe(before)
    })

    it("are forgotten once this game is quit", () => {
      const { unmount } = renderWithSound(<App />)
      startTypingHere()
      addPrompt("Apple")
      click(copy.footer.quitLabel)
      answerQuestion(true)
      unmount()

      renderWithSound(<App />)

      expect(screen.getByRole("button", { name: copy.start.hostButton })).toBeInTheDocument()
    })

    it("are forgotten once the game starts", () => {
      const { unmount } = renderWithSound(<App />)
      click(copy.start.hostButton)
      fireEvent.click(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel))
      fireEvent.click(screen.getByLabelText(copy.gameSetup.generateAllWordsLabel))
      fireEvent.click(screen.getByLabelText(copy.gameSetup.hideWordsDuringEntryLabel))
      click(copy.gameSetup.startButton)
      expect(localStorage.getItem("salad-bowl:entry")).not.toBeNull()
      click(copy.wordEntry.startButton)
      unmount()

      expect(localStorage.getItem("salad-bowl:entry")).toBeNull()
    })

    it("aren't saved in a phones game's lobby, where they're on the server", async () => {
      fetchMock.mockImplementation((url: string) => Promise.resolve(
        url.endsWith("/rooms")
          ? new Response(JSON.stringify({ code: "PARTY", hostToken: "secret" }), { status: 201 })
          : new Response(JSON.stringify({ count: 0 })),
      ))
      renderWithSound(<App />)
      click(copy.start.hostButton)
      click(copy.gameSetup.startButton)
      expect(await screen.findByText("PARTY")).toBeInTheDocument()

      expect(localStorage.getItem("salad-bowl:entry")).toBeNull()
    })
  })

  it("opens the guest page from a join link, with no game to quit", async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(new Response(JSON.stringify(
      url.endsWith("/words")
        ? { words: [] }
        : { code: "PARTY", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount: 0 },
    ))))
    window.history.replaceState(null, "", "?room=party")
    try {
      renderWithSound(<App />)

      expect(await screen.findByText(copy.guest.roomLabel("PARTY"))).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: copy.start.hostButton })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: copy.footer.quitLabel })).not.toBeInTheDocument()
    } finally {
      window.history.replaceState(null, "", "/")
    }
  })

  it("opens the flags page at ?flags", () => {
    window.history.replaceState(null, "", "?flags")
    try {
      renderWithSound(<App />)

      expect(screen.getByRole("heading", { name: copy.flags.title })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: copy.start.hostButton })).not.toBeInTheDocument()
    } finally {
      window.history.replaceState(null, "", "/")
    }
  })

  it("opens the start screen from a join link while the phones flag is off", () => {
    setFlag("phones", false)
    window.history.replaceState(null, "", "?room=party")
    try {
      renderWithSound(<App />)

      expect(screen.getByRole("button", { name: copy.start.button })).toBeInTheDocument()
      expect(screen.queryByText(copy.guest.roomLabel("PARTY"))).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: copy.start.joinButton })).not.toBeInTheDocument()
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      window.history.replaceState(null, "", "/")
    }
  })

  it("limits each phone to the prompts per player", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: "ABCD", hostToken: "secret" }), { status: 201 }))
    renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default

    click(copy.gameSetup.startButton)

    expect(await screen.findByText("ABCD")).toBeInTheDocument()
    const [, init] = fetchMock.mock.calls[0]
    // The default game: 4 players with 3 prompts each.
    expect(JSON.parse(init.body)).toEqual({ wordLimit: 12, phoneWordLimit: 3 })
  })

  it("shows the host the lobby while phones add prompts", async () => {
    fetchMock.mockImplementation((url: string) => Promise.resolve(
      url.endsWith("/rooms")
        ? new Response(JSON.stringify({ code: "ABCD", hostToken: "secret" }), { status: 201 })
        : new Response(JSON.stringify({ code: "ABCD", status: "open", wordLimit: 12, phoneWordLimit: 3, wordCount: 3 })),
    ))
    renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default

    click(copy.gameSetup.startButton)

    expect(screen.getByRole("heading", { name: copy.lobby.title })).toBeInTheDocument()
    expect(await screen.findByText(copy.lobby.count(3, 12))).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(copy.wordEntry.placeholder)).not.toBeInTheDocument()
  })

  // Answers like the server: a new room, its count, and its prompts on close.
  function phonesServer(wordCount: number, words: string[]) {
    fetchMock.mockImplementation((url: string) => Promise.resolve(
      url.endsWith("/rooms")
        ? new Response(JSON.stringify({ code: "ABCD", hostToken: "secret" }), { status: 201 })
        : url.endsWith("/close")
          ? new Response(JSON.stringify({ status: "closed", words }))
          : new Response(JSON.stringify({ code: "ABCD", status: "open", wordLimit: 12, phoneWordLimit: 3, wordCount })),
    ))
  }

  async function openLobby(wordCount: number) {
    renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default
    click(copy.gameSetup.startButton)
    await screen.findByText(copy.lobby.count(wordCount, 12))
  }

  it("fills a short bowl with random prompts and starts", async () => {
    phonesServer(3, ["Apple", "Banana", "Cherry"])
    await openLobby(3)

    click(copy.lobby.startAnywayButton)
    answerQuestion(true, copy.lobby.startShortConfirm(3, 12))

    expect(await screen.findByText(copy.gameplay.roundCurtain.roundLabel(1))).toBeInTheDocument()
    click(copy.gameplay.roundCurtain.beginButton)
    // The whole bowl: the phones' 3, and 9 random ones.
    expect(screen.getByText(copy.gameplay.wordsLeft(12))).toBeInTheDocument()
  })

  it("adds prompts on this phone when the host gives up on the room", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    phonesServer(3, [])
    await openLobby(3)
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    click(copy.lobby.startAnywayButton)
    answerQuestion(true)
    await screen.findByRole("alert")
    click(copy.lobby.addHereButton)
    answerQuestion(true, copy.lobby.addHereConfirm)

    expect(screen.getByText(copy.wordEntry.room.givenUp)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
    // The default game hides earlier prompts: player 1 of 4, with 3 each.
    expect(screen.getByText(copy.wordEntry.turnCounter(0, 3, 0, 12))).toBeInTheDocument()
  })

  it("comes back to the lobby after a reload", async () => {
    phonesServer(3, [])
    const first = renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default
    click(copy.gameSetup.startButton)
    await screen.findByText(copy.lobby.count(3, 12))
    expect(loadLobby()?.room).toEqual({ code: "ABCD", hostToken: "secret" })

    first.unmount()
    renderWithSound(<App />)

    expect(screen.getByRole("heading", { name: copy.lobby.title })).toBeInTheDocument()
    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(await screen.findByText(copy.lobby.count(3, 12))).toBeInTheDocument()
    const creates = fetchMock.mock.calls.filter(([url]) => url === "https://api.example/rooms")
    expect(creates).toHaveLength(1)
  })

  it("ignores a saved lobby while the phones flag is off", () => {
    saveLobby({ room: { code: "ABCD", hostToken: "secret" }, config: { ...buildSavedGame().config, collectWordsFromPhones: true } })
    setFlag("phones", false)

    renderWithSound(<App />)

    expect(screen.getByRole("button", { name: copy.start.button })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("forgets the lobby once the game starts", async () => {
    phonesServer(3, ["Apple", "Banana", "Cherry"])
    await openLobby(3)

    click(copy.lobby.startAnywayButton)
    answerQuestion(true)

    await screen.findByText(copy.gameplay.roundCurtain.roundLabel(1))
    // The save is cleared by an effect, just after the curtain shows. On a
    // slow machine, checking once can come before it (SB-88).
    await waitFor(() => expect(loadLobby()).toBeNull())
  })

  it("closes the room and forgets the lobby on Quit", async () => {
    phonesServer(3, [])
    await openLobby(3)

    click(copy.footer.quitLabel)

    // The lobby's own question: no progress, just the room and its prompts.
    answerQuestion(true, copy.lobby.cancelConfirm)
    expect(screen.getByRole("button", { name: copy.start.hostButton })).toBeInTheDocument()
    expect(loadLobby()).toBeNull()
    const closes = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/close"))
    expect(closes).toHaveLength(1)
  })

  it("closes the room on the lobby's Cancel game, like Quit", async () => {
    phonesServer(3, [])
    await openLobby(3)

    click(copy.lobby.cancelButton)

    answerQuestion(true, copy.lobby.cancelConfirm)
    expect(screen.getByRole("button", { name: copy.start.hostButton })).toBeInTheDocument()
    expect(loadLobby()).toBeNull()
    const closes = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/close"))
    expect(closes).toHaveLength(1)
  })

  it("stays in the lobby when Cancel game isn't confirmed", async () => {
    phonesServer(3, [])
    await openLobby(3)

    click(copy.lobby.cancelButton)
    answerQuestion(false, copy.lobby.cancelConfirm)

    expect(screen.getByRole("heading", { name: copy.lobby.title })).toBeInTheDocument()
    expect(loadLobby()).not.toBeNull()
  })

  it("falls back to word entry when the room can't be set up", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default

    click(copy.gameSetup.startButton)

    expect(await screen.findByText(copy.wordEntry.room.failed)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
  })

  it("lets a phone send up to the whole bowl when the limit is off", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: "ABCD", hostToken: "secret" }), { status: 201 }))
    renderWithSound(<App />)
    click(copy.start.hostButton)
    expect(screen.getByLabelText(copy.gameSetup.collectWordsFromPhonesLabel)).toBeChecked() // on by default
    fireEvent.click(screen.getByLabelText(copy.gameSetup.limitWordsPerPhoneLabel(3)))

    click(copy.gameSetup.startButton)

    expect(await screen.findByText("ABCD")).toBeInTheDocument()
    const [, init] = fetchMock.mock.calls[0]
    expect(JSON.parse(init.body)).toEqual({ wordLimit: 12 })
  })
})
