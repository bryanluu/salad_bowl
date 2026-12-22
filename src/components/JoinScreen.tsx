import { useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Dice5 } from "lucide-react"
import type { Word } from "../types.ts"
import { copy } from "../copy/en.ts"
import { validateRoomCode } from "../validation/validateRoomCode.ts"
import { getPhoneWords, getRoom, sendPhoneWords, type SendRefusal } from "../rooms/roomsApi.ts"
import { phoneIdFor } from "../persistence/phoneIds.ts"
import { generateNewWord } from "../words/generateWord.ts"
import { iconSize } from "./iconSize.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"

// The room as this page first finds it. "open" carries what the form needs.
type JoinState =
  | { status: "loading" }
  | { status: "not-found" }
  | { status: "closed" }
  | { status: "unreachable" }
  // `limited`: the room limits each phone, rather than only the bowl.
  | { status: "open"; phoneWordLimit: number; limited: boolean; savedWords: Word[] }

// How long the list must stay unchanged before it's saved, so adding a few
// prompts quickly sends one request, not one per prompt.
const saveDelayMs = 1000

// How often a refused list is tried again, when another phone could clear
// the refusal: by removing the duplicate, or freeing up space in the bowl.
const recheckDelayMs = 3000

// Same prompts in the same order: has the list changed since the last save?
// Not `a === b`, which only checks whether they're the same array object:
// ["Cats"] === ["Cats"] is false. Order counts so the server's copy matches
// the screen after a reload: tap-to-edit re-adds a prompt at the end, and
// that reorder gets saved too. The game itself shuffles the bowl anyway.
function sameWords(a: readonly Word[], b: readonly Word[]): boolean {
  return a.length === b.length && a.every((word, i) => word === b[i])
}

function problemMessage(problem: SendRefusal): string {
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
type JoinScreenProps = {
  code: string
  // Tests shorten these.
  saveDelay?: number
  recheckDelay?: number
}

function JoinScreen({ code, saveDelay = saveDelayMs, recheckDelay = recheckDelayMs }: JoinScreenProps) {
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
      return {
        status: "open",
        phoneWordLimit: room.phoneWordLimit ?? spaceLeft,
        limited: room.phoneWordLimit !== null,
        savedWords,
      }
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
          limited={state.limited}
          savedWords={state.savedWords}
          saveDelay={saveDelay}
          recheckDelay={recheckDelay}
          onRoomGone={(status) => setState({ status })}
        />
      )
  }
}

type JoinFormProps = {
  code: string
  phoneWordLimit: number
  limited: boolean
  // What the server already has from this phone.
  savedWords: Word[]
  saveDelay: number
  recheckDelay: number
  // The room closed or disappeared while the guest was typing.
  onRoomGone: (status: "closed" | "not-found") => void
}

// The list saves itself: there's no Send button for a guest to forget.
function JoinForm({ code, phoneWordLimit, limited, savedWords, saveDelay, recheckDelay, onRoomGone }: JoinFormProps) {
  const [words, setWords] = useState<Word[]>(savedWords)
  // What the server has now. When it differs from `words`, a save is due.
  const [savedList, setSavedList] = useState<Word[]>(savedWords)
  const [candidateWord, setCandidateWord] = useState("")
  const [saving, setSaving] = useState(false)
  // The server refused the list: nothing more is saved until it changes.
  const [problem, setProblem] = useState<SendRefusal | null>(null)
  // The server couldn't be reached: nothing more is saved until Retry or a change.
  const [failed, setFailed] = useState(false)
  // Numbers each save, so an answer that arrives after a newer save started
  // is ignored instead of overwriting what the newer one says.
  const latestSave = useRef(0)
  const wordInputRef = useRef<HTMLInputElement>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const generateButtonRef = useRef<HTMLButtonElement>(null)
  // True while the prompt in the field came from Generate, so after adding
  // it, focus goes back to Generate for the next one.
  const addingGenerated = useRef(false)

  const count = words.length
  const full = count >= phoneWordLimit
  const unsaved = !sameWords(words, savedList)
  // A save is waiting for the guest to pause, or is on its way.
  const saveDue = unsaved && !problem && !failed

  async function save(list: Word[]) {
    const request = ++latestSave.current
    setSaving(true)
    try {
      const result = await sendPhoneWords(code, phoneIdFor(code), list)
      if (request !== latestSave.current) return
      if (result.ok) {
        setSavedList(result.words)
        // A recheck can succeed after a refusal, with no change on this phone.
        setProblem(null)
      } else if (result.reason === "room-closed") {
        onRoomGone("closed")
      } else if (result.reason === "room-not-found") {
        onRoomGone("not-found")
      } else {
        setProblem(result)
      }
    } catch (error) {
      console.warn("Could not save prompts:", error)
      if (request === latestSave.current) setFailed(true)
    } finally {
      if (request === latestSave.current) setSaving(false)
    }
  }

  // Reads the latest list and state without making the effects below re-run.
  const saveIfDue = useEffectEvent(() => {
    if (saveDue) save(words)
  })

  useEffect(function saveOnceEditsPause() {
    if (!saveDue) return
    const timer = setTimeout(saveIfDue, saveDelay)
    return () => clearTimeout(timer)
  }, [words, saveDue, saveDelay])

  const recheck = useEffectEvent(() => save(words))

  useEffect(function recheckWhileAnotherPhoneCouldClearTheRefusal() {
    if (problem?.reason !== "duplicate-words" && problem?.reason !== "room-full") return
    // Each answer sets a new problem (or clears it), which schedules the next try.
    const timer = setTimeout(recheck, recheckDelay)
    return () => clearTimeout(timer)
  }, [problem, recheckDelay])

  useEffect(function saveBeforeThePhoneSleeps() {
    // A guest may lock the phone right after adding a prompt.
    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") saveIfDue()
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange)
  }, [])

  useEffect(function focusNextControlAfterCountChanges() {
    if (count >= phoneWordLimit) return
    if (addingGenerated.current) {
      generateButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, phoneWordLimit])

  function changeWords(newWords: Word[]) {
    setWords(newWords)
    // The last problem was about the old list; the new one gets a fresh try.
    setProblem(null)
    setFailed(false)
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

  let status: string | null = null
  if (problem) status = problemMessage(problem)
  else if (failed) status = copy.join.status.failed
  else if (saveDue || saving) status = copy.join.status.saving
  else if (savedList.length > 0) status = copy.join.status.saved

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

      <p className="counter">
        {limited ? copy.join.counter.limited(count, phoneWordLimit) : copy.join.counter.open(count, phoneWordLimit)}
      </p>

      {!full &&
        <button
          className="btn btn--secondary"
          type="button"
          ref={generateButtonRef}
          onClick={handleGenerateWord}
        >
          {copy.wordEntry.generateButton} <Dice5 size={iconSize} aria-hidden="true" />
        </button>}

      <div className="join__save">
        <p className={problem || failed ? "join__status join__status--problem" : "join__status"} role="status">
          {status}
        </p>
        {failed &&
          <button className="btn btn--primary" type="button" onClick={() => setFailed(false)}>
            {copy.join.retryButton}
          </button>}
        <p className="screen__hint">{copy.join.hint}</p>
      </div>
    </section>
  )
}

export default JoinScreen
