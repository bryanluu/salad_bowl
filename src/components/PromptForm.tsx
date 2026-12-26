import { useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { Word } from "../types.ts"
import { copy } from "../copy/en.ts"
import { sendPhoneWords, type SendRefusal } from "../rooms/roomsApi.ts"
import { phoneIdFor } from "../persistence/phoneIds.ts"
import { generateNewWord } from "../words/generateWord.ts"
import WordInput from "./WordInput.tsx"
import WordList from "./WordList.tsx"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import GenerateButton, { type PromptButtonMode } from "./GenerateButton.tsx"
import { validateWord } from "../validation/validateWord.ts"
import { focusAtEnd } from "./focusAtEnd.ts"
import { flags } from "../flags.ts"
import Stepper from "./Stepper.tsx"

// How long the list must stay unchanged before it's saved. None: each change
// is sent right away, and the list's buttons lock until the server answers,
// so "Saving…" always means a change is on its way. Tests can set a delay
// to check what happens while one waits.
const saveDelayMs = 0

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
  const { errors } = copy.guest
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

type PromptFormProps = {
  code: string
  phoneWordLimit: number
  limited: boolean
  // What the server already has from this phone.
  savedWords: Word[]
  // Tests shorten these.
  saveDelay?: number
  recheckDelay?: number
  // The room closed or disappeared while the guest was typing.
  onRoomGone: (status: "closed" | "not-found") => void
  // Told whenever a save starts waiting or finishes, so the host's Start
  // game can wait for the host's own prompts.
  onPendingChange?: (pending: boolean) => void
  // The server took the list: the room's count has changed.
  onSaved?: () => void
  // Under the save status. A guest is told when prompts lock.
  hint?: string
}

// Most players a phone can add prompts for, as the server allows (SB-108).
const maxPlayersPerPhone = 10

// One phone's prompts in a room: a guest's on the guest page, or the host's
// own in the lobby. The list saves itself: there's no Send button to forget.
function PromptForm({
  code, phoneWordLimit: limitPerPlayer, limited, savedWords, onRoomGone, onPendingChange, onSaved, hint = copy.guest.hint,
  saveDelay = saveDelayMs, recheckDelay = recheckDelayMs,
}: PromptFormProps) {
  const { play } = useSoundEffects()
  const [words, setWords] = useState<Word[]>(savedWords)
  // SB-108: how many players this phone adds prompts for, its own and those
  // of players without a device. Each brings one more share of a limited
  // room's per-phone limit. After a reload, enough for what it sent before.
  const sharing = limited && flags.sharedPhones
  const [players, setPlayers] = useState(
    () => sharing ? Math.max(1, Math.ceil(savedWords.length / limitPerPlayer)) : 1)
  const phoneWordLimit = sharing ? limitPerPlayer * players : limitPerPlayer
  // What the server has now. When it differs from `words`, a save is due.
  const [savedList, setSavedList] = useState<Word[]>(savedWords)
  const [candidateWord, setCandidateWord] = useState("")
  // The prompt being changed in the field. It keeps its place in the list
  // (and on the server) until + puts the new version there, so editing
  // alone sends nothing, and Cancel just shows it again.
  const [editing, setEditing] = useState<Word | null>(null)
  const [saving, setSaving] = useState(false)
  // The server refused the list: nothing more is saved until it changes.
  const [problem, setProblem] = useState<SendRefusal | null>(null)
  // The server couldn't be reached: nothing more is saved until Retry or a change.
  const [failed, setFailed] = useState(false)
  // Numbers each save, so an answer that arrives after a newer save started
  // is ignored instead of overwriting what the newer one says.
  const latestSave = useRef(0)
  // What had focus when the last save started (see giveFocusBackAfterSaving).
  const focusedBeforeSave = useRef<Element | null>(null)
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

  // SB-96: the field is the list's last row, and a tapped prompt is changed
  // in its own row. Without the flag, the field sits above the list, and a
  // tapped prompt leaves the list for it until it's saved.
  const inPlace = flags.editInPlace
  // What the field's prompt is checked against: all but the one it replaces.
  const otherWords = editing === null ? words : words.filter((w) => w !== editing)
  const canAddTyped = validateWord(candidateWord, otherWords).ok
  // The list as shown: out of place, without the prompt in the field.
  const shownWords = inPlace ? words : otherWords
  const count = shownWords.length
  const full = count >= phoneWordLimit
  // In place, a full list can still be changed: the field opens in a row.
  const showField = !full || (inPlace && editing !== null)
  const unsaved = !sameWords(words, savedList)
  // A save is waiting for the guest to pause, or is on its way.
  const saveDue = unsaved && !problem && !failed
  const pending = saveDue || saving

  const reportPending = useEffectEvent((value: boolean) => onPendingChange?.(value))
  useEffect(function reportPendingSaves() {
    reportPending(pending)
  }, [pending])

  async function save(list: Word[]) {
    const request = ++latestSave.current
    focusedBeforeSave.current = document.activeElement
    setSaving(true)
    try {
      const result = await sendPhoneWords(code, phoneIdFor(code), list, players)
      if (request !== latestSave.current) return
      if (result.ok) {
        setSavedList(result.words)
        // A recheck can succeed after a refusal, with no change on this phone.
        setProblem(null)
        onSaved?.()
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

  // The list's buttons lock while a save is on its way, and a locked button
  // loses focus. Give it back once the save is done, if nothing else took it.
  // save() notes what had focus, before the buttons lock.
  useEffect(function giveFocusBackAfterSaving() {
    if (saving) return
    const element = focusedBeforeSave.current
    focusedBeforeSave.current = null
    const focusWasDropped = document.activeElement === null || document.activeElement === document.body
    if (focusWasDropped && element instanceof HTMLElement && element.isConnected) element.focus()
  }, [saving])

  useEffect(function focusNextControlAfterCountChanges() {
    if (inPlace && editing !== null) {
      focusAtEnd(wordInputRef.current)
      return
    }
    if (count >= phoneWordLimit) return
    if (addingGenerated.current) {
      generateButtonRef.current?.focus()
    } else {
      wordInputRef.current?.focus()
    }
  }, [count, phoneWordLimit, editing, inPlace])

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

  function handleAddWord() {
    play("press")
    const word = candidateWord.trim()
    setCandidateWord("")
    if (editing !== null) {
      setEditing(null)
      // Unchanged: nothing to send.
      if (word !== editing) changeWords(words.map((w) => (w === editing ? word : w)))
      return
    }
    changeWords([...words, word])
  }

  function handleCancelEdit() {
    if (inPlace) play("press")
    setEditing(null)
    setCandidateWord("")
  }

  function handleRemoveWord(word: Word) {
    play("press")
    addingGenerated.current = false
    changeWords(words.filter((w) => w !== word))
  }

  // In place, the field opens in the prompt's row to change it; otherwise
  // the prompt goes into the field above the list. Whatever was typed in
  // the field is dropped, and a prompt that was being changed goes back as
  // it was.
  function handleEditWord(word: Word) {
    play("press")
    addingGenerated.current = false
    setGeneratedWord(null)
    setEditing(word)
    setCandidateWord(word)
  }

  let status: string | null = null
  if (problem) status = problemMessage(problem)
  else if (failed) status = copy.guest.status.failed
  else if (saveDue || saving) status = copy.guest.status.saving
  else if (savedList.length > 0) status = copy.guest.status.saved

  const field = showField &&
    <WordInput
      value={candidateWord}
      onChange={handleTyping}
      onAdd={handleAddWord}
      words={otherWords}
      inputRef={wordInputRef}
      addDisabled={saving}
      onCancel={editing === null ? undefined : handleCancelEdit}
      cancelInField={inPlace}
    />

  return (
    <>
      {!inPlace && field}

      {!inPlace && editing !== null &&
        <p className="prompt-form__editing">
          {copy.guest.editing(editing)}{" "}
          <button className="prompt-form__cancel" type="button" onClick={handleCancelEdit}>
            {copy.guest.cancelEditButton}
          </button>
        </p>}

      <WordList
        words={shownWords}
        onEdit={handleEditWord}
        onRemove={handleRemoveWord}
        disabled={saving}
        flagged={problem?.reason === "duplicate-words" ? problem.words : []}
        field={inPlace ? field : undefined}
        editing={inPlace ? editing : null}
      />

      <p className="counter">
        {limited ? copy.guest.counter.limited(count, phoneWordLimit) : copy.guest.counter.open(count, phoneWordLimit)}
      </p>

      {showField &&
        <GenerateButton
          buttonRef={generateButtonRef}
          mode={promptButtonMode}
          onGenerate={handleGenerateWord}
          onAdd={handleAddWord}
          disabled={saving || (promptButtonMode !== "generate" && !canAddTyped)}
        />}

      {/* SB-108: a phone can add prompts for players without one too. Only
          for a limited room (otherwise it can already fill the bowl), and
          behind the sharedPhones flag. */}
      {sharing && (players === 1
        ? <button className="prompt-form__share" type="button" onClick={() => { play("tap"); setPlayers(2) }}>
          {copy.guest.sharing.addButton}
        </button>
        : <div className="field-row prompt-form__players">
          <span className="field-row__label">{copy.guest.sharing.label}</span>
          <Stepper
            label={copy.guest.sharing.stepperName}
            value={players}
            // Never fewer than the prompts already added need.
            min={Math.max(1, Math.ceil(count / limitPerPlayer))}
            max={maxPlayersPerPhone}
            onChange={setPlayers}
          />
        </div>)}

      <div className="guest__save">
        <p className={problem || failed ? "guest__status guest__status--problem" : "guest__status"} role="status">
          {status}
        </p>
        {failed &&
          <button className="btn btn--primary" type="button" onClick={() => { play("tap"); setFailed(false) }}>
            {copy.guest.retryButton}
          </button>}
        <p className="screen__hint">{hint}</p>
      </div>
    </>
  )
}

export default PromptForm
