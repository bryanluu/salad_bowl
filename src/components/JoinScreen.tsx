import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Dice5 } from "lucide-react"
import type { Word } from "../types.ts"
import { copy } from "../copy/en.ts"
import { validateRoomCode } from "../validation/validateRoomCode.ts"
import { getPhoneWords, getRoom, sendPhoneWords, type SendRefusal } from "../rooms/roomsApi.ts"
import { phoneIdFor } from "../persistence/phoneIds.ts"
import { generateNewWord } from "../words/generateWord.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { iconSize } from "./iconSize.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"

// The room as this page first finds it. "open" carries what the form needs.
type JoinState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "closed" }
  | { status: "unreachable" }
  | { status: "open"; phoneWordLimit: number; savedWords: Word[] }

// Why the last send didn't go through: the server refused, or couldn't be reached.
type SendProblem = SendRefusal | { reason: "unreachable" }

function sameWords(a: readonly Word[], b: readonly Word[]): boolean {
  return a.length === b.length && a.every((word, i) => word === b[i])
}

function problemMessage(problem: SendProblem): string {
  const { errors } = copy.join
  switch (problem.reason) {
    case "duplicate-words":
      return errors["duplicate-words"](problem.words)
    case "invalid-words":
      return errors["invalid-words"](problem.words)
    case "room-full":
      return errors["room-full"](problem.spaceLeft)
    case "too-many-words":
      return errors["too-many-words"](problem.phoneWordLimit)
    case "unreachable":
      return errors.unreachable
    // The page switches to its closed or not-found state for these.
    case "room-closed":
    case "room-not-found":
      return ""
  }
}

// A message in place of the form: the room is closed, unknown or unreachable.
function JoinMessage({ title, message, children }:
  { title: string, message: string, children?: React.ReactNode }) {
  return (
    <section className="screen" aria-labelledby="join-title">
      <header className="screen__header">
        <h1 className="screen__title" id="join-title">{title}</h1>
      </header>
      <p role="status">{message}</p>
      {children}
    </section>
  )
}

// The page a guest's phone opens from the host's QR code or join link.
function JoinScreen({ code }: { code: string }) {
  // A code that can't exist needs no request.
  const validCode = validateRoomCode(code).ok
  const [state, setState] = useState<JoinState>(validCode ? { status: "loading" } : { status: "not-found" })
  // Bumped by "Try again" to load the room once more.
  const [attempt, setAttempt] = useState(0)

  function handleRetry() {
    setState({ status: "loading" })
    setAttempt((n) => n + 1)
  }

  useEffect(function loadRoomAndSavedPrompts() {
    if (!validCode) return
    // Ignore answers that arrive after this page moved on (StrictMode runs
    // effects twice in development, and "Try again" starts a new load).
    let ignore = false

    async function load(): Promise<JoinState> {
      const room = await getRoom(code)
      if (room === null) return { status: "not-found" }
      if (room.status === "closed") return { status: "closed" }
      const savedWords = await getPhoneWords(code, phoneIdFor(code))
      // Without a per-phone limit, a phone can fill what other phones left.
      // Others may send more while this page is open; the server says so then.
      const spaceLeft = room.wordLimit - (room.wordCount - savedWords.length)
      return { status: "open", phoneWordLimit: room.phoneWordLimit ?? spaceLeft, savedWords }
    }

    load().then(
      (loaded) => {
        if (!ignore) setState(loaded)
      },
      (error: unknown) => {
        console.warn("Could not load the room:", error)
        if (!ignore) setState({ status: "unreachable" })
      },
    )
    return () => {
      ignore = true
    }
  }, [code, validCode, attempt])

  switch (state.status) {
    case "loading":
      return (
        <section className="screen" aria-busy="true">
          <p role="status">{copy.join.loading}</p>
        </section>
      )
    case "not-found":
      return <JoinMessage title={copy.join.notFound.title} message={copy.join.notFound.message} />
    case "closed":
      return <JoinMessage title={copy.join.closed.title} message={copy.join.closed.message} />
    case "unreachable":
      return (
        <JoinMessage title={copy.join.unreachable.title} message={copy.join.unreachable.message}>
          <button className="btn btn--primary" type="button" onClick={handleRetry}>
            {copy.join.unreachable.retryButton}
          </button>
        </JoinMessage>
      )
    case "open":
      return (
        <JoinForm
          code={code}
          phoneWordLimit={state.phoneWordLimit}
          savedWords={state.savedWords}
          onRoomGone={(status) => setState({ status })}
        />
      )
  }
}

type JoinFormProps = {
  code: string
  phoneWordLimit: number
  // What the server already has from this phone.
  savedWords: Word[]
  // The room closed or disappeared while the guest was typing.
  onRoomGone: (status: "closed" | "not-found") => void
}

function JoinForm({ code, phoneWordLimit, savedWords, onRoomGone }: JoinFormProps) {
  const { play } = useSoundEffects()
  const [words, setWords] = useState<Word[]>(savedWords)
  // What the server has now, to tell whether there are changes to send.
  const [sentWords, setSentWords] = useState<Word[]>(savedWords)
  const [candidateWord, setCandidateWord] = useState("")
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<SendProblem | null>(null)
  const wordInputRef = useRef<HTMLInputElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const generateButtonRef = useRef<HTMLButtonElement>(null)
  const sendButtonRef = useRef<HTMLButtonElement>(null)
  // True while the prompt in the field came from Generate, so after adding
  // it, focus goes back to Generate for the next one.
  const addingGenerated = useRef(false)

  const full = words.length >= phoneWordLimit
  const unsent = !sameWords(words, sentWords)
  const count = words.length

  useEffect(function focusNextControlAfterCountChanges() {
    if (count >= phoneWordLimit) {
      sendButtonRef.current?.focus()
    } else if (addingGenerated.current) {
      generateButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, phoneWordLimit])

  function changeWords(newWords: Word[]) {
    setWords(newWords)
    // The last problem was about the old list.
    setProblem(null)
  }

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

  function handleAddWord() {
    changeWords([...words, candidateWord.trim()])
    setCandidateWord("")
  }

  function handleRemoveWord(word: Word) {
    addingGenerated.current = false
    changeWords(words.filter((w) => w !== word))
  }

  // Back into the field to change. Whatever was typed there is replaced.
  function handleEditWord(word: Word) {
    handleRemoveWord(word)
    setCandidateWord(word)
  }

  async function handleSend() {
    play("tap")
    setSending(true)
    setProblem(null)
    try {
      const result = await sendPhoneWords(code, phoneIdFor(code), words)
      if (result.ok) {
        setWords(result.words)
        setSentWords(result.words)
      } else if (result.reason === "room-closed") {
        onRoomGone("closed")
      } else if (result.reason === "room-not-found") {
        onRoomGone("not-found")
      } else {
        setProblem(result)
      }
    } catch (error) {
      console.warn("Could not send prompts:", error)
      setProblem({ reason: "unreachable" })
    } finally {
      setSending(false)
    }
  }

  let status: string | null = null
  if (problem) status = problemMessage(problem)
  else if (unsent) status = copy.join.status.unsent
  else if (sentWords.length > 0) status = copy.join.status.sent

  return (
    <section className="screen" aria-labelledby="join-title">
      <header className="screen__header">
        <h1 className="screen__title" id="join-title">{copy.join.title}</h1>
        <p className="join__room">{copy.join.roomLabel(code)}</p>
      </header>

      {!full &&
        <WordInput
          value={candidateWord}
          onChange={handleTyping}
          onAdd={handleAddWord}
          words={words}
          inputRef={wordInputRef}
          addButtonRef={addButtonRef}
        />}

      <WordList
        words={words}
        onEdit={handleEditWord}
        onRemove={handleRemoveWord}
        flagged={problem?.reason === "duplicate-words" ? problem.words : []}
      />

      <p className="counter">{copy.wordEntry.counter(words.length, phoneWordLimit)}</p>

      {!full &&
        <button
          className="btn btn--secondary"
          type="button"
          ref={generateButtonRef}
          onClick={handleGenerateWord}
        >
          {copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" />
        </button>}

      <div className="join__send">
        <p className={problem ? "join__status join__status--problem" : "join__status"} role="status">
          {status}
        </p>
        <button
          className="btn btn--primary"
          type="button"
          ref={sendButtonRef}
          disabled={sending || !unsent}
          onClick={handleSend}
        >
          {sending ? copy.join.sending : copy.join.sendButton}
        </button>
        <p className="screen__hint">{copy.join.hint}</p>
      </div>
    </section>
  )
}

export default JoinScreen
