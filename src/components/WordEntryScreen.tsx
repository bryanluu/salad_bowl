import { useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useWordSource } from "../hooks/useWordSource.ts"
import type { GameConfig, Word, WordSource } from "../types.ts"
import { validateBowl } from "../validation/validateBowl.ts"
import { copy } from "../copy/en.ts"
import { generateNewWord } from "../words/generateWord.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import type { RoomState } from "../hooks/useRoom.ts"
import { Dice5 } from "lucide-react"
import { iconSize } from "./iconSize.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"
import RoomPanel from "./RoomPanel.tsx"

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
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const generateButtonRef = useRef<HTMLButtonElement>(null)
  // True while the prompt in the field came from Generate, so after adding
  // it, focus goes back to Generate for the next one.
  const addingGenerated = useRef(false)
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
    setCandidateWord(value)
  }

  function handleGenerateWord() {
    play("tap")
    // + is disabled until the field has a prompt: render it first, then focus it.
    flushSync(() => setCandidateWord(generateNewWord(words)))
    addButtonRef.current?.focus()
    addingGenerated.current = true
  }

  function handleRemoveWord(word: string) {
    addingGenerated.current = false
    removeWord(word)
    setTurnWords(turnWords.filter((w) => w !== word))
  }

  function handlePass() {
    play("tap")
    addingGenerated.current = false
    // Render the empty list and the input first, then focus it.
    flushSync(() => setTurnWords([]))
    wordInputRef.current?.focus()
  }

  // Back into the field to change. Whatever was typed there is replaced.
  function handleEditWord(word: string) {
    handleRemoveWord(word)
    setCandidateWord(word)
  }

  function handleAddWord() {
    // Deliberately no `tap` here or in handleGenerateWord: these are rapid
    // config micro-interactions while a player is still drafting their
    // words, not commit actions — sound-effecting every one would get
    // noisy fast rather than useful. `tap` is reserved for the Done button.
    const success = addWord(candidateWord)
    if (success) {
      if (hiding) setTurnWords([...turnWords, candidateWord])
      setCandidateWord("")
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
          addButtonRef={addButtonRef}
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
        <button
          className="btn btn--secondary"
          type="button"
          ref={generateButtonRef}
          aria-label={copy.wordEntry.generateButton}
          onClick={handleGenerateWord}
          disabled={count >= source.maxWords}
        >
          {copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" />
        </button>}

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
