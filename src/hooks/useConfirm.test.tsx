import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen } from "@testing-library/react"
import { useState } from "react"
import { useConfirm } from "./useConfirm.tsx"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { installFakeAudio, unlockAudio, type FakeAudio } from "../test/fakeAudio.ts"
import { copy } from "../copy/en.ts"

let audio: FakeAudio

function Asker() {
  const { ask, asking } = useConfirm()
  const [answers, setAnswers] = useState<boolean[]>([])
  return (
    <>
      <button type="button" onClick={() => ask("Leave now?", "quit", (yes) => setAnswers((a) => [...a, yes]))}>leave</button>
      <span data-testid="answers">{answers.join(",")}</span>
      <span data-testid="asking">{String(asking)}</span>
    </>
  )
}

async function renderAsker() {
  renderWithSound(<Asker />)
  await unlockAudio()
  fireEvent.click(screen.getByRole("button", { name: "leave" }))
}

describe("useConfirm", () => {
  beforeEach(() => { audio = installFakeAudio() })
  afterEach(() => { vi.unstubAllGlobals() })

  it("asks in the app's own dialog, with the light press as it opens", async () => {
    await renderAsker()

    expect(screen.getByRole("alertdialog", { name: "Leave now?" })).toBeVisible()
    expect(screen.getByTestId("asking")).toHaveTextContent("true")
    expect(audio.plays("press")).toBe(1)
  })

  it("answers yes on OK, with the action's own sound", async () => {
    await renderAsker()

    fireEvent.click(screen.getByRole("button", { name: copy.dialog.ok }))

    expect(screen.getByTestId("answers")).toHaveTextContent("true")
    expect(audio.plays("quit")).toBe(1)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(screen.getByTestId("asking")).toHaveTextContent("false")
  })

  it("answers no on Cancel, with the cancel sound", async () => {
    await renderAsker()

    fireEvent.click(screen.getByRole("button", { name: copy.dialog.cancel }))

    expect(screen.getByTestId("answers")).toHaveTextContent("false")
    expect(audio.plays("cancel")).toBe(1)
    expect(audio.plays("quit")).toBe(0)
  })

  it("answers no on Esc, or a press on the backdrop", async () => {
    await renderAsker()
    fireEvent(screen.getByRole("alertdialog"), new Event("cancel", { cancelable: true }))
    expect(screen.getByTestId("answers")).toHaveTextContent("false")

    fireEvent.click(screen.getByRole("button", { name: "leave" }))
    fireEvent.click(screen.getByRole("alertdialog"))
    expect(screen.getByTestId("answers")).toHaveTextContent("false,false")
  })

  it("puts OK in focus, like the browser's own dialog", async () => {
    await renderAsker()

    expect(screen.getByRole("button", { name: copy.dialog.ok })).toHaveFocus()
  })
})
