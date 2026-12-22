import { useState } from "react"
import { copy } from "../copy/en.ts"
import { buildDefaults, flagNames, readOverrides, saveOverride, type FlagName } from "../flags.ts"

type FlagsScreenProps = {
  // Flags are read once when the app loads, so a change reloads it.
  onChange?: () => void
  storage?: Storage
}

// The hidden flags page (`?flags`): a switch for each feature flag, saved as
// an override in this browser. See src/flags.ts.
function FlagsScreen({ onChange = () => window.location.reload(), storage = window.localStorage }: FlagsScreenProps) {
  const [overrides, setOverrides] = useState(() => readOverrides(storage))
  const [saveFailed, setSaveFailed] = useState(false)
  // Saved, and the reload has started: lock the switches, so a slow reload
  // can't be mistaken for a change that didn't take.
  const [reloading, setReloading] = useState(false)

  function change(name: FlagName, on: boolean | null) {
    if (!saveOverride(name, on, storage)) {
      setSaveFailed(true)
      return
    }
    setOverrides(readOverrides(storage))
    setReloading(true)
    onChange()
  }

  return (
    <section className="screen" aria-labelledby="flags-title">
      <header className="screen__header">
        <h1 className="screen__title" id="flags-title">{copy.flags.title}</h1>
      </header>
      <p className="screen__hint">{copy.flags.hint}</p>

      {flagNames.map((name) => {
        const override = overrides[name]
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
                onChange={(e) => change(name, e.target.checked)}
              />
            </div>
            <p className="screen__hint" id={descriptionId}>{copy.flags.descriptions[name]}</p>
            <p className="flags__source" id={sourceId}>
              {override === undefined
                ? copy.flags.source.build(on)
                : copy.flags.source.override(on, buildDefaults[name])}
            </p>
            {override !== undefined &&
              <button
                className="btn btn--secondary"
                type="button"
                aria-label={copy.flags.resetLabel(name)}
                disabled={reloading}
                onClick={() => change(name, null)}
              >
                {copy.flags.resetButton}
              </button>}
          </div>
        )
      })}

      {saveFailed && <p className="flags__error" role="alert">{copy.flags.saveFailed}</p>}
      <p className="flags__source" role="status">{reloading ? copy.flags.reloading : ""}</p>

      <a className="flags__back" href={import.meta.env.BASE_URL}>{copy.flags.backLink}</a>
    </section>
  )
}

export default FlagsScreen
