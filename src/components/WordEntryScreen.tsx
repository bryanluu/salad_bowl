import { useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useWordSource } from "../hooks/useWordSource.ts"
import type { GameConfig, Word, WordSource } from "../types.ts"
import { validateBowl } from "../validation/validateBowl.ts"
import { copy } from "../copy/en.ts"
import { generateNewWord } from "../words/generateWord.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import type { RoomState } from "../hooks/useRoom.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"
import RoomPanel from "./RoomPanel.tsx"
import GenerateButton, { type PromptButtonMode } from "./GenerateButton.tsx"
import { validateWord } from "../validation/validateWord.ts"
import { focusAtEnd } from "./focusAtEnd.ts"
import { flags } from "../flags.ts"
import { playerAt, playerName } from "../teams/players.ts"
import PassScreen from "./PassScreen.tsx"

type WordEntryScreenProps = {
  config: GameConfig
  source: WordSource
  room: RoomState
  onSubmitWords: () => void
  // After each added or removed prompt, so App can save them.
  onChange?: (words: Word[], turnWords: Word[]) => void
  // The current player's prompts, when a reload came back here.
  initialTurnWords?: Word[]
}

function WordEntryScreen({ config, source, room, onSubmitWords, onChange, initialTurnWords = [] }: WordEntryScreenProps) {
  const { play } = useSoundEffects()
  const { words, addWord, removeWord, replaceWord, count } = useWordSource(source)
  // SB-96: the field is the list's last row, and a tapped prompt is changed
  // in its own row. Without the flag, the field sits above the list, and a
  // tapped prompt leaves the list for it until it's added back.
  const inPlace = flags.editInPlace
  const [candidateWord, setCandidateWord] = useState("")
  // The prompt being changed: the field opens in its row (in place), or it
  // was taken out of the list into the field.
  const [editing, setEditing] = useState<Word | null>(null)
  // What the field's prompt is checked against: all but the one it replaces.
  const otherWords = editing === null ? words : words.filter((w) => w !== editing)
  const doneButtonRef = useRef<HTMLButtonElement>(null)
  const wordInputRef = useRef<HTMLInputElement>(null)
  const generateButtonRef = useRef<HTMLButtonElement>(null)
  // True while the prompt in the field came from Generate, so after adding
  // it, focus goes back to Generate for the next one.
  const addingGenerated = useRef(false)
  // The prompt Generate last put in the field: while the field still holds
  // it, Generate's next press adds it.
  const [generatedWord, setGeneratedWord] = useState<Word | null>(null)
  const generatedInField = generatedWord !== null && candidateWord === generatedWord
  // The button under the field: generate, add what it generated, add what
  // was typed (only once it could go in), or save a change. Generate still
  // fills an emptied edit.
  const promptButtonMode: PromptButtonMode =
    candidateWord === "" ? "generate"
      : editing !== null ? "save"
      : generatedInField ? "add-generated"
      : "add"
  const canAddTyped = validateWord(candidateWord, otherWords).ok
  const passButtonRef = useRef<HTMLButtonElement>(null)
  // With hiding on, the phone goes from player to player: these are the
  // prompts the current player added, the only ones they see.
  const hiding = config.hideWordsDuringEntry
  const [turnWords, setTurnWords] = useState<Word[]>(initialTurnWords)
  // This player added their share: they can still fix it, then pass. Done
  // waits for the full share, so the bowl fills on the last player's turn.
  const share = config.wordsPerPlayer
  const turnFull = hiding && turnWords.length >= share
  const [bowlFilledOnceAlready, setBowlFilledOnceAlready] = useState(false)
  // Room for another prompt, so the list ends with an empty field.
  const canAddMore = count < source.maxWords && !turnFull
  // In place, a full list can still be changed: the field opens in a row.
  const showField = canAddMore || (inPlace && editing !== null)

  // SB-116, with the players flag: who's adding prompts, from how many
  // full shares are already in (players go in setup's order), and whether
  // the phone is between them, waiting for the next to start.
  const showPlayers = hiding && flags.players
  const playerUp = Math.floor((count - turnWords.length) / share) + 1
  const [passing, setPassing] = useState(false)

  const bowlValidation = validateBowl(words, source.maxWords)
  const showBowlError = !bowlValidation.ok && bowlFilledOnceAlready

  // Also runs once on arriving, so a fresh entry replaces an older save.
  const reportChange = useEffectEvent(() => onChange?.([...words], turnWords))
  useEffect(function reportEachChange() {
    reportChange()
  }, [words, turnWords])

  useEffect(function focusNextControlAfterCountChanges() {
    if (inPlace && editing !== null) {
      focusAtEnd(wordInputRef.current)
    } else if (count >= source.maxWords) {
      doneButtonRef.current?.focus()
    } else if (turnFull) {
      passButtonRef.current?.focus()
    } else if (addingGenerated.current) {
      generateButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, source, turnFull, editing, inPlace])

  function handleTyping(value: string) {
    addingGenerated.current = false
    // Out of place, an emptied field is no longer the prompt being changed.
    if (!inPlace && value === "") setEditing(null)
    setCandidateWord(value)
  }

  // The generate button's first press: a random prompt in the field. Its
  // second adds it (GenerateButton). The button changes to "Add this
  // prompt", a new element: render it, then give it focus.
  function handleGenerateWord() {
    play("press")
    const word = generateNewWord(words)
    flushSync(() => {
      setCandidateWord(word)
      setGeneratedWord(word)
    })
    generateButtonRef.current?.focus()
    addingGenerated.current = true
  }

  function handleRemoveWord(word: string) {
    play("press")
    addingGenerated.current = false
    removeWord(word)
    setTurnWords(turnWords.filter((w) => w !== word))
  }

  function stopEditing() {
    setEditing(null)
    setCandidateWord("")
  }

  function handlePass() {
    play("tap")
    if (showPlayers && playerAt(config.teams, playerUp + 1)) {
      // The next player starts from the pass screen (startNextPlayer).
      addingGenerated.current = false
      stopEditing()
      setTurnWords([])
      setPassing(true)
      return
    }
    addingGenerated.current = false
    stopEditing()
    // Render the empty list and the input first, then focus it.
    flushSync(() => setTurnWords([]))
    wordInputRef.current?.focus()
  }

  function startNextPlayer() {
    // Render the entry screen with its field first, then focus it.
    flushSync(() => setPassing(false))
    wordInputRef.current?.focus()
  }

  // In place, the field opens in the prompt's row to change it. Otherwise
  // the prompt leaves the list for the field. Either way, whatever was
  // typed in the field is dropped.
  function handleEditWord(word: string) {
    if (inPlace) {
      play("press")
      addingGenerated.current = false
    } else {
      handleRemoveWord(word)
    }
    setGeneratedWord(null)
    setEditing(word)
    setCandidateWord(word)
  }

  function handleAddWord() {
    // The light `press`, not `tap`: prompts go in quickly, one after
    // another, and `tap` is for moving on (Done, Pass).
    play("press")
    if (inPlace && editing !== null) {
      if (replaceWord(editing, candidateWord)) {
        setTurnWords(turnWords.map((w) => (w === editing ? candidateWord : w)))
        stopEditing()
      }
      return
    }
    const success = addWord(candidateWord)
    if (success) {
      if (hiding) setTurnWords([...turnWords, candidateWord])
      setCandidateWord("")
      setEditing(null)
      if (!bowlFilledOnceAlready && count + 1 === source.maxWords)
        setBowlFilledOnceAlready(true)
    }
  }

  function handleDone() {
    play("tap")
    onSubmitWords()
  }

  const field = showField &&
    <WordInput
      value={candidateWord}
      onChange={handleTyping}
      onAdd={handleAddWord}
      words={otherWords}
      inputRef={wordInputRef}
      onCancel={inPlace && editing !== null ? () => { play("press"); stopEditing() } : undefined}
      cancelInField={inPlace}
    />

  // A player's name, or "Player 3" when theirs was left blank.
  function playerLabel(number: number): string {
    const at = playerAt(config.teams, number)
    return (at && playerName(at.team, at.index)) ?? copy.gameplay.playerNumber(number)
  }
  function playerHint(number: number): string {
    const at = playerAt(config.teams, number)
    if (!at) return ""
    return copy.wordEntry.playerHint(at.team.name, playerName(at.team, at.index) === undefined ? undefined : number)
  }

  if (passing) {
    return (
      <PassScreen
        donePlayer={playerLabel(playerUp - 1)}
        nextPlayer={playerLabel(playerUp)}
        nextHint={playerHint(playerUp)}
        onStart={startNextPlayer}
      />
    )
  }

  return (
    <section className="screen" aria-labelledby="word-entry-title">
      {/* Says why prompts go in here when the room couldn't be set up. */}
      <RoomPanel state={room} />

      <header className="screen__header">
        <h1 className="screen__title" id="word-entry-title">
          {showPlayers ? copy.wordEntry.playerTitle(playerLabel(playerUp)) : copy.wordEntry.title}
        </h1>
      </header>

      {!inPlace && field}

      {/* Guests' phones always show just their own prompts, whatever this
          setting says. When collecting from phones, the host sees the lobby
          instead, unless the room couldn't be set up. */}
      {hiding ?
        <>
          <p className="screen__hint">
            {showPlayers ? playerHint(playerUp)
              : count < source.maxWords ? copy.wordEntry.hiddenWords : copy.wordEntry.hiddenWordsLast}
          </p>
          <WordList words={turnWords} onEdit={handleEditWord} onRemove={handleRemoveWord} field={inPlace ? field : undefined} editing={inPlace ? editing : null} />
        </>
        :
        <WordList words={words} onEdit={handleEditWord} onRemove={handleRemoveWord} field={inPlace ? field : undefined} editing={inPlace ? editing : null} />}

      <p className="counter" id="word-entry-counter">
        {hiding
          ? copy.wordEntry.turnCounter(turnWords.length, share, count, source.maxWords)
          : copy.wordEntry.counter(count, source.maxWords)}
      </p>

      {showBowlError && (
        <p className="done__error" id="done-error" role="status">
          {copy.wordEntry.errors[bowlValidation.reason]}
        </p>
      )}

      {showField &&
        <GenerateButton
          buttonRef={generateButtonRef}
          mode={promptButtonMode}
          onGenerate={handleGenerateWord}
          onAdd={handleAddWord}
          disabled={promptButtonMode !== "generate" && !canAddTyped}
        />}

      {/* With hiding on, Done passes the phone until the bowl is full.
          Start game shows once it's full, or all along with hiding off. */}
      {hiding && count < source.maxWords ?
        <button
          className="btn btn--primary"
          type="button"
          ref={passButtonRef}
          disabled={!turnFull}
          // Says why Done is off: "2 of your 5 · …"
          aria-describedby="word-entry-counter"
          onClick={handlePass}
        >
          {copy.wordEntry.passButton}
        </button>
        :
        <button
          className="btn btn--primary"
          type="button"
          ref={doneButtonRef}
          disabled={!bowlValidation.ok}
          aria-describedby={showBowlError ? "done-error" : undefined}
          onClick={handleDone}
        >
          {copy.wordEntry.startButton}
        </button>}
    </section>
  )
}

export default WordEntryScreen
