import { useEffect, useRef, useState } from "react"
import { useWordSource } from "../hooks/useWordSource.ts"
import { maxWordLength, type Word, minWordLength, type GameConfig, type WordSource } from "../types.ts"
import { validateWord } from "../validation/validateWord.ts"
import { validateBowl } from "../validation/validateBowl.ts"
import { copy } from "../copy/en.ts"
import { generateWord } from "../words/generateWord.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import type { RoomState } from "../hooks/useRoom.ts"
import { closeRoom } from "../rooms/roomsApi.ts"
import { joinUrl } from "../rooms/joinUrl.ts"
import { QRCodeSVG } from "qrcode.react"
import { Check, Copy, Dice5, Plus, X } from "lucide-react"
import { iconSize } from "./iconSize.ts"

function WordEntry({ word, onClick }: { word: Word, onClick: () => void }) {
  return (
    <li className="word-list__item">
      <span>{word}</span>
      <button className="word-list__remove" type="button" aria-label={copy.wordEntry.removeLabel} onClick={onClick}>
        <X size={iconSize} aria-hidden="true" />
      </button>
    </li>
  )
}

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
  const [bowlFilledOnceAlready, setBowlFilledOnceAlready] = useState(false)

  const wordValidation = validateWord(candidateWord, words)
  const bowlValidation = validateBowl(words, source.maxWords)

  useEffect(function focusDoneButtonWhenBowlReady() {
    if (count >= source.maxWords) {
      doneButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, source])

  function handleWordEdit(event: React.ChangeEvent<HTMLInputElement>) {
    const candidate: Word = event.currentTarget.value
    setCandidateWord(candidate)
  }

  function handleGenerateWord() {
    let generated
    do {
      generated = generateWord()
    } while (!validateWord(generated, words).ok)
    setCandidateWord(generated)
  }

  function handleAddWord() {
    // Deliberately no `tap` here or in handleGenerateWord: these are rapid
    // config micro-interactions while a player is still drafting their
    // words, not commit actions — sound-effecting every one would get
    // noisy fast rather than useful. `tap` is reserved for the Done button.
    const success = addWord(candidateWord)
    if (success) {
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

  function handleRemoveWord(word: Word) {
    return () => removeWord(word)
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

      {(count < source.maxWords) && <form className="input-add" onSubmit={(event) => event.preventDefault()}>
        <label className="sr-only" htmlFor="word-input">
          {copy.wordEntry.inputLabel}
        </label>
        <input
          className="input"
          id="word-input"
          type="text"
          placeholder={copy.wordEntry.placeholder}
          onChange={handleWordEdit}
          aria-describedby={!wordValidation.ok ? "word-input-error" : undefined}
          aria-invalid={!wordValidation.ok}
          value={candidateWord}
          minLength={minWordLength}
          maxLength={maxWordLength}
          disabled={(count >= source.maxWords)}
          ref={wordInputRef}
          required
        />
        <button
          className="btn btn--secondary btn--icon"
          type="submit"
          aria-label={copy.wordEntry.addButton}
          onClick={handleAddWord}
          disabled={!wordValidation.ok || (count >= source.maxWords)}
        >
          <Plus size={iconSize} aria-hidden="true" />
        </button>
      </form>}

      {!wordValidation.ok && wordValidation.reason !== "empty" && (
        <p className="input-add__error" id="word-input-error" role="status">
          {copy.wordEntry.errors[wordValidation.reason]}
        </p>
      )}

      {config.hideWordsDuringEntry ?
        // TODO: add more complex behaviour once rooms are implemented
        <p>{copy.wordEntry.hiddenWords}</p>
        :
        <ul className="word-list">
          {words.map((word) => <WordEntry key={word} word={word} onClick={handleRemoveWord(word)} />)}
        </ul>}

      <p className="counter">{copy.wordEntry.counter(count, source.maxWords)}</p>

      {!bowlValidation.ok && bowlFilledOnceAlready && (
        <p className="done__error" id="done-error" role="status">
          {copy.wordEntry.errors[bowlValidation.reason]}
        </p>
      )}

      {count < source.maxWords &&
        <button
          className="btn btn--secondary"
          type="button"
          aria-label={copy.wordEntry.generateButton}
          onClick={handleGenerateWord}
          disabled={count >= source.maxWords}
        >
          {copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" />
        </button>}

      <button
        className="btn btn--primary"
        type="button"
        ref={doneButtonRef}
        disabled={!bowlValidation.ok}
        aria-describedby={!wordValidation.ok ? "done-error" : undefined}
        onClick={handleDone}
      >
        {copy.wordEntry.doneButton}
      </button>
    </section>
  )
}

export default WordEntryScreen
