import { useRef, useState } from "react"
import { copy } from "../copy/en.ts"
import {
  clearLog, gamesSinceSaved, GAMES_KEPT, markSaved, readLog, saveNow, type DebugEntry,
} from "../debug/debugLog.ts"
import { downloadLog } from "../debug/install.ts"
import { checkpointsByGame, describeCheckpoint, parseLog, restoreCheckpoint, time } from "../debug/report.ts"

type DebugLogPanelProps = {
  // After a restore: the game, which comes straight back to the checkpoint.
  onRestore?: () => void
}

// A log to restore from: this device's, or one loaded from a file.
type Source = { name: string, log: readonly DebugEntry[] } | null

// The flags page's Debug log section (SB-86), shown only with the debug
// flag on: how much is recorded, ways to take it off the device, and
// restoring a checkpoint from it or from another device's download.
function DebugLogPanel({ onRestore = () => window.location.assign(import.meta.env.BASE_URL) }: DebugLogPanelProps) {
  const [count, setCount] = useState(() => readLog().length)
  const [status, setStatus] = useState("")
  const [unsavedGames, setUnsavedGames] = useState(gamesSinceSaved)
  const [file, setFile] = useState<Source>(null)
  const [fileError, setFileError] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const [thisDevice, setThisDevice] = useState(readLog)
  const log = file?.log ?? thisDevice
  const games = checkpointsByGame(log)
  const restorable = games.flatMap((game) => game.checkpoints)
  const otherVersions = log.filter((entry) => entry.type === "checkpoint").length - restorable.length
  const [chosen, setChosen] = useState<number | undefined>(undefined)
  const selected = restorable.find((entry) => entry.n === chosen) ?? restorable[0]

  async function loadFile(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0]
    event.target.value = "" // so picking the same file again still loads it
    if (!picked) return
    const parsed = parseLog(await picked.text())
    setFileError(!parsed)
    if (!parsed) return
    setFile({ name: picked.name, log: parsed })
    setChosen(undefined)
  }

  function showThisDevice() {
    setFile(null)
    setFileError(false)
    setThisDevice(readLog())
    setChosen(undefined)
  }

  function restore() {
    if (!selected || !window.confirm(copy.flags.debugLog.restoreConfirm(describeCheckpoint(selected)))) return
    if (!restoreCheckpoint(log, selected.n, file ? file.name : "this device")) return
    saveNow()
    onRestore()
  }

  function download() {
    downloadLog()
    setUnsavedGames(0)
  }

  async function copyLog() {
    try {
      saveNow()
      await navigator.clipboard.writeText(JSON.stringify(readLog()))
      markSaved()
      setUnsavedGames(0)
      setStatus(copy.flags.debugLog.copied)
    } catch {
      setStatus(copy.flags.debugLog.copyFailed)
    }
  }

  function clear() {
    if (!window.confirm(copy.flags.debugLog.clearConfirm)) return
    clearLog()
    setThisDevice([])
    setCount(0)
    setUnsavedGames(0)
    setStatus(copy.flags.debugLog.cleared)
  }

  return (
    <section className="flags__debug" aria-labelledby="debug-log-title">
      <h2 className="flags__debug-title" id="debug-log-title">{copy.flags.debugLog.title}</h2>
      <p className="screen__hint">{copy.flags.debugLog.count(count)}</p>
      {count > 0 && (
        <p className={unsavedGames > 0 ? "flags__debug-unsaved" : "screen__hint"}>
          {copy.flags.debugLog.unsavedGames(unsavedGames, GAMES_KEPT)}
        </p>
      )}
      <div className="flags__actions">
        <button className="btn btn--secondary" type="button" disabled={count === 0} onClick={download}>
          {copy.flags.debugLog.downloadButton}
        </button>
        <button className="btn btn--secondary" type="button" disabled={count === 0} onClick={copyLog}>
          {copy.flags.debugLog.copyButton}
        </button>
        <button className="btn btn--secondary" type="button" disabled={count === 0} onClick={clear}>
          {copy.flags.debugLog.clearButton}
        </button>
      </div>
      <p className="flags__source" aria-live="polite">{status}</p>

      <h3 className="flags__debug-subtitle">{copy.flags.debugLog.restoreTitle}</h3>
      <p className="screen__hint">
        {file ? copy.flags.debugLog.fromFile(file.name) : copy.flags.debugLog.fromThisDevice}
      </p>
      {fileError && <p className="flags__error" role="alert">{copy.flags.debugLog.notALog}</p>}
      {restorable.length > 0 ? (
        <select
          className="input flags__checkpoint"
          aria-label={copy.flags.debugLog.checkpointLabel}
          value={selected?.n}
          onChange={(event) => setChosen(Number(event.target.value))}
        >
          {games.map((game) => (
            <optgroup
              key={game.checkpoints[0].n}
              label={game.started === undefined ? copy.flags.debugLog.earlierGame : copy.flags.debugLog.gameFrom(time(game.started))}
            >
              {game.checkpoints.map((entry) => (
                <option key={entry.n} value={entry.n}>{describeCheckpoint(entry)}</option>
              ))}
            </optgroup>
          ))}
        </select>
      ) : (
        <p className="screen__hint">{copy.flags.debugLog.noCheckpoints}</p>
      )}
      {otherVersions > 0 && <p className="flags__source">{copy.flags.debugLog.otherVersions(otherVersions)}</p>}
      <div className="flags__actions">
        <button className="btn btn--primary" type="button" disabled={!selected} onClick={restore}>
          {copy.flags.debugLog.restoreButton}
        </button>
        <button className="btn btn--secondary" type="button" onClick={() => fileInput.current?.click()}>
          {copy.flags.debugLog.loadFileButton}
        </button>
        {file && (
          <button className="btn btn--secondary" type="button" onClick={showThisDevice}>
            {copy.flags.debugLog.thisDeviceButton}
          </button>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="debug-log-file"
        onChange={loadFile}
      />
    </section>
  )
}

export default DebugLogPanel
