import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useWordSource } from "../hooks/useWordSource.ts"
import type { GameConfig, Word, WordSource } from "../types.ts"
import { validateBowl } from "../validation/validateBowl.ts"
import { copy } from "../copy/en.ts"
import { generateNewWord } from "../words/generateWord.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import type { RoomState } from "../hooks/useRoom.ts"
import { closeRoom } from "../rooms/roomsApi.ts"
import { joinUrl } from "../rooms/joinUrl.ts"
import { QRCodeSVG } from "qrcode.react"
import { Check, Copy, Dice5 } from "lucide-react"
import { iconSize } from "./iconSize.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"

// How long the button shows "Copied!" before going back to the copy icon.
const copiedDisplayMs = 2000

// The join link as text, for players who can't scan the QR code.
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(function resetCopiedAfterAWhile() {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), copiedDisplayMs)
    return () => clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch (error) {
      // Some browsers refuse clipboard access. Select the link instead, so
      // the host can copy it by hand.
      console.warn("Could not copy the join link:", error)
      inputRef.current?.select()
    }
  }

  return (
    <div className="copy-link">
      <label className="sr-only" htmlFor="join-link">{copy.wordEntry.room.joinLinkLabel}</label>
      <input
        className="input copy-link__input"
        id="join-link"
        type="text"
        value={url}
        ref={inputRef}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
      <button
        className="btn btn--secondary btn--icon"
        type="button"
        aria-label={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyLinkLabel}
        title={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyLinkLabel}
        onClick={handleCopy}
      >
        {copied ? <Check size={iconSize} aria-hidden="true" /> : <Copy size={iconSize} aria-hidden="true" />}
      </button>
    </div>
  )
}

function RoomPanel({ state }: { state: RoomState }) {
  if (state.status === "off") return null
  if (state.status !== "ready") {
    return (
      <div className="room-panel" role="status">
        <p className="room-panel__message">
          {state.status === "creating" && copy.wordEntry.room.creating}
          {state.status === "failed" && (
            state.reason === "code-in-use" ? copy.wordEntry.room.codeTaken : copy.wordEntry.room.failed
          )}
        </p>
      </div>
    )
  }

  const url = joinUrl(state.room.code)
  return (
    <div className="room">
      <div className="room-panel room-panel--ready" role="status">
        <p className="room-panel__label">{copy.wordEntry.room.codeLabel}</p>
        <p className="room-panel__code">{state.room.code}</p>
        <div className="room-panel__qr">
          <QRCodeSVG
            value={url}
            size={160}
            marginSize={2}
            title={copy.wordEntry.room.qrLabel(state.room.code)}
            role="img"
          />
        </div>
        <CopyLink url={url} />
      </div>
      <p className="room__hint">{copy.wordEntry.room.help}</p>
    </div>
  )
}

function WordEntryScreen({ config, source, room, onSubmitWords }:
  { config: GameConfig, source: WordSource, room: RoomState, onSubmitWords: () => void }) {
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
  const [turnWords, setTurnWords] = useState<Word[]>([])
  // This player added their share: they can still fix it, then pass.
  // A player's share is prompts per player, or less when the bowl has fewer
  // spots left: if someone tapped Done early, whoever fills the spots left
  // sees just those.
  const share = Math.min(config.wordsPerPlayer, turnWords.length + (source.maxWords - count))
  const turnFull = hiding && turnWords.length >= share
  const [bowlFilledOnceAlready, setBowlFilledOnceAlready] = useState(false)

  const bowlValidation = validateBowl(words, source.maxWords)
  const showBowlError = !bowlValidation.ok && bowlFilledOnceAlready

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
    // Starting the game closes the room to new prompts. The game starts
    // without waiting for the server: if closing fails, the host can still play.
    if (room.status === "ready") {
      closeRoom(room.room).catch((error: unknown) => console.warn("Could not close the room:", error))
    }
    onSubmitWords()
  }

  return (
    <section className="screen" aria-labelledby="word-entry-title">
      {/* The room comes first: players need the code before anyone types. */}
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
          setting says. SB-47's lobby replaces this screen when collecting
          from phones. */}
      {hiding ?
        <>
          <p className="screen__hint">
            {count < source.maxWords ? copy.wordEntry.hiddenWords : copy.wordEntry.hiddenWordsLast}
          </p>
          <WordList words={turnWords} onEdit={handleEditWord} onRemove={handleRemoveWord} />
        </>
        :
        <WordList words={words} onEdit={handleEditWord} onRemove={handleRemoveWord} />}

      <p className="counter">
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

      {/* With hiding on, an outlined Done passes the phone until the bowl is
          full; then the last player gets the solid Start game. */}
      {hiding && count < source.maxWords ?
        <button
          className="btn btn--outline"
          type="button"
          ref={passButtonRef}
          disabled={turnWords.length === 0}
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
          {hiding ? copy.wordEntry.startButton : copy.wordEntry.doneButton}
        </button>}
    </section>
  )
}

export default WordEntryScreen
