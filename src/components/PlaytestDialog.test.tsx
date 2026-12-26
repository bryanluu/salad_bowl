import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, within } from "@testing-library/react"
import PlaytestDialog from "./PlaytestDialog.tsx"
import { copy } from "../copy/en.ts"
import { flagNames, isFeature, testerTools } from "../flags.ts"
import { startAbGame } from "../abTest.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { setFlag } from "../test/flags.ts"
import { memoryStorage } from "../test/memoryStorage.ts"

const labels = copy.flags.labels

function renderDialog(onClose = vi.fn()) {
  renderWithSound(<PlaytestDialog onClose={onClose} />)
  return onClose
}

// The listed feature named label, or null.
function feature(label: string): HTMLElement | null {
  return screen.queryByText(label, { selector: "strong" })?.closest("li") ?? null
}

describe("PlaytestDialog", () => {
  // Every feature published (on in the build), as in setup.ts: none tested.
  beforeEach(() => {
    for (const name of flagNames) setFlag(name, true)
    setFlag("abTest", false)
  })

  it("says there's nothing new when every feature is published", () => {
    renderDialog()

    expect(screen.getByRole("dialog", { name: copy.playtest.title })).toBeInTheDocument()
    expect(screen.getByText(copy.playtest.noFeatures)).toBeInTheDocument()
  })

  it("lists an unpublished feature that's on, with what to watch for", () => {
    setFlag("players", true, { byOverride: true })
    renderDialog()

    const players = feature(labels.players)!
    expect(within(players).getByText(copy.playtest.state(true))).toBeInTheDocument()
    expect(within(players).getByText(copy.flags.watchFor.players)).toBeInTheDocument()
    expect(within(players).queryByText(copy.playtest.abBadge)).not.toBeInTheDocument()
  })

  it("leaves out an unpublished feature that's off", () => {
    setFlag("players", false)
    renderDialog()

    expect(feature(labels.players)).toBeNull()
  })

  it("never lists the tester tools", () => {
    for (const tool of testerTools) setFlag(tool, true, { byOverride: true })
    setFlag("abTest", false)
    renderDialog()

    for (const tool of testerTools) expect(feature(labels[tool])).toBeNull()
  })

  describe("game reports (SB-118)", () => {
    it("says what's sent, with whether the last report went through", () => {
      setFlag("debug", true, { byOverride: true })
      localStorage.setItem("salad-bowl:report-status", JSON.stringify({ sent: true, at: 1 }))
      renderDialog()

      const reports = screen.getByRole("region", { name: copy.playtest.reports.title })
      expect(within(reports).getByText(copy.playtest.reports.body)).toBeInTheDocument()
      expect(within(reports).getByText(copy.playtest.reports.sent)).toBeInTheDocument()
    })

    it("says when the last one didn't go through", () => {
      setFlag("debug", true, { byOverride: true })
      localStorage.setItem("salad-bowl:report-status", JSON.stringify({ sent: false, at: 1 }))
      renderDialog()

      expect(screen.getByText(copy.playtest.reports.failed)).toBeInTheDocument()
    })

    it("has no status before the first report", () => {
      setFlag("debug", true, { byOverride: true })
      localStorage.removeItem("salad-bowl:report-status")
      renderDialog()

      expect(screen.queryByText(copy.playtest.reports.sent)).toBeNull()
      expect(screen.queryByText(copy.playtest.reports.failed)).toBeNull()
    })
  })

  it("has no game reports box without debug mode", () => {
    setFlag("debug", false)
    renderDialog()

    expect(screen.queryByRole("region", { name: copy.playtest.reports.title })).toBeNull()
  })

  it("never lists a parked feature (SB-114)", () => {
    setFlag("sharedPhones", true, { byOverride: true })
    setFlag("abTest", false)
    renderDialog()

    expect(feature(labels.sharedPhones)).toBeNull()
  })

  describe("with A/B testing", () => {
    beforeEach(() => {
      setFlag("abTest", true, { byOverride: true })
      setFlag("rankScores", false)
      setFlag("players", false)
    })

    it("lists each A/B feature as decided at the start, before the game", () => {
      renderDialog()

      for (const label of [labels.rankScores, labels.players]) {
        const item = feature(label)!
        expect(within(item).getByText(copy.playtest.abBadge)).toBeInTheDocument()
        expect(within(item).getByText(copy.playtest.state(undefined))).toBeInTheDocument()
      }
      expect(screen.getByText(copy.playtest.abIntro)).toBeInTheDocument()
    })

    it("shows this game's draw once it has started", () => {
      startAbGame(() => 0.9, memoryStorage()) // every coin off
      renderDialog()

      expect(within(feature(labels.rankScores)!).getByText(copy.playtest.state(false))).toBeInTheDocument()
    })
  })

  it("explains what to do during and after the game, with the test settings", () => {
    renderDialog()

    for (const line of [...copy.playtest.during, ...copy.playtest.after]) {
      expect(screen.getByText(line)).toBeInTheDocument()
    }
    expect(screen.getByRole("link", { name: copy.playtest.settingsLink })).toHaveAttribute("href", expect.stringMatching(/\?flags$/))
  })

  it("closes from its button", () => {
    const onClose = renderDialog()
    fireEvent.click(screen.getByRole("button", { name: copy.playtest.closeButton }))

    expect(onClose).toHaveBeenCalled()
  })

  it("has a watch-for line for every feature", () => {
    for (const name of flagNames.filter(isFeature)) expect(copy.flags.watchFor[name]).toBeTruthy()
  })
})
