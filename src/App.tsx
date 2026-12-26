import { useEffect, useEffectEvent, useRef, useState } from "react"
import StartScreen from "./components/StartScreen.tsx"
import WordEntryScreen from "./components/WordEntryScreen.tsx"
import GameSetupScreen from "./components/GameSetupScreen.tsx"
import GameplayScreen from "./components/GameplayScreen.tsx"
import Footer from "./components/Footer.tsx"
import GuestScreen from "./components/GuestScreen.tsx"
import LobbyScreen from "./components/LobbyScreen.tsx"
import { playersWithoutDevice } from "./rooms/devices.ts"
import { LocalWordSource } from "./wordSources/LocalWordSource.ts"
import { copy } from "./copy/en.ts"
import type {
  ScreenId,
  GameConfig,
  WordSource,
  Word,
} from "./types.ts"
import {
  loadGame,
  isFinished,
  setPlaying,
  wasPlaying,
  clearGame,
  type SavedGame,
  type GameplaySnapshot,
} from "./persistence/gameStorage.ts"
import { fillWithGeneratedWords } from "./words/generateWord.ts"
import { useSoundEffects } from "./hooks/useSoundEffects.tsx"
import { useConfirm } from "./hooks/useConfirm.tsx"
import { useRoom, type RoomState } from "./hooks/useRoom.ts"
import { cameFromStart, roomCodeFromUrl, startUrl } from "./rooms/joinUrl.ts"
import { closeRoom } from "./rooms/roomsApi.ts"
import { clearLobby, loadLobby, saveLobby } from "./persistence/lobbyStorage.ts"
import { clearEntry, loadEntry, saveEntry, type SavedEntry } from "./persistence/entryStorage.ts"
import { clearSetup, loadSetup, saveSetup } from "./persistence/setupStorage.ts"
import { flags, isFlagsPage } from "./flags.ts"
import { startAbGame } from "./abTest.ts"
import FlagsScreen from "./components/FlagsScreen.tsx"
import { record } from "./debug/debugLog.ts"

type ScreenProps = {
  source: WordSource
  room: RoomState
  config: GameConfig
  onCommitConfig: (newConfig: GameConfig) => void
  // Setup's settings as they're edited, so leaving setup keeps them.
  onEditConfig: (newConfig: GameConfig) => void
  // The plain new-game route (the scoreboard's "New game").
  onNewGame: () => void
  // The final scores' Home button: the game is over, so no confirm.
  onGoHome: () => void
  // The start-screen Play button: confirms first if a save is present.
  onPlay: () => void
  // Present only when there's a save to resume from.
  onResume?: () => void
  onSubmitWords: () => void
  // Prompt entry on this device, after each change, to save it.
  onEntryChange: (words: Word[], turnWords: Word[]) => void
  // The current player's prompts from before a reload; empty otherwise.
  restoredTurnWords: Word[]
  onStartFromPhones: (words: string[]) => void
  onAddWordsHere: () => void
  // Leaves the game from a button on the screen: the footer's Quit.
  onQuit: () => void
  // The snapshot a resumed gameplay screen should start from, or undefined
  // for a fresh game.
  initialState?: GameplaySnapshot
}

function renderScreen(screenId: ScreenId,
  {
    source,
    room,
    config,
    onCommitConfig,
    onEditConfig,
    onNewGame,
    onGoHome,
    onPlay,
    onResume,
    onSubmitWords,
    onEntryChange,
    restoredTurnWords,
    onStartFromPhones,
    onAddWordsHere,
    onQuit,
    initialState,
  }: ScreenProps) {
  switch (screenId) {
    case "start":
      return <StartScreen onStart={onPlay} onResume={onResume} canJoin={flags.phones} />
    case "game-setup":
      return <GameSetupScreen
        config={config}
        onSubmit={onCommitConfig}
        onChange={onEditConfig}
        defaults={defaultGameConfig} />
    case "word-entry":
      // Collecting from phones: the host waits in the lobby. If the room
      // couldn't be set up, word entry on this phone is the fallback.
      if (room.status === "creating" || room.status === "ready") {
        return <LobbyScreen
          room={room}
          onStart={onStartFromPhones}
          onAddHere={onAddWordsHere}
          withoutDevice={{ players: playersWithoutDevice(config), limited: config.limitWordsPerPhone }}
          onCancel={onQuit} />
      }
      return <WordEntryScreen
        config={config}
        source={source}
        room={room}
        onSubmitWords={onSubmitWords}
        onChange={onEntryChange}
        initialTurnWords={restoredTurnWords} />
    case "gameplay":
      return <GameplayScreen
        config={config}
        source={source}
        onNewGame={onNewGame}
        onHome={onGoHome}
        initialState={initialState} />
  }
}

const defaultGameConfig: GameConfig = {
  totalPlayers: 4,
  teams: [
    { id: "team-1", name: "Team 1", players: 2 },
    { id: "team-2", name: "Team 2", players: 2 },
  ],
  timerSeconds: 60,
  wordsPerPlayer: 3,
  shuffleTeamOrder: true,
  hideWordsDuringEntry: true,
  generateAllWords: false,
  collectWordsFromPhones: true,
  limitWordsPerPhone: true,
  useCustomRoomCode: false,
  customRoomCode: "",
}

// A saved game, rebuilt into a word source and the snapshot gameplay starts
// from. A word that no longer passes LocalWordSource's checks means the save
// is inconsistent: it's dropped rather than resumed as a corrupt game.
function rebuildGame(saved: SavedGame): { source: LocalWordSource, snapshot: GameplaySnapshot } | null {
  const source = new LocalWordSource(saved.config.totalPlayers * saved.config.wordsPerPlayer)
  if (!saved.sourceWords.every((word) => source.addWord(word))) {
    clearGame()
    return null
  }
  const snapshot: GameplaySnapshot = {
    teams: saved.teams,
    round: saved.round,
    turn: saved.turn,
    playerUp: saved.playerUp,
    bowl: saved.bowl,
    currentWord: saved.currentWord,
    wonWords: saved.wonWords,
    scores: saved.scores,
    turnEnded: saved.turnEnded,
    roundJustEnded: saved.roundJustEnded,
  }
  return { source, snapshot }
}

// A reload between turns (a curtain, the scoreboard, or the final scores)
// goes straight back: the save is exactly that screen. A game that was quit,
// or one interrupted mid-turn, waits on the start screen instead.
function restoreGameBetweenTurns() {
  const saved = loadGame()
  if (!saved) return null
  if (wasPlaying() !== "between") {
    // Final scores left days ago: nothing else shows them, so they go. (An
    // unfinished game stays, for Resume.)
    if (isFinished(saved)) clearGame()
    return null
  }
  const rebuilt = rebuildGame(saved)
  return rebuilt && { config: saved.config, ...rebuilt }
}

// Saved prompt entry, rebuilt into a word source. A prompt the source turns
// down means the save doesn't fit its config: drop it rather than fix it.
function restoreEntry(): { entry: SavedEntry, source: LocalWordSource } | null {
  const entry = loadEntry()
  if (!entry) return null
  const source = new LocalWordSource(entry.config.totalPlayers * entry.config.wordsPerPlayer)
  if (!entry.words.every((word) => source.addWord(word))) {
    clearEntry()
    return null
  }
  return { entry, source }
}

function Game() {
  const { play } = useSoundEffects()
  const { ask } = useConfirm()
  // A lobby from before a reload: the host goes straight back to it.
  const [restoredLobby] = useState(() => flags.phones ? loadLobby() : null)
  // Or prompts typed on this device before a reload: back to typing them.
  const [restoredEntry] = useState(() => restoredLobby ? null : restoreEntry())
  // Or settings from setup before a reload: back to setup with them.
  const [restoredSetup] = useState(() => restoredLobby || restoredEntry ? null : loadSetup())
  // Or a game that was between turns, or just finished.
  const [restoredFinal] = useState(() => restoredLobby || restoredEntry || restoredSetup ? null : restoreGameBetweenTurns())
  const [activeScreen, setActiveScreen] = useState<ScreenId>(
    restoredLobby || restoredEntry ? "word-entry"
      : restoredSetup ? "game-setup"
        : restoredFinal ? "gameplay"
          : "start")
  const [gameConfig, setGameConfig] = useState<GameConfig>(
    restoredLobby?.config ?? restoredEntry?.entry.config ?? restoredSetup ?? restoredFinal?.config ?? defaultGameConfig)
  const [source, setSource] = useState(() =>
    restoredEntry?.source ?? restoredFinal?.source ??
    new LocalWordSource(gameConfig.totalPlayers * gameConfig.wordsPerPlayer))
  // Only for the prompt entry a reload came back to: a new game starts empty.
  const [restoredTurnWords, setRestoredTurnWords] = useState<Word[]>(restoredEntry?.entry.turnWords ?? [])
  // The single save slot, re-read each time we land on the start screen: the
  // gameplay screen writes newer checkpoints than whatever we cached, so a
  // stale copy would let the Resume button offer an outdated game. Drives
  // whether StartScreen offers Resume at all.
  const [savedGame, setSavedGame] = useState<SavedGame | null>(() => loadGame())
  // Snapshot a freshly-mounted GameplayScreen should start from on a resume;
  // cleared to undefined on every non-resume route into gameplay so a new
  // game never begins from an old snapshot.
  const [resumeState, setResumeState] = useState<GameplaySnapshot | undefined>(restoredFinal?.snapshot)
  // A turn was in play when the page reloaded (or closed): its progress is
  // gone, so ask before starting it again.
  const [reloadedMidTurn] = useState(() => {
    if (restoredLobby || restoredEntry || restoredSetup || restoredFinal || wasPlaying() !== "turn") return false
    const saved = loadGame()
    return saved !== null && !isFinished(saved)
  })
  // The room phones add prompts to, when the host asked for one.
  const { room, openRoom, clearRoom, giveUpRoom } = useRoom(restoredLobby?.room)
  const started = (activeScreen !== "start")
  // Set when a guest opened the host's join link: this phone adds prompts
  // to that room instead of running a game.
  // With the phones flag off, a join link opens the start screen.
  const [joinCode] = useState(() => flags.phones ? roomCodeFromUrl() : null)

  // Keeps the lobby saved while it shows, so a reload comes back to it.
  // Starting, quitting, or giving up on the room leaves the lobby, and the
  // save goes with it.
  const inLobby = activeScreen === "word-entry" && room.status === "ready"
  useEffect(function saveLobbyWhileItShows() {
    if (inLobby) saveLobby({ room: room.room, config: gameConfig })
    else clearLobby()
  }, [inLobby, room, gameConfig])

  // Debug mode (src/debug/): what a reload came back to, then each screen.
  useEffect(function recordWhatLoaded() {
    record("loaded", {
      restored: restoredLobby ? "lobby" : restoredEntry ? "prompt entry" : restoredSetup ? "setup"
        : restoredFinal ? "game, between turns" : reloadedMidTurn ? "nothing, reloaded mid-turn" : "nothing",
      joinCode,
    })
  }, [restoredLobby, restoredEntry, restoredSetup, restoredFinal, reloadedMidTurn, joinCode])
  useEffect(function recordScreen() {
    record("screen", { screen: activeScreen })
  }, [activeScreen])

  // Gameplay records whether a turn is in play; leaving it clears that.
  useEffect(function forgetPlayingOutsideGameplay() {
    if (activeScreen !== "gameplay") setPlaying(null)
  }, [activeScreen])

  // Asks once, after the first render; the ref keeps StrictMode's second
  // effect run from asking again.
  const askedAfterReload = useRef(false)
  const resumeAfterReload = useEffectEvent(() => {
    ask(copy.start.reloadMidTurnConfirm, "tap", (again) => {
      record("reload-mid-turn", { startAgain: again })
      if (again) handleResume()
    })
  })
  useEffect(function offerResumeAfterReload() {
    if (!reloadedMidTurn || askedAfterReload.current) return
    askedAfterReload.current = true
    resumeAfterReload()
  }, [reloadedMidTurn])

  // Keeps setup's settings saved while it shows, and only then: leaving
  // setup (Create game, or home) clears it.
  const inSetup = activeScreen === "game-setup"
  useEffect(function saveSetupWhileItShows() {
    if (inSetup) saveSetup(gameConfig)
    else clearSetup()
  }, [inSetup, gameConfig])

  // Keeps prompt entry on this device saved while it shows (with a room,
  // the prompts are on the server instead). Starting the game, quitting, or
  // a room opening leaves it, and the save goes with it.
  const typingHere = activeScreen === "word-entry" && (room.status === "off" || room.status === "failed")
  useEffect(function clearEntryWhenItEnds() {
    if (!typingHere) clearEntry()
  }, [typingHere])

  function handleEntryChange(words: Word[], turnWords: Word[]) {
    if (typingHere) saveEntry({ config: gameConfig, words, turnWords })
  }

  function resetSource() {
    setSource(() => new LocalWordSource(gameConfig.totalPlayers * gameConfig.wordsPerPlayer))
  }

  function switchScreen(newScreenId: ScreenId) {
    setActiveScreen(() => newScreenId)
  }

  // Shared by every fresh game (start-screen Play, scoreboard "New game"):
  // clear the resume snapshot so the fresh gameplay mount starts clean. The
  // old save is deliberately left alone: the new game's first checkpoint
  // overwrites it, so backing out during setup doesn't lose the old game.
  function startNewGame() {
    setSavedGame(loadGame())
    setResumeState(undefined)
    resetSource()
    clearRoom()
    switchScreen("game-setup")
  }

  // Only the start-screen Play button asks to replace an existing save. The
  // confirm lives here (not in startNewGame) so the scoreboard's "New game",
  // which also routes through startNewGame, never prompts. From the start
  // screen, setup starts from the defaults, like most games; the scoreboard's
  // "New game" keeps the last game's settings, for a rematch.
  function handlePlayFromStart() {
    function startFresh() {
      record("play", { replacedSave: Boolean(savedGame) })
      setGameConfig(defaultGameConfig)
      startNewGame()
    }
    if (!savedGame) return startFresh()
    ask(copy.start.replaceSaveConfirm, "tap", (replace) => {
      if (replace) startFresh()
      else record("play", { replacedSave: false })
    })
  }

  // The final scores' "New game": the finished game's save goes first.
  function handleNewGameAfterFinal() {
    clearGame()
    startNewGame()
  }

  function handleSubmitConfig(newConfig: GameConfig) {
    record("setup", { config: newConfig })
    // A new game: with the abTest flag, its A/B variants are drawn now, so
    // prompt entry already uses them.
    startAbGame()
    // A non-resume route into gameplay: make sure no old snapshot lingers.
    setResumeState(undefined)
    setRestoredTurnWords([])
    setGameConfig(newConfig)
    setSource(() => {
      const source = new LocalWordSource(newConfig.totalPlayers * newConfig.wordsPerPlayer)
      if (newConfig.generateAllWords) fillWithGeneratedWords(source)
      return source
    })
    // With every prompt generated, there's nothing left for phones to add.
    // A saved config may ask for phones while the flag hides them.
    if (flags.phones && newConfig.collectWordsFromPhones && !newConfig.generateAllWords) {
      openRoom({
        wordLimit: newConfig.totalPlayers * newConfig.wordsPerPlayer,
        // Each phone sends one player's share of the bowl, unless people share phones.
        phoneWordLimit: newConfig.limitWordsPerPhone ? newConfig.wordsPerPlayer : undefined,
        code: newConfig.useCustomRoomCode ? newConfig.customRoomCode : undefined,
      })
    } else {
      clearRoom()
    }
    if (newConfig.generateAllWords && newConfig.hideWordsDuringEntry) {
      // we skip the word entry screen, because all words are generated and
      // nobody can see them
      switchScreen("gameplay")
    } else {
      switchScreen("word-entry")
    }
  }

  function handleSubmitWords() {
    setResumeState(undefined)
    switchScreen("gameplay")
  }

  // The lobby closed the room and fetched its prompts. A bowl that isn't
  // full gets random prompts for the rest (the host agreed to that), so
  // every game starts with a full bowl. Gameplay can't tell where the
  // prompts came from (docs/seam.md).
  function handleStartFromPhones(words: string[]) {
    record("start-from-phones", { words })
    const source = new LocalWordSource(gameConfig.totalPlayers * gameConfig.wordsPerPlayer)
    for (const word of words) source.addWord(word)
    fillWithGeneratedWords(source)
    clearRoom()
    setResumeState(undefined)
    setSource(source)
    switchScreen("gameplay")
  }

  // The server can't be reached: give up on the room and fill the bowl on
  // this phone, which already has an empty bowl of the full size.
  function handleAddWordsHere() {
    record("add-words-here", { room: room.status })
    // Tell the guests' phones the bowl is closed, if the server is back.
    if (room.status === "ready") {
      closeRoom(room.room).catch((error: unknown) => console.warn("Could not close the room:", error))
    }
    giveUpRoom()
  }

  function handleResume() {
    // Re-read rather than trust `savedGame`: gameplay may have written a
    // newer checkpoint since the start screen last rendered.
    const saved = loadGame()
    record("resume", { save: saved })
    if (!saved) {
      setSavedGame(null)
      return
    }

    const rebuilt = rebuildGame(saved)
    if (!rebuilt) {
      setSavedGame(null)
      return
    }
    setGameConfig(saved.config)
    setSource(rebuilt.source)
    clearRoom()
    setResumeState(rebuilt.snapshot)
    switchScreen("gameplay")
  }

  // Back to the start screen with nothing to confirm, like after the final
  // scores. Re-reads the save, so Resume shows only if one is left.
  function goHome() {
    setSavedGame(loadGame())
    switchScreen("start")
  }

  // Leaving the final scores (Home, Quit, the logo): the game is over, so its
  // save goes, and there's nothing to confirm.
  function leaveFinalScores() {
    clearGame()
    goHome()
  }

  function handleQuit() {
    // Leaving has its own sound, distinct and lower-key than the tap. When
    // it goes without asking, that plays on the press.
    // Nothing is lost by leaving setup: its settings are kept as they're
    // edited, and no game has started. So it goes home without asking.
    if (activeScreen === "game-setup") {
      play("quit")
      goHome()
      return
    }
    // A save now survives a quit — that's the point of resume — and quitting
    // deliberately does NOT clear it. Only promise a resume when this game
    // actually has a checkpoint (i.e. during gameplay); setup and word entry
    // have nothing saved yet.
    const saved = activeScreen === "gameplay" ? loadGame() : null
    // A finished game's save is its final scores (and the last recap before
    // them): nothing is lost, so leave like their Home button.
    if (saved && isFinished(saved)) {
      play("quit")
      leaveFinalScores()
      return
    }
    const canResume = saved !== null
    // The lobby shows while its room is set up, too (see renderScreen).
    const lobbyShowing = activeScreen === "word-entry" && (room.status === "creating" || room.status === "ready")
    const message = lobbyShowing
      ? copy.lobby.cancelConfirm
      : canResume ? copy.footer.quitConfirm : copy.footer.quitConfirmNoSave
    // When it asks, the quit sound comes once it's confirmed.
    ask(message, "quit", (quit) => {
      record("quit", { screen: activeScreen, confirmed: quit })
      if (!quit) return
      // Nobody can come back to this lobby, so stop guests adding to it.
      if (inLobby) {
        closeRoom(room.room).catch((error: unknown) => console.warn("Could not close the room:", error))
        clearRoom()
      }
      // Gameplay just wrote newer checkpoints than the copy we cached; re-read
      // so the Resume button reflects the latest on the start screen.
      setSavedGame(loadGame())
      switchScreen("start")
    })
  }

  if (joinCode !== null) {
    return (
      <main className="app">
        <div className="app__inner">
          <GuestScreen code={joinCode} fromStart={cameFromStart()} />
        </div>
        <Footer showLogo={true} homeHref={startUrl()} />
      </main>
    )
  }

  return (
    <main className="app">
      <div className="app__inner">
        {renderScreen(activeScreen,
          {
            source,
            room,
            config: gameConfig,
            onCommitConfig: handleSubmitConfig,
            onEditConfig: setGameConfig,
            onSubmitWords: handleSubmitWords,
            onEntryChange: handleEntryChange,
            restoredTurnWords,
            onStartFromPhones: handleStartFromPhones,
            onAddWordsHere: handleAddWordsHere,
            onQuit: handleQuit,
            onPlay: handlePlayFromStart,
            onNewGame: handleNewGameAfterFinal,
            onGoHome: leaveFinalScores,
            // A finished game isn't resumed: its scores show straight away.
            onResume: savedGame && !isFinished(savedGame) ? handleResume : undefined,
            initialState: resumeState,
          })}
      </div>
      {/* The start screen has its own How to play link. */}
      <Footer showLogo={started} onQuit={handleQuit} showHelp={started} />
    </main>
  )
}

// The flags page runs none of the game's start-up, so visiting it, even
// mid-turn, isn't taken for a reload: it leaves the game, like Quit. Back on
// the start screen, the game waits behind Resume.
function FlagsPage() {
  useEffect(function leaveTheGame() {
    setPlaying(null)
  }, [])
  return (
    <main className="app">
      <div className="app__inner">
        <FlagsScreen />
      </div>
      <Footer showLogo={true} homeHref={startUrl()} />
    </main>
  )
}

function App() {
  return isFlagsPage() ? <FlagsPage /> : <Game />
}

export default App
