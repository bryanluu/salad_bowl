import { useEffect, useId, useRef } from "react"
import { copy } from "../copy/en.ts"
import { flags, flagsPageUrl, unpublishedFeatures, type FeatureName } from "../flags.ts"
import { abFlags, currentVariants } from "../abTest.ts"
import { readReportStatus } from "../debug/reportSender.ts"
import { Send } from "lucide-react"

type PlaytestDialogProps = {
  onClose: () => void
}

type Tested = {
  name: FeatureName
  // On or off this game; undefined for an A/B feature before the draw.
  on: boolean | undefined
  ab: boolean
}

// What this game tests: every feature not yet published that's on, plus,
// with A/B testing, every A/B feature, on or off as this game drew it.
function testedFeatures(): Tested[] {
  const variants = flags.abTest ? currentVariants() : null
  return unpublishedFeatures().flatMap((name): Tested[] => {
    const ab = flags.abTest && abFlags().includes(name)
    if (ab) return [{ name, on: variants?.[name], ab }]
    return flags[name] ? [{ name, on: true, ab }] : []
  })
}

// For testers (SB-111): what to do at a playtest, what this game tests and
// what to notice in each, what this phone reports by itself (SB-118), and
// what to send afterwards. Built from the
// flags, so it stays right as they come and go. A modal <dialog> like How to
// play, sharing its look (.info-dialog).
function PlaytestDialog({ onClose }: PlaytestDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const tested = testedFeatures()
  // Reports are sent with debug mode on, which every tester has.
  const reportStatus = flags.debug ? readReportStatus() : null

  useEffect(function openAsModal() {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className="info-dialog"
      aria-labelledby={titleId}
      // Esc: closed by React rather than the browser.
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="info-dialog__body">
        <h2 className="info-dialog__title" id={titleId}>{copy.playtest.title}</h2>
        <p>{copy.playtest.intro}</p>

        {flags.debug && (
          <section className="playtest__reports" aria-labelledby={`${titleId}-reports`}>
            <h3 className="playtest__reports-title" id={`${titleId}-reports`}>
              <Send size={18} aria-hidden="true" />
              {copy.playtest.reports.title}
            </h3>
            <p>{copy.playtest.reports.body}</p>
            {reportStatus && (
              <p className="playtest__reports-status" data-sent={reportStatus.sent}>
                {reportStatus.sent ? copy.playtest.reports.sent : copy.playtest.reports.failed}
              </p>
            )}
          </section>
        )}

        <h3>{copy.playtest.featuresTitle}</h3>
        {tested.length === 0
          ? <p>{copy.playtest.noFeatures}</p>
          : <>
            {tested.some((feature) => feature.ab) && <p>{copy.playtest.abIntro}</p>}
            <ul className="playtest__features">
              {tested.map(({ name, on, ab }) => (
                <li key={name} className="playtest__feature">
                  <div className="playtest__feature-head">
                    <strong>{copy.flags.labels[name]}</strong>
                    {ab && <span className="badge playtest__ab">{copy.playtest.abBadge}</span>}
                    <span className="playtest__state" data-on={on}>{copy.playtest.state(on)}</span>
                  </div>
                  <p>{copy.flags.watchFor[name]}</p>
                </li>
              ))}
            </ul>
          </>}

        <h3>{copy.playtest.duringTitle}</h3>
        <ul>
          {copy.playtest.during.map((line) => <li key={line}>{line}</li>)}
        </ul>

        <h3>{copy.playtest.afterTitle}</h3>
        <ul>
          {copy.playtest.after.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <p className="playtest__settings">
          <a href={flagsPageUrl()}>{copy.playtest.settingsLink}</a>
        </p>
      </div>
      <div className="info-dialog__actions">
        <button className="btn btn--primary" type="button" onClick={onClose} autoFocus>
          {copy.playtest.closeButton}
        </button>
      </div>
    </dialog>
  )
}

export default PlaytestDialog
