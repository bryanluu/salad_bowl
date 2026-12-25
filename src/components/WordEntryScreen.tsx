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
  const { words, addWord, removeWord, count } = useWordSource(source)
  const [candidateWord, setCandidateWord] = useState("")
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
  // The button under the field: generate, add what it generated, or add
  // what was typed (only once it could go in).
  // A prompt tapped in the list is back in the field to change: until the
  // field is emptied or the prompt goes back in, the button saves the change.
  const [editing, setEditing] = useState<Word | null>(null)
  const promptButtonMode: PromptButtonMode =
    candidateWord === "" ? "generate"
      : editing !== null ? "save"
      : generatedInField ? "add-generated"
      : "add"
  const canAddTyped = validateWord(candidateWord, words).ok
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

  const bowlValidation = validateBowl(words, source.maxWords)
  const showBowlError = !bowlValidation.ok && bowlFilledOnceAlready

  // Also runs once on arriving, so a fresh entry replaces an older save.
  const reportChange = useEffectEvent(() => onChange?.([...words], turnWords))
  useEffect(function reportEachChange() {
    reportChange()
  }, [words, turnWords])

  useEffect(function focusNextControlAfterCountChanges() {
    if (count >= source.maxWords) {
      doneButtonRef.current?.focus()
    } else if (turnFull) {
      passButtonRef.current?.focus()
    } else if (addingGenerated.current) {
      generateButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, source, turnFull])

  function handleTyping(value: string) {
    addingGenerated.current = false
    if (value === "") setEditing(null)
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

  function handlePass() {
    play("tap")
    addingGenerated.current = false
    setEditing(null)
    // Render the empty list and the input first, then focus it.
    flushSync(() => setTurnWords([]))
    wordInputRef.current?.focus()
  }

  // Back into the field to change. Whatever was typed there is replaced.
  function handleEditWord(word: string) {
    handleRemoveWord(word)
    setGeneratedWord(null)
    setEditing(word)
    setCandidateWord(word)
  }

  function handleAddWord() {
    // The light `press`, not `tap`: prompts go in quickly, one after
    // another, and `tap` is for moving on (Done, Pass).
    play("press")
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

  return (
    <section className="screen" aria-labelledby="word-entry-title">
      {/* Says why prompts go in here when the room couldn't be set up. */}
      <RoomPanel state={room} />

      <header className="screen__header">
        <h1 className="screen__title" id="word-entry-title">
          {copy.wordEntry.title}
        </h1>
      </header>

      {count < source.maxWords && !turnFull &&
        <WordInput
          value={candidateWord}
          onChange={handleTyping}
          onAdd={handleAddWord}
          words={words}
          inputRef={wordInputRef}
        />}

      {/* Guests' phones always show just their own prompts, whatever this
          setting says. When collecting from phones, the host sees the lobby
          instead, unless the room couldn't be set up. */}
      {hiding ?
        <>
          <p className="screen__hint">
            {count < source.maxWords ? copy.wordEntry.hiddenWords : copy.wordEntry.hiddenWordsLast}
          </p>
          <WordList words={turnWords} onEdit={handleEditWord} onRemove={handleRemoveWord} />
        </>
        :
        <WordList words={words} onEdit={handleEditWord} onRemove={handleRemoveWord} />}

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

      {count < source.maxWords && !turnFull &&
        <GenerateButton
          buttonRef={generateButtonRef}
          mode={promptButtonMode}
          onGenerate={handleGenerateWord}
          onAdd={handleAddWord}
          disabled={count >= source.maxWords || (promptButtonMode !== "generate" && !canAddTyped)}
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
