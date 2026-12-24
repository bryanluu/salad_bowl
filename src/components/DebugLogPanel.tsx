import { useState } from "react"
import { copy } from "../copy/en.ts"
import { clearLog, gamesSinceSaved, GAMES_KEPT, markSaved, readLog, saveNow } from "../debug/debugLog.ts"
import { downloadLog } from "../debug/install.ts"

// The flags page's Debug log section (SB-86), shown only with the debug
// flag on: how much is recorded, and ways to take it off the device.
function DebugLogPanel() {
  const [count, setCount] = useState(() => readLog().length)
  const [status, setStatus] = useState("")
  const [unsavedGames, setUnsavedGames] = useState(gamesSinceSaved)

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
    </section>
  )
}

export default DebugLogPanel
