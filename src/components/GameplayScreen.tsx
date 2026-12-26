import { useState, useEffect, useRef } from "react"
import { useTimer } from "../hooks/useTimer.ts"
import { useWakeLock } from "../hooks/useWakeLock.ts"
import type { GameConfig, Word, WordSource, Team, Round, Scores } from "../types.ts"
import { pickWord, switchWord } from "../words/pickWord.ts"
import { shuffle } from "../teams/shuffle.ts"
import RoundIntroCurtain from "./RoundIntroCurtain.tsx"
import TurnScreen from "./TurnScreen.tsx"
import { flags } from "../flags.ts"
import TurnCurtain from "./TurnCurtain.tsx"
import ScoreboardScreen from "./ScoreboardScreen.tsx"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useConfirm } from "../hooks/useConfirm.tsx"
import { useHowToPlay } from "../hooks/useHowToPlay.tsx"
import { SAVE_VERSION, saveGame, setPlaying } from "../persistence/gameStorage.ts"
import type { GameplaySnapshot } from "../persistence/gameStorage.ts"
import { record } from "../debug/debugLog.ts"
import { playerName, playerNumber } from "../teams/players.ts"
import { copy } from "../copy/en.ts"

type Bowl = Word[]
type Turn = number
type BowlState = { bowl: Bowl; currentWord: Word | undefined }
// Tracks per-round totals under each team's id, plus the words won during
// the turn currently in progress under the reserved "onTurn" key.
type WonWords = Record<string, Word[]>

// SB-50: how many seconds before expiry the tick sound starts playing.
// Infinity means "tick for the whole turn"; adjust here only, no call sites
// need to change.
const TICK_LAST_N_SECONDS = Infinity
// SB-99: in a turn's last seconds the tick doubles, twice a second, so the
// room hears time running out: the last 10 s (a sixth of the default 60 s
// turn), or the last third of a turn shorter than 30 s, so it still feels
// like the end.
function urgentTickSeconds(turnSeconds: number): number {
  return Math.min(10, Math.floor(turnSeconds / 3))
}
const URGENT_TICK_GAP_MS = 500

function GameplayScreen({
  config,
  source,
  onNewGame,
  onHome,
  // Optional starting state for a resumed game. Present only on the mount
  // that follows a Resume tap; a fresh game omits it and the initializers
  // below fall back to exactly today's behavior. This is also where the
  // storage boundary's `currentWord: null` becomes the `undefined` this
  // component uses for "no word in play".
  initialState,
}: {
  config: GameConfig,
  source: WordSource,
  onNewGame: () => void,
  // The final scores' Home button.
  onHome?: () => void,
  initialState?: GameplaySnapshot,
}) {
  const { play } = useSoundEffects()
  const [round, setRound] = useState<Round>(initialState?.round ?? 1)
  // A question (Quit?) holds the clock: the turn waits for the answer.
  const { asking } = useConfirm()
  const { showingHelp } = useHowToPlay()
  // The turn waits while a question or the rules are open.
  const { timeLeft, resetTimer, startTimer, stopTimer } = useTimer(config.timerSeconds, handleTimerExpiry, asking || showingHelp)
  const [teams] = useState<Team[]>(
    function initTeamOrder() {
      if (initialState) return initialState.teams
      return config.shuffleTeamOrder ? shuffle(config.teams) : [...config.teams]
    })
  const [turn, setTurn] = useState<Turn>(initialState?.turn ?? 0)
  // For each team (as in `teams`), which of its players plays its next turn.
  // Each team's players take turns in order, wrapping round, and carry on
  // into the next round: with 3, 2 and 2 players, A1 B1 C1 A2 B2 C2 A3 B1 C1.
  const [playerUp, setPlayerUp] = useState<number[]>(
    () => initialState?.playerUp ?? config.teams.map(() => 0))
  const [wonWords, setWonWords] = useState<WonWords>(initialState?.wonWords ?? {})
  const [{ bowl, currentWord }, setBowlState] =
    useState<BowlState>(function initBowlState(): BowlState {
      if (initialState) {
        return { bowl: [...initialState.bowl], currentWord: initialState.currentWord ?? undefined }
      }
      return { bowl: [...source.getWords()], currentWord: undefined }
    })
  // Whether the turn that just ended is waiting on TurnCurtain's "Go"
  // before the player moves on. Deliberately its own state rather than
  // derived from `timeLeft === 0` — both endRound and startTurn call
  // resetTimer(), which would otherwise flip this back to "not done"
  // before the curtain ever rendered.
  const [turnEnded, setTurnEnded] = useState(initialState?.turnEnded ?? false)
  // Whether the pending TurnCurtain is closing out a whole round (true)
  // vs. an ordinary mid-round turn handoff (false). Determines what
  // handleTurnCurtainNext does once the player taps "Go".
  const [roundJustEnded, setRoundJustEnded] = useState(initialState?.roundJustEnded ?? false)
  const [scores, setScores] = useState<Scores>(
    function initScores() {
      if (initialState) return initialState.scores
      return config.teams.map((t) => {
        return { ...t, rounds: [] }
      })
    })

  // Display order follows the (possibly shuffled) team order, not the
  // original config order — the two can differ once shuffleTeamOrder is set.
  const team = teams[turn]
  // Who's up: their number through all the teams (SB-115), and their name
  // or that number with the players flag.
  const number = playerNumber(config.teams, team.id, playerUp[turn])
  const player = flags.players
    ? playerName(team, playerUp[turn]) ?? copy.gameplay.playerNumber(number)
    : undefined
  const roundReadyToStart = bowl.length > 0 && currentWord === undefined
  const inPlay = Boolean(currentWord) // only false when bowl is empty
  const gameEnded = bowl.length === 0 && currentWord === undefined
  // Keep the screen awake while a word is in play — the live turn and the
  // between-turn curtain, where the phone is physically passed to the next
  // player (inPlay stays true through it). Drops during the round intro,
  // the scoreboard, and on unmount.
  useWakeLock(inPlay)

  // Debug mode (src/debug/): the game as it starts, with its team order and
  // bowl, then each prompt as it's shown. Nothing without the debug flag.
  useEffect(function recordGameStart() {
    record("game-start", initialState
      ? { resumed: true, round: initialState.round, config, teams }
      : { resumed: false, config, teams, bowl: [...source.getWords()] })
  }, [config, teams, source, initialState])
  useEffect(function recordPromptShown() {
    if (currentWord) record("prompt", { word: currentWord, bowlLeft: bowl.length, round, team: team.name })
  }, [currentWord, bowl.length, round, team.name])

  // Start/stop the turn timer based on whether there's a word in play.
  // Deliberately keyed on the `inPlay` boolean rather than `currentWord` or
  // `timeLeft`, so swapping words within a turn (skip/win) or ticking down
  // doesn't restart the timer — only a true has-word/no-word transition does.
  // The `!turnEnded` guard matters after a resume: a resumed game mounts with
  // `currentWord` already set, so `inPlay` is true on the very first render
  // while a curtain is up. Without it, the countdown would run *behind the
  // curtain*, play ticks, and fire `handleTimerExpiry` — skipping the player
  // the curtain is introducing. In the live flow this never triggers, because
  // `inPlay` doesn't change when a turn expires; only the resume mount does.
  useEffect(function syncTimerToPlayState() {
    if (inPlay && !turnEnded) {
      startTimer()
    } else {
      stopTimer()
    }

    return () => stopTimer()
  }, [inPlay, turnEnded, startTimer, stopTimer])

  // The urgency tick, driven by the same timeLeft the countdown displays —
  // one tick per second, and in the last few (urgentTickSeconds) a second
  // one halfway to the next. Guards against firing on timeLeft
  // increasing (shouldn't normally happen, but this way the effect only
  // reacts to genuine countdown ticks) and skips the final tick to zero —
  // that moment belongs to the expiry buzzer instead (see
  // handleTimerExpiry), so the two never overlap even without a priority
  // system to fall back on.
  const prevTimeLeftRef = useRef(timeLeft)
  useEffect(function playTickSound() {
    if (
      inPlay &&
      timeLeft < prevTimeLeftRef.current &&
      timeLeft > 0 &&
      timeLeft <= TICK_LAST_N_SECONDS
    ) {
      play("tick")
      if (timeLeft <= urgentTickSeconds(config.timerSeconds)) {
        // Cleared if the turn stops or the next second comes first.
        const halfTick = window.setTimeout(() => play("tick"), URGENT_TICK_GAP_MS)
        prevTimeLeftRef.current = timeLeft
        return () => window.clearTimeout(halfTick)
      }
    }
    prevTimeLeftRef.current = timeLeft
  }, [timeLeft, inPlay, play, config.timerSeconds])

  // Save a checkpoint exactly when a curtain for a *new* turn or round is on
  // screen — the only moments we can safely resume from. The rule: a turn-
  // recap or round-end curtain (`turnEnded`), or the round-intro curtain
  // (`roundReadyToStart && !roundJustEnded`); never mid-turn, and never via
  // a visibilitychange/pagehide listener, because a mid-turn state must never
  // overwrite the pre-turn checkpoint. Tapping "Go" flips `turnEnded` false,
  // which also fails the second clause (a word is then in play), so "Go"
  // never rewrites the save; the same holds for wins mid-turn. Once the game
  // is over (an empty bowl), the last round's recap and the final scores are
  // saved too, so a reload comes back to them; App clears the save when the
  // final scores are left.
  //
  // Idempotent: the deps are the underlying state, so StrictMode's effect
  // double-run and any re-render during a curtain write the identical bytes
  // (saveGame is a plain setItem of the same object).
  useEffect(function persistCheckpoint() {
    // Local, not the component-scope `gameEnded`, so it isn't a (redundant)
    // dependency — it's derived from `bowl`/`currentWord`, both already deps.
    const atCheckpoint =
      (bowl.length === 0 && currentWord === undefined) ||
      turnEnded ||
      // The scoreboard between rounds (the next round's bowl is ready).
      roundJustEnded ||
      (bowl.length > 0 && currentWord === undefined && !roundJustEnded)
    if (!atCheckpoint) return

    const save = {
      version: SAVE_VERSION,
      config,
      sourceWords: [...source.getWords()],
      teams,
      round,
      turn,
      playerUp,
      bowl,
      currentWord: currentWord ?? null,
      wonWords,
      scores,
      turnEnded,
      roundJustEnded,
    }
    saveGame(save)
    record("checkpoint", { save })
  }, [turnEnded, roundJustEnded, bowl, currentWord, round, turn, playerUp, teams, wonWords, scores, config, source])

  // Tells App, through storage, whether a reload now would interrupt a turn
  // (losing its progress) or land between turns, on a saved checkpoint.
  const inTurn = inPlay && !turnEnded
  useEffect(function rememberWhereWeAre() {
    setPlaying(inTurn ? "turn" : "between")
  }, [inTurn])

  function startTurn() {
    record("turn-start", { round, team: team.name, player: number })
    resetTimer()
    startTimer()
    setWonWords({ ...wonWords, onTurn: [] })
    // Signals the turn beginning, immediately — otherwise the countdown's
    // own tick effect (which only fires on a *decrease*) would leave a
    // silent ~1s gap before the player hears anything.
    play("tick")
  }

  function startRound() {
    const { word, remaining } = pickWord(source.getWords())
    record("round-start", { round, team: team.name, player: number })

    setBowlState({ bowl: remaining, currentWord: word })
    // Full reset, not just onTurn: a new round means no team carries over
    // the previous round's per-round tally either. Safe to do here (rather
    // than in endRound) since TurnCurtain has already shown wonWords.onTurn
    // for the round-ending turn by the time this runs.
    setWonWords({})
    resetTimer()
    startTimer()
    // See startTurn — same "signal t=0" reasoning applies to a round's
    // first turn too.
    play("tick")
  }

  // Called by useTimer when the turn clock hits zero. Advances to the next
  // team and queues the turn-summary curtain. Guarded on currentWord so a
  // trailing expiry firing after the bowl's already emptied (round end)
  // doesn't advance turns pointlessly.
  function handleTimerExpiry() {
    if (currentWord) {
      record("expiry", { word: currentWord, team: team.name, round })
      // Plays regardless of whatever else might be sounding right now
      // (e.g. a word won on this exact second) — sounds are independent,
      // not priority-ranked, so this and a `win` sting really can overlap.
      // Acceptable per the ticket's design notes: expected to be rare.
      play("buzzer")
      advanceTurn()
      setTurnEnded(true)
      setRoundJustEnded(false)

      setBowlState((prev) => {
        if (!prev.currentWord) return prev
        // returns the currentWord to bowl then picks a fresh one,
        // not neccessarily a different word
        const { word, remaining } = pickWord([...prev.bowl, prev.currentWord])
        return { bowl: remaining, currentWord: word }
      })
    }
  }

  // Advances turn order by one, wrapping back to the first team. Team order
  // was fixed once at mount (possibly shuffled), so this only ever walks
  // through that same fixed sequence.
  // The team that just played also moves on to its next player.
  function advanceTurn() {
    const nextTurn = (turn + 1) % teams.length
    setTurn(nextTurn)
    setPlayerUp((previous) => previous.map(
      (index, teamIndex) => teamIndex === turn ? (index + 1) % Math.max(1, teams[teamIndex].players) : index))
  }

  function advanceRound() {
    if (round < 3) {
      setRound((r) => r + 1 as Round)
    }
  }

  // Discards the current word back into the bowl (via switchWord, which
  // re-inserts it at a random later position so it can come up again) and
  // draws the next one. If switchWord reports no word available — the bowl
  // is down to just this one word — leave state untouched rather than
  // clearing currentWord, since a skip shouldn't be able to end the round;
  // only winWord should.
  function skipWord() {
    if (!currentWord) return

    const { word, remaining } = switchWord(currentWord, bowl)

    // if it's the last word, do nothing — and don't play a skip for a
    // swap that never happened either.
    if (!word) return

    record("skip", { word: currentWord, team: team.name, round, timeLeft })
    setBowlState({ bowl: remaining, currentWord: word })
    play("skip")
  }

  // Turns wonWordsToTally into this round's per-team counts and hands them
  // off to the parent. Takes the map as a parameter rather than reading the
  // `wonWords` state variable directly — see the comment in winWord for why.
  // Falls back to an empty array per team (`?? []`) since a team that won
  // nothing this round never gets a key in the map at all.
  function tallyScores(wonWordsToTally: WonWords) {
    const newScores = scores.map(
      function addWonWordsToScores(team) {
        const wordsWonByTeam = (wonWordsToTally[team.id] ?? []).length
        return { ...team, rounds: [...team.rounds, wordsWonByTeam] }
      })
    setScores(newScores)
    record("round-end", { round, scores: newScores.map((s) => ({ team: s.name, rounds: s.rounds })) })
  }

  function prepareRound() {
    setBowlState({ bowl: [...source.getWords()], currentWord: undefined })
    advanceTurn()
  }

  // Tallies the round's score and queues the turn-summary curtain. If
  // there's another round to play, its bowl/turn/round-number are prepped
  // now so RoundIntroCurtain is ready the moment the curtain closes.
  // Doesn't touch `wonWords` or the timer — TurnCurtain still needs
  // `wonWords.onTurn` for its recap, and startRound is what resets both
  // once the player actually continues.
  function endRound(wonWordsToTally: WonWords) {
    tallyScores(wonWordsToTally)
    setTurnEnded(true)
    setRoundJustEnded(true)
    // Fires right as the last word is won, not later when the player
    // dismisses the round-recap curtain and the scoreboard appears — the
    // round is genuinely over *now*. Deliberately before the round-3 early
    // return below: every round ends with this sting, the last one included
    // (players expect the cue), and the game's verdict (celebration/tie)
    // follows later, when the final scoreboard appears (see
    // ScoreboardScreen).
    play("round")

    if (round === 3) {
      record("game-end")
      return
    }

    advanceRound()
    prepareRound()
  }

  // Credits the current word to the given team's tally, then draws the next
  // word from the bowl. Unlike skipWord, this is the path that can actually
  // empty the bowl — pickWord returning no word means every word has been
  // won, so the round ends here.
  function winWord(team: Team) {
    if (!currentWord) return
    record("win", { word: currentWord, team: team.name, round, timeLeft })

    // Plays even on the round-ending word — the round sting (endRound)
    // layers on top of this one; the game's verdict (celebration/tie) is a
    // later moment, the final scoreboard.
    play("win")

    // tracks teamTotal this round
    const teamWords = wonWords[team.id] ?? []
    // tracks words won on current turn
    const wonOnTurn = wonWords.onTurn ?? []
    // Built as a local variable, not just passed straight to setWonWords,
    // because endRound (a few lines down) needs it too. setWonWords is
    // async — if endRound instead read the `wonWords` state variable, it
    // would see the *previous* render's value, missing the word just won
    // here. That's most visible on the very last word of a round: it can
    // be a team's first win, so the stale `wonWords` wouldn't even have an
    // entry for that team yet, compounding with the missing-key case above.
    const updatedWonWords: WonWords = {
      ...wonWords,
      [team.id]: [...teamWords, currentWord],
      onTurn: [...wonOnTurn, currentWord],
    }
    setWonWords(updatedWonWords)

    const { word, remaining } = pickWord(bowl)
    setBowlState({ bowl: remaining, currentWord: word })
    if (!word) {
      endRound(updatedWonWords)
    }
  }

  function handleTurnCurtainNext() {
    setTurnEnded(false)
    if (!roundJustEnded) {
      startTurn()
    }
  }

  function handleScoreboardNext() {
    setRoundJustEnded(false)
    if (gameEnded) {
      onNewGame()
    }
  }

  return (
    turnEnded ?
      <TurnCurtain
        correctCount={(wonWords.onTurn ?? []).length}
        nextTeamName={team.name}
        nextPlayer={player}
        round={gameEnded ?
          round :
          /* when game hasn't ended, round is the next round, so we decrement */
          round - 1 as Round}
        roundEnded={roundJustEnded}
        onNext={handleTurnCurtainNext} />
      :
      (roundJustEnded ?
        <ScoreboardScreen
          scores={scores}
          onNext={handleScoreboardNext}
          onHome={gameEnded ? onHome : undefined} />
        :
        (roundReadyToStart ?
          <RoundIntroCurtain round={round} nextTeamName={team.name} nextPlayer={player} onBegin={startRound} />
          :
          <TurnScreen
            round={round}
            team={team}
            player={player}
            timeLeft={timeLeft}
            currentWord={currentWord}
            bowlLength={bowl.length}
            onSkip={skipWord}
            onWin={() => winWord(team)}
            onSkipBlocked={() => {
              record("skip-blocked", { word: currentWord, team: team.name, round, timeLeft })
              play("bump")
            }}
          />
        )))
}

export default GameplayScreen
