import { useEffect, useState } from "react"
import { copy } from "../copy/en.ts"
import DebugLogPanel from "./DebugLogPanel.tsx"
import {
  buildDefaults, flags, flagNames, isParked, readDraft, readOverrides, saveDraft, saveOverrides, type FlagName, type Flags,
} from "../flags.ts"

type FlagsScreenProps = {
  // Flags are read once when the app loads, so saving reloads it.
  onSave?: () => void
  storage?: Storage
  // Where the unsaved form is kept through a reload of this page.
  draftStorage?: Storage
}

function sameOverrides(a: Partial<Flags>, b: Partial<Flags>): boolean {
  return flagNames.every((name) => a[name] === b[name])
}

// The hidden flags page (`?flags`): a switch for each feature flag. Changes
// are made in a form and saved together, as overrides in this browser. See
// src/flags.ts.
function FlagsScreen({
  onSave = () => window.location.reload(),
  storage = window.localStorage,
  draftStorage = window.sessionStorage,
}: FlagsScreenProps) {
  const [saved] = useState(() => readOverrides(storage))
  // The form: the overrides Save would write. A reload of this page keeps it.
  const [draft, setDraft] = useState(() => readDraft(draftStorage) ?? saved)
  const [saveFailed, setSaveFailed] = useState(false)
  // Saved, and the reload has started: lock the form, so a slow reload
  // can't be mistaken for a change that didn't take.
  const [reloading, setReloading] = useState(false)
  const changed = !sameOverrides(draft, saved)

  useEffect(function keepTheFormThroughAReload() {
    saveDraft(changed ? draft : null, draftStorage)
  }, [changed, draft, draftStorage])

  // Ticking a switch back to its default drops the override, so the note
  // says "by default" again: that's how a single flag is reset.
  function toggle(name: FlagName, on: boolean) {
    setDraft((current) => {
      const next = { ...current }
      if (on === buildDefaults[name]) delete next[name]
      else next[name] = on
      return next
    })
  }

  function handleSave() {
    if (!saveOverrides(draft, storage)) {
      setSaveFailed(true)
      return
    }
    saveDraft(null, draftStorage)
    setReloading(true)
    onSave()
  }

  return (
    <section className="screen" aria-labelledby="flags-title">
      <header className="screen__header">
        <h1 className="screen__title" id="flags-title">{copy.flags.title}</h1>
      </header>
      <p className="screen__hint">{copy.flags.hint}</p>

      {flagNames.filter((name) => !isParked(name)).map((name) => {
        const override = draft[name]
        const on = override ?? buildDefaults[name]
        const descriptionId = `flag-${name}-description`
        const sourceId = `flag-${name}-source`
        return (
          <div className="flags__flag" key={name}>
            <div className="field-row">
              <label className="field-row__label" htmlFor={`flag-${name}`}>
                {copy.flags.labels[name]}
              </label>
              <input
                id={`flag-${name}`}
                className="checkbox"
                type="checkbox"
                checked={on}
                aria-describedby={`${descriptionId} ${sourceId}`}
                disabled={reloading}
                onChange={(e) => toggle(name, e.target.checked)}
              />
            </div>
            <p className="screen__hint" id={descriptionId}>{copy.flags.descriptions[name]}</p>
            <p className="flags__source" id={sourceId}>
              {override === undefined
                ? copy.flags.source.build(on)
                : copy.flags.source.override(on, buildDefaults[name])}
            </p>
          </div>
        )
      })}

      {saveFailed && <p className="flags__error" role="alert">{copy.flags.saveFailed}</p>}
      <p className="flags__source" role="status">
        {reloading ? copy.flags.reloading : changed ? copy.flags.unsaved : ""}
      </p>

      <div className="flags__actions">
        <button className="btn btn--primary" type="button" disabled={!changed || reloading} onClick={handleSave}>
          {copy.flags.saveButton}
        </button>
        <button
          className="btn btn--secondary"
          type="button"
          disabled={Object.keys(draft).length === 0 || reloading}
          onClick={() => setDraft({})}
        >
          {copy.flags.resetAllButton}
        </button>
      </div>

      {flags.debug && <DebugLogPanel />}

      <a className="flags__back" href={import.meta.env.BASE_URL}>{copy.flags.backLink}</a>
    </section>
  )
}

export default FlagsScreen
