import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { screen, fireEvent, act } from "@testing-library/react"
import GameplayScreen from "./GameplayScreen.tsx"
import Footer from "./Footer.tsx"
import { copy } from "../copy/en.ts"
import type { GameConfig, Round, Team, Word, WordSource } from "../types.ts"
import type { GameplaySnapshot } from "../persistence/gameStorage.ts"
import { isFinished, loadGame, wasPlaying } from "../persistence/gameStorage.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import type { SoundName } from "../sounds.ts"
import { installFakeAudio, unlockAudio, type FakeAudio } from "../test/fakeAudio.ts"
import { forgetLoadedLog, readLog, saveNow, STORAGE_KEY } from "../debug/debugLog.ts"
import { restoreCheckpoint, timeline } from "../debug/report.ts"
import { setFlag } from "../test/flags.ts"

const teamA: Team = { id: "team-a", name: "Red Team", players: 2 }
const teamB: Team = { id: "team-b", name: "Blue Team", players: 2 }

// Fixed word list, unaffected by GameplayScreen's own bowl bookkeeping —
// mirrors LocalWordSource.getWords(), which always returns the same
// stored words regardless of what a round does with them.
function buildSource(words: Word[]): WordSource {
  return {
    maxWords: words.length,
    addWord: () => false,
    removeWord: () => false,
    replaceWord: () => false,
    getWords: () => [...words],
    count: () => words.length,
  }
}

function buildConfig(timerSeconds: number): GameConfig {
  return {
    totalPlayers: 4,
    teams: [teamA, teamB],
    timerSeconds,
    wordsPerPlayer: 5,
    shuffleTeamOrder: false,
    hideWordsDuringEntry: false,
    generateAllWords: false,
    collectWordsFromPhones: false,
    limitWordsPerPhone: true,
    useCustomRoomCode: false,
    customRoomCode: "",
  }
}

const { turnCurtain, roundCurtain, gotItButton } = copy.gameplay

// A resumable mid-game state. Mirrors what GameplayScreen would hold at a
// curtain — the tests below only override the few fields that differ.
function buildSnapshot(overrides: Partial<GameplaySnapshot> = {}): GameplaySnapshot {
  return {
    teams: [teamA, teamB],
    round: 1,
    turn: 0,
    playerUp: [0, 0],
    bowl: ["Banana", "Cherry"],
    currentWord: "Apple",
    wonWords: {},
    scores: [
      { id: "team-a", name: "Red Team", rounds: [] },
      { id: "team-b", name: "Blue Team", rounds: [] },
    ],
    turnEnded: false,
    roundJustEnded: false,
    ...overrides,
  }
}

function beginRound() {
  fireEvent.click(screen.getByRole("button", { name: roundCurtain.beginButton }))
}

function winCurrentWord() {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(gotItButton) }))
}

// The turn curtain's button takes two presses, and ignores any in its first
// half second (see TurnCurtain), so these press it twice, a second later.
function pressCurtainButton(name: string) {
  const button = screen.getByRole("button", { name })
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000)
  fireEvent.click(button)
  fireEvent.click(button)
  now.mockRestore()
}

function closeRoundEndCurtain() {
  pressCurtainButton(turnCurtain.goButton(true))
}

function continueScoreboard() {
  fireEvent.click(screen.getByRole("button", { name: copy.gameplay.scoreboard.button.continue }))
}

// Records which sounds play, by name (see src/test/fakeAudio.ts).
let audio: FakeAudio

function plays(name: SoundName): number {
  return audio.plays(name)
}

describe("GameplayScreen", () => {
  beforeEach(() => {
    // These name teams only; "players" has its own tests below.
    setFlag("players", false)
    vi.useFakeTimers()
    // pickWord/switchWord draw via Math.random — pinning it to 0 always
    // selects the first word in the bowl, making every draw deterministic.
    vi.spyOn(Math, "random").mockReturnValue(0)
    audio = installFakeAudio()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("holds the turn timer while How to play is open", () => {
    renderWithSound(<>
      <GameplayScreen config={buildConfig(30)} source={buildSource(["Apple", "Banana"])} onNewGame={vi.fn()} />
      <Footer showLogo={true} onQuit={vi.fn()} />
    </>)
    beginRound()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByLabelText(copy.gameplay.timeRemainingLabel("0:29"))).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: copy.footer.helpLabel }))
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.getByLabelText(copy.gameplay.timeRemainingLabel("0:29"))).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: copy.howToPlay.closeButton }))
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByLabelText(copy.gameplay.timeRemainingLabel("0:28"))).toBeInTheDocument()
  })

  it("shows RoundIntroCurtain for round 1 while the bowl is full and untouched", () => {
    const source = buildSource(["Apple", "Banana"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    expect(screen.getByText(roundCurtain.roundLabel(1))).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: copy.gameplay.round[1].label })).toBeInTheDocument()
    expect(screen.getByText(roundCurtain.readyPrompt(teamA.name))).toBeInTheDocument()
  })

  it("starting the round via onBegin shows TurnScreen with a word in play", () => {
    const source = buildSource(["Apple", "Banana"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    beginRound()

    expect(screen.getByText(copy.gameplay.turnIndicator(teamA.name))).toBeInTheDocument()
    expect(screen.getByText("Apple")).toBeInTheDocument()
    // 'Banana' remains in the bowl, plus 'Apple' currently in play
    expect(screen.getByText(copy.gameplay.wordsLeft(2))).toBeInTheDocument()
  })

  it("shows TurnCurtain naming the next team when the turn timer expires mid-round", () => {
    const source = buildSource(["Apple", "Banana"])
    renderWithSound(<GameplayScreen
      config={buildConfig(3)}
      source={source}
      onNewGame={vi.fn()}
    />)

    beginRound()
    act(() => { vi.advanceTimersByTime(3000) })

    expect(screen.getByRole("heading", { name: turnCurtain.turnOverLabel })).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent(turnCurtain.resultLabel(0))
    expect(screen.getByText(turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
    expect(screen.getByRole("button", { name: turnCurtain.goButton(false) })).toBeInTheDocument()
  })

  it("winning the last word ends the round and shows the round-summary TurnCurtain", () => {
    const source = buildSource(["Apple"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    beginRound()
    winCurrentWord()

    expect(screen.getByRole("heading", { name: turnCurtain.roundOverLabel(1) })).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent(turnCurtain.resultLabel(1))
    expect(screen.getByRole("button", { name: turnCurtain.goButton(true) })).toBeInTheDocument()
  })

  it("closing the round-summary curtain shows the scoreboard with mid-game content", () => {
    const source = buildSource(["Apple"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    beginRound()
    winCurrentWord()
    closeRoundEndCurtain()

    expect(screen.getByRole("heading", { name: copy.gameplay.scoreboard.title(1) })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.gameplay.scoreboard.button.continue })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: teamA.name })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: teamB.name })).toBeInTheDocument()
  })

  it("shows final scores and a replay button after round 3", () => {
    const source = buildSource(["Apple"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    // Play through all three rounds: begin, win the only word (ends the
    // round), close the summary curtain, continue past the scoreboard.
    for (let round = 1; round <= 3; round++) {
      beginRound()
      winCurrentWord()
      closeRoundEndCurtain()

      if (round < 3) {
        continueScoreboard()
      }
    }

    expect(screen.getByRole("heading", { name: copy.gameplay.scoreboard.title(3) })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.gameplay.scoreboard.button.newGame })).toBeInTheDocument()

  })

  it("labels each round-ending TurnCurtain with the round that just finished", () => {
    const source = buildSource(["Apple"])
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={source}
      onNewGame={vi.fn()}
    />)

    for (let round = 1; round <= 3; round++) {
      beginRound()
      winCurrentWord()

      expect(
        screen.getByRole("heading", { name: turnCurtain.roundOverLabel(round as Round) })
      ).toBeInTheDocument()

      closeRoundEndCurtain()
      if (round < 3) continueScoreboard()
    }
  })

  describe("resume from a snapshot", () => {
    it("shows the turn-recap curtain naming the next team, and Go starts that turn with the saved word", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple", "Banana", "Cherry"])}
        onNewGame={vi.fn()}
        initialState={buildSnapshot({ turn: 1, turnEnded: true, currentWord: "Apple" })}
      />)

      expect(screen.getByRole("heading", { name: turnCurtain.turnOverLabel })).toBeInTheDocument()
      expect(screen.getByText(turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()

      pressCurtainButton(turnCurtain.goButton(false))

      expect(screen.getByText(copy.gameplay.turnIndicator(teamB.name))).toBeInTheDocument()
      expect(screen.getByText("Apple")).toBeInTheDocument()
    })

    it("shows the round-end recap curtain for the round that just finished", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple", "Banana", "Cherry"])}
        onNewGame={vi.fn()}
        initialState={buildSnapshot({
          round: 2,
          turn: 0,
          turnEnded: true,
          roundJustEnded: true,
          currentWord: null,
          bowl: ["Banana", "Cherry"],
        })}
      />)

      // roundJustEnded means round-1 just ended, so the curtain names round 1
      // (GameplayScreen renders round - 1 for a non-final round recap).
      expect(screen.getByRole("heading", { name: turnCurtain.roundOverLabel(1) })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: turnCurtain.goButton(true) })).toBeInTheDocument()
    })

    it("shows the round-intro curtain naming the team that goes first, and Begin deals a word", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple", "Banana", "Cherry"])}
        onNewGame={vi.fn()}
        initialState={buildSnapshot({
          round: 1,
          turn: 0,
          currentWord: null,
          bowl: ["Apple", "Banana", "Cherry"],
        })}
      />)

      expect(screen.getByText(roundCurtain.roundLabel(1))).toBeInTheDocument()
      expect(screen.getByText(roundCurtain.readyPrompt(teamA.name))).toBeInTheDocument()

      beginRound()

      expect(screen.getByText(copy.gameplay.turnIndicator(teamA.name))).toBeInTheDocument()
      // startRound draws from the source (not the snapshot bowl); with
      // Math.random pinned to 0 that's the source's first word.
      expect(screen.getByText("Apple")).toBeInTheDocument()
    })
  })

  it("keeps the turn timer stopped while a resumed curtain is up (no skipped player)", async () => {
    // The resume shape that used to start the countdown behind the curtain:
    // a word already in play *and* the curtain up.
    renderWithSound(<GameplayScreen
      config={buildConfig(3)} // timerSeconds = 3
      source={buildSource(["Apple", "Banana", "Cherry"])}
      onNewGame={vi.fn()}
      initialState={buildSnapshot({ turn: 1, turnEnded: true, currentWord: "Apple" })}
    />)

    await unlockAudio()

    // Several full turn periods. Without the !turnEnded guard this runs the
    // clock to zero, fires the buzzer, and hands the turn to team A.
    act(() => { vi.advanceTimersByTime(3 * 1000 * 5) })

    // Still the same curtain, still naming team B, and nothing sounded.
    expect(screen.getByRole("heading", { name: turnCurtain.turnOverLabel })).toBeInTheDocument()
    expect(screen.getByText(turnCurtain.readyPrompt(teamB.name))).toBeInTheDocument()
    expect(plays("buzzer")).toBe(0)
    expect(plays("tick")).toBe(0)
  })

  // Debug mode (src/debug/): enough recorded to replay a game.
  describe("debug log", () => {
    beforeEach(() => {
      localStorage.clear()
      forgetLoadedLog()
    })

    // Team A wins Apple and skips Banana, then time runs out on Cherry.
    function playATurn() {
      renderWithSound(<GameplayScreen
        config={buildConfig(3)}
        source={buildSource(["Apple", "Banana", "Cherry"])}
        onNewGame={vi.fn()}
      />)
      beginRound()
      winCurrentWord()
      fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.gameplay.skipButton) }))
      act(() => { vi.advanceTimersByTime(3 * 1000) })
    }

    it("records the game's start, each prompt, what happened to it, and each checkpoint", () => {
      playATurn()

      const log = readLog()
      expect(log.map((entry) => entry.type)).toEqual([
        "game-start", "checkpoint",
        "round-start", "prompt", "input", "win", "prompt", "input", "skip", "prompt",
        "expiry", "prompt", "checkpoint",
      ])
      expect(log[0]).toMatchObject({ resumed: false, bowl: ["Apple", "Banana", "Cherry"] })
      expect(log.find((entry) => entry.type === "win")).toMatchObject({ word: "Apple", team: "Red Team", round: 1, timeLeft: 3 })
      expect(log.find((entry) => entry.type === "input")).toMatchObject({ action: "win", via: "button" })
      expect(log.find((entry) => entry.type === "skip")).toMatchObject({ word: "Banana", team: "Red Team" })
      expect(log.find((entry) => entry.type === "expiry")).toMatchObject({ word: "Cherry", team: "Red Team" })
      expect(timeline(log).join("\n")).toContain("Red Team Got it: APPLE")
    })

    it("can put a checkpoint back exactly as it was saved", () => {
      playATurn()
      const checkpoint = readLog().findLast((entry) => entry.type === "checkpoint")!
      const saved = JSON.stringify(loadGame())
      localStorage.clear()

      expect(restoreCheckpoint(readLog(), checkpoint.n)).toBe(true)

      expect(JSON.stringify(loadGame())).toBe(saved)
    })

    it("records nothing, and plays the same, without the debug flag", () => {
      setFlag("debug", false)
      playATurn()
      saveNow()

      expect(readLog()).toEqual([])
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
      expect(loadGame()?.wonWords["team-a"]).toEqual(["Apple"])
    })
  })

  describe("save checkpoints", () => {
    beforeEach(() => {
      localStorage.clear()
    })

    function renderGame() {
      renderWithSound(<GameplayScreen
        config={buildConfig(3)}
        source={buildSource(["Apple", "Banana", "Cherry"])}
        onNewGame={vi.fn()}
      />)
    }

    it("writes a save once round 1’s intro curtain shows", () => {
      renderGame()

      const saved = loadGame()
      expect(saved).not.toBeNull()
      expect(saved?.turn).toBe(0)
      expect(saved?.currentWord).toBeNull()
      expect(saved?.bowl).toEqual(["Apple", "Banana", "Cherry"])
      expect(saved?.sourceWords).toEqual(["Apple", "Banana", "Cherry"])
      expect(saved?.turnEnded).toBe(false)
    })

    it("after a turn expiry, the save reflects the next team and the words from before that turn", () => {
      renderGame()
      beginRound()
      winCurrentWord() // team A wins Apple, then it's on Banana
      act(() => { vi.advanceTimersByTime(3 * 1000) }) // expiry → curtain for team B

      const saved = loadGame()
      expect(saved?.turn).toBe(1) // team B is up next
      expect(saved?.turnEnded).toBe(true)
      expect(saved?.wonWords["team-a"]).toContain("Apple")
      expect(saved?.currentWord).not.toBeNull()
    })

    it("tapping Go does not change the save", () => {
      renderGame()
      beginRound()
      act(() => { vi.advanceTimersByTime(3 * 1000) })
      const before = JSON.stringify(loadGame())

      pressCurtainButton(turnCurtain.goButton(false))

      expect(JSON.stringify(loadGame())).toBe(before)
    })

    it("winning a word mid-turn does not change the save", () => {
      renderGame()
      beginRound()
      act(() => { vi.advanceTimersByTime(3 * 1000) })
      const before = JSON.stringify(loadGame())

      // Dismiss the curtain, then win a word in the fresh turn.
      pressCurtainButton(turnCurtain.goButton(false))
      winCurrentWord()

      expect(JSON.stringify(loadGame())).toBe(before)
    })

    it("saves the scoreboard between rounds, so a reload comes back to it", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple"])}
        onNewGame={vi.fn()}
      />)

      beginRound()
      winCurrentWord()
      closeRoundEndCurtain()

      const saved = loadGame()!
      expect(saved.turnEnded).toBe(false)
      expect(saved.roundJustEnded).toBe(true)
      expect(saved.round).toBe(2)
    })

    it("records whether a turn is in play, for a reload to know", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple"])}
        onNewGame={vi.fn()}
      />)
      expect(wasPlaying()).toBe("between") // the round curtain

      beginRound()
      expect(wasPlaying()).toBe("turn")

      winCurrentWord()
      expect(wasPlaying()).toBe("between") // the round's recap
    })

    // App clears it once the final scores are left.
    it("saves the final scores, so a reload comes back to them", () => {
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={buildSource(["Apple"])}
        onNewGame={vi.fn()}
      />)

      for (let round = 1; round <= 3; round++) {
        beginRound()
        winCurrentWord()
        closeRoundEndCurtain()
        if (round < 3) continueScoreboard()
      }

      const saved = loadGame()!
      expect(isFinished(saved)).toBe(true)
      expect(saved.turnEnded).toBe(false) // past the recap, on the scores
      expect(saved.roundJustEnded).toBe(true)
    })
  })

  describe("sound effects", () => {
    it("ticks at the start of a turn (t=0), then once per second", async () => {
      const source = buildSource(["Apple", "Banana"])
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={source}
        onNewGame={vi.fn()}
      />)

      await unlockAudio()

      beginRound()
      expect(plays("tick")).toBe(1) // the t=0 start-of-turn beat

      act(() => { vi.advanceTimersByTime(1000) })
      expect(plays("tick")).toBe(2)

      act(() => { vi.advanceTimersByTime(1000) })
      expect(plays("tick")).toBe(3)
    })

    it("ticks twice a second in a turn's last 10 seconds", async () => {
      const source = buildSource(["Apple", "Banana"])
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={source}
        onNewGame={vi.fn()}
      />)
      await unlockAudio()

      beginRound()
      for (let s = 0; s < 19; s++) act(() => { vi.advanceTimersByTime(1000) }) // 11 s left
      expect(plays("tick")).toBe(20) // the start beat, then once a second

      act(() => { vi.advanceTimersByTime(1000) }) // 10 s left
      expect(plays("tick")).toBe(21)
      act(() => { vi.advanceTimersByTime(500) })
      expect(plays("tick")).toBe(22) // the half-second tick

      act(() => { vi.advanceTimersByTime(500) }) // 9 s left
      expect(plays("tick")).toBe(23)
    })

    it("ticks twice a second only in the last third of a short turn", async () => {
      const source = buildSource(["Apple", "Banana"])
      renderWithSound(<GameplayScreen
        config={buildConfig(15)}
        source={source}
        onNewGame={vi.fn()}
      />)
      await unlockAudio()

      beginRound()
      for (let s = 0; s < 9; s++) act(() => { vi.advanceTimersByTime(1000) }) // 6 s left
      act(() => { vi.advanceTimersByTime(500) })
      expect(plays("tick")).toBe(10) // no half tick yet

      act(() => { vi.advanceTimersByTime(500) }) // 5 s left
      act(() => { vi.advanceTimersByTime(500) })
      expect(plays("tick")).toBe(12)
    })

    it("stops the half-second tick when the turn ends", async () => {
      const source = buildSource(["Apple"])
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={source}
        onNewGame={vi.fn()}
      />)
      await unlockAudio()

      beginRound()
      for (let s = 0; s < 20; s++) act(() => { vi.advanceTimersByTime(1000) }) // 10 s left: a half tick is due
      const ticks = plays("tick")
      winCurrentWord() // the only word: the round ends
      act(() => { vi.advanceTimersByTime(500) })
      expect(plays("tick")).toBe(ticks)
    })

    it("plays the round sting as the last card is won, not when the scoreboard shows", async () => {
      const source = buildSource(["Apple"])
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={source}
        onNewGame={vi.fn()}
      />)
      await unlockAudio()

      beginRound()
      winCurrentWord() // the only word — the round ends on this win

      expect(plays("win")).toBe(1)
      expect(plays("round")).toBe(1) // the moment of the win

      closeRoundEndCurtain() // scoreboard appears
      expect(plays("round")).toBe(1) // ...and not repeated there
    })

    it("stings every round on its last card (the final one too), with the verdict only once the final scoreboard appears", async () => {
      const source = buildSource(["Apple"])
      renderWithSound(<GameplayScreen
        config={buildConfig(30)}
        source={source}
        onNewGame={vi.fn()}
      />)
      await unlockAudio()

      for (let round = 1; round <= 3; round++) {
        beginRound()
        winCurrentWord()

        // Every round ends with the sting the moment its last card is won —
        // round 3 included, so the player hears the same cue they've been
        // taught to expect at the end of a round.
        expect(plays("round")).toBe(round)
        // ...but the game's verdict waits for the scoreboard, even after
        // the very last card.
        expect(plays("celebration")).toBe(0)
        expect(plays("tie")).toBe(0)

        closeRoundEndCurtain()
        if (round < 3) continueScoreboard()
      }

      // Team A plays first in rounds 1 and 3, so it takes the game — the
      // final scoreboard, the moment it appears, gets the celebration,
      // not a tie. The sting was not repeated there.
      expect(plays("celebration")).toBe(1)
      expect(plays("tie")).toBe(0)
      expect(plays("round")).toBe(3)
    })
  })
})


// SB-72: with the players flag, the curtains and the turn name whose turn
// it is, by number within the team.
describe("GameplayScreen players", () => {
  beforeEach(() => {
    setFlag("players", true)
    vi.useFakeTimers()
    vi.spyOn(Math, "random").mockReturnValue(0)
    audio = installFakeAudio()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // Lets the turn run out, then reads who the curtain calls up next.
  function nextUp(): string {
    act(() => { vi.advanceTimersByTime(3000) })
    const prompt = screen.getByText(/ready\?$/).textContent ?? ""
    pressCurtainButton(turnCurtain.goButton(false))
    return prompt
  }

  it("takes turns by team, and by player within each team, wrapping round", () => {
    // Red Team has players 1-3 and Blue Team 4-5 (SB-115): R1 B4 R2 B5 R3 B4 R1.
    const config = { ...buildConfig(3), teams: [{ ...teamA, players: 3 }, teamB], totalPlayers: 5 }
    renderWithSound(<GameplayScreen config={config} source={buildSource(["Apple", "Banana"])} onNewGame={vi.fn()} />)

    expect(screen.getByText(roundCurtain.readyPrompt(teamA.name, copy.gameplay.playerNumber(1)))).toBeInTheDocument()
    beginRound()
    expect(screen.getByText(copy.gameplay.turnIndicator(teamA.name, copy.gameplay.playerNumber(1)))).toBeInTheDocument()

    expect([nextUp(), nextUp(), nextUp(), nextUp(), nextUp(), nextUp()]).toEqual([
      turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(4)),
      turnCurtain.readyPrompt(teamA.name, copy.gameplay.playerNumber(2)),
      turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(5)),
      turnCurtain.readyPrompt(teamA.name, copy.gameplay.playerNumber(3)),
      turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(4)),
      turnCurtain.readyPrompt(teamA.name, copy.gameplay.playerNumber(1)),
    ])
  })

  it("names players the host named, and numbers the rest", () => {
    // Red Team: Ana, (blank), Cy. Blue Team: no names.
    const red = { ...teamA, players: 3, playerNames: ["Ana", " ", "Cy"] }
    const config = { ...buildConfig(3), teams: [red, teamB], totalPlayers: 5 }
    renderWithSound(<GameplayScreen config={config} source={buildSource(["Apple", "Banana"])} onNewGame={vi.fn()} />)

    expect(screen.getByText(roundCurtain.readyPrompt(teamA.name, "Ana"))).toBeInTheDocument()
    beginRound()
    expect(screen.getByText(copy.gameplay.turnIndicator(teamA.name, "Ana"))).toBeInTheDocument()

    expect([nextUp(), nextUp(), nextUp(), nextUp()]).toEqual([
      turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(4)),
      turnCurtain.readyPrompt(teamA.name, copy.gameplay.playerNumber(2)),
      turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(5)),
      turnCurtain.readyPrompt(teamA.name, "Cy"),
    ])
  })

  it("carries on from a saved game's players", () => {
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={buildSource(["Apple", "Banana", "Cherry"])}
      onNewGame={vi.fn()}
      initialState={buildSnapshot({ turn: 1, playerUp: [1, 1], turnEnded: true, currentWord: "Apple" })}
    />)

    // Blue Team's second player: Red Team has 1-2, so Blue Team 3-4.
    expect(screen.getByText(turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(4)))).toBeInTheDocument()
  })

  it("numbers players in setup's team order, whichever team plays first", () => {
    // Blue Team was drawn to go first, but Red Team is first in setup.
    renderWithSound(<GameplayScreen
      config={buildConfig(30)}
      source={buildSource(["Apple", "Banana", "Cherry"])}
      onNewGame={vi.fn()}
      initialState={buildSnapshot({ teams: [teamB, teamA], turnEnded: true, currentWord: "Apple" })}
    />)

    // Blue Team's first player is Player 3, after Red Team's 1-2.
    expect(screen.getByText(turnCurtain.readyPrompt(teamB.name, copy.gameplay.playerNumber(3)))).toBeInTheDocument()
  })
})
