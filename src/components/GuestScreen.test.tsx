import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import GuestScreen from "./GuestScreen.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { setFlag } from "../test/flags.ts"

// A small stand-in for the server: one room, and the prompts each phone sent.
type FakeRoom = { status: "open" | "closed"; wordLimit: number; phoneWordLimit: number | null }
let room: FakeRoom | null
let phoneWords: Map<string, string[]>
// What the next PUT answers instead of saving, like a refusal.
let nextSendAnswer: { status: number; body: unknown } | null

const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const [, phoneId] = url.match(/\/phones\/([^/]+)\/words$/) ?? []
  if (room === null) return reply({ error: "room-not-found" }, 404)

  if (phoneId && init?.method === "PUT") {
    if (nextSendAnswer) return reply(nextSendAnswer.body, nextSendAnswer.status)
    if (room.status === "closed") return reply({ error: "room-closed" }, 409)
    const { words } = JSON.parse(String(init.body)) as { words: string[] }
    phoneWords.set(phoneId, words)
    return reply({ words })
  }
  if (phoneId) return reply({ words: phoneWords.get(phoneId) ?? [] })
  const wordCount = [...phoneWords.values()].flat().length
  return reply({ code: "PARTY", ...room, wordCount })
})

beforeEach(() => {
  room = { status: "open", wordLimit: 20, phoneWordLimit: 3 }
  phoneWords = new Map()
  nextSendAnswer = null
  localStorage.clear()
  vi.stubEnv("VITE_API_URL", "https://api.example")
  vi.stubGlobal("fetch", fetchMock)
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockClear()
})

// Saves go out as soon as the list changes, instead of after a pause.
async function renderOpenRoom() {
  renderWithSound(<GuestScreen code="PARTY" saveDelay={0} />)
  await screen.findByRole("heading", { name: copy.guest.title })
}

function addPrompt(word: string) {
  fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: word } })
  fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))
}

// Types a change into the prompt being edited, and saves it.
function saveEdit(word: string) {
  fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: word } })
  fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.saveEditButton }))
}

// The id this page's phone sends as, from its first save.
function sentPhoneId(): string {
  const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT")
  return String(put?.[0]).match(/\/phones\/([^/]+)\/words$/)?.[1] ?? ""
}

function savesSoFar() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").length
}

describe("GuestScreen", () => {
  it("shows the room and counts against the phone's limit", async () => {
    await renderOpenRoom()

    expect(screen.getByText(copy.guest.roomLabel("PARTY"))).toBeInTheDocument()
    expect(screen.getByText(copy.guest.counter.limited(0, 3))).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /send/i })).not.toBeInTheDocument()
  })

  it("counts against the space left in the bowl when phones have no limit", async () => {
    room = { status: "open", wordLimit: 20, phoneWordLimit: null }
    phoneWords.set("another-phone", ["Cats", "Dogs", "Mice"])
    await renderOpenRoom()

    expect(screen.getByText(copy.guest.counter.open(0, 17))).toBeInTheDocument()
  })

  it("saves the list by itself after each change", async () => {
    await renderOpenRoom()

    addPrompt("Cats")
    expect(screen.getByText(copy.guest.status.saving)).toBeInTheDocument()
    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
    expect([...phoneWords.values()]).toEqual([["Cats"]])

    addPrompt("Dogs")
    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Cats", "Dogs"]]))
    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
  })

  it("saves a removal too", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    await screen.findByText(copy.guest.status.saved)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.removeLabel }))

    await waitFor(() => expect([...phoneWords.values()]).toEqual([[]]))
  })

  it("saves once for prompts added quickly", async () => {
    renderWithSound(<GuestScreen code="PARTY" saveDelay={50} />)
    await screen.findByRole("heading", { name: copy.guest.title })

    addPrompt("Cats")
    addPrompt("Dogs")
    addPrompt("Mice")

    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
    expect(savesSoFar()).toBe(1)
    expect([...phoneWords.values()]).toEqual([["Cats", "Dogs", "Mice"]])
  })

  it("saves right away when the phone is put away", async () => {
    renderWithSound(<GuestScreen code="PARTY" saveDelay={60_000} />)
    await screen.findByRole("heading", { name: copy.guest.title })
    addPrompt("Cats")

    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
    fireEvent(document, new Event("visibilitychange"))
    visibility.mockRestore()

    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Cats"]]))
  })

  it("doesn't save what's already saved", async () => {
    await renderOpenRoom()

    expect(savesSoFar()).toBe(0)
    expect(screen.queryByText(copy.guest.status.saving)).not.toBeInTheDocument()
  })

  it("brings back what this phone saved before", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    await screen.findByText(copy.guest.status.saved)

    // A reload: a new page, with the same localStorage.
    document.body.innerHTML = ""
    await renderOpenRoom()

    expect(await screen.findByText("Cats")).toBeInTheDocument()
    expect(screen.getByText(copy.guest.status.saved)).toBeInTheDocument()
  })

  it("hides the input once the phone's limit is reached", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    addPrompt("Mice")

    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.wordEntry.generateButton })).not.toBeInTheDocument()
    expect(screen.getByText(copy.guest.counter.limited(3, 3))).toBeInTheDocument()
  })

  // SB-108: a phone that adds prompts for players without a device too.
  describe("adding for someone without a device", () => {
    function sentPlayers() {
      const puts = fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT")
      return (JSON.parse(String(puts.at(-1)?.[1]?.body)) as { players?: number }).players
    }

    it("takes another player's share of the limit, and tells the server", async () => {
      await renderOpenRoom()
      fireEvent.click(screen.getByRole("button", { name: copy.guest.sharing.addButton }))

      expect(screen.getByText(copy.guest.counter.limited(0, 6))).toBeInTheDocument()
      for (const word of ["Cats", "Dogs", "Mice", "Owls"]) addPrompt(word)
      await waitFor(() => expect(phoneWords.get(sentPhoneId())).toHaveLength(4))
      expect(sentPlayers()).toBe(2)
      expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toBeInTheDocument()
    })

    it("can't go back to fewer players than its prompts need", async () => {
      await renderOpenRoom()
      fireEvent.click(screen.getByRole("button", { name: copy.guest.sharing.addButton }))
      for (const word of ["Cats", "Dogs", "Mice", "Owls"]) addPrompt(word)

      expect(screen.getByRole("button", { name: copy.stepper.decreaseLabel(copy.guest.sharing.stepperName) })).toBeDisabled()
    })

    it("comes back after a reload with enough players for what it sent", async () => {
      await renderOpenRoom()
      fireEvent.click(screen.getByRole("button", { name: copy.guest.sharing.addButton }))
      for (const word of ["Cats", "Dogs", "Mice", "Owls"]) addPrompt(word)
      await waitFor(() => expect(phoneWords.get(sentPhoneId())).toHaveLength(4))

      document.body.innerHTML = ""
      await renderOpenRoom()

      expect(await screen.findByText(copy.guest.counter.limited(4, 6))).toBeInTheDocument()
    })

    it("isn't offered when phones have no limit", async () => {
      room = { status: "open", wordLimit: 20, phoneWordLimit: null }
      await renderOpenRoom()

      expect(screen.queryByRole("button", { name: copy.guest.sharing.addButton })).not.toBeInTheDocument()
    })

    it("isn't offered with the sharedPhones flag off", async () => {
      setFlag("sharedPhones", false)
      await renderOpenRoom()

      expect(screen.queryByRole("button", { name: copy.guest.sharing.addButton })).not.toBeInTheDocument()
    })
  })

  it("generates a prompt on the first press, and adds it on the second", async () => {
    await renderOpenRoom()

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.generateButton }))
    const add = screen.getByRole("button", { name: copy.wordEntry.addGeneratedButton })
    expect(add).toHaveFocus()

    fireEvent.click(add)
    expect(screen.getAllByRole("listitem")).toHaveLength(1)
    expect(screen.getByRole("button", { name: copy.wordEntry.generateButton })).toHaveFocus()
  })

  it("highlights prompts another phone already sent, and stops saving", async () => {
    await renderOpenRoom()
    nextSendAnswer = { status: 409, body: { error: "duplicate-words", words: ["Cats"] } }
    addPrompt("Cats")

    expect(await screen.findByText(copy.guest.errors["duplicate-words"](["Cats"]))).toBeInTheDocument()
    expect(screen.getByRole("listitem")).toHaveClass("word-list__item--flagged")
    expect(savesSoFar()).toBe(1)
  })

  it("saves by itself once the other phone removes the duplicate", async () => {
    renderWithSound(<GuestScreen code="PARTY" saveDelay={0} recheckDelay={20} />)
    await screen.findByRole("heading", { name: copy.guest.title })
    phoneWords.set("another-phone", ["Cats"])
    nextSendAnswer = { status: 409, body: { error: "duplicate-words", words: ["Cats"] } }
    addPrompt("Cats")
    await screen.findByText(copy.guest.errors["duplicate-words"](["Cats"]))

    // The other phone removes it.
    phoneWords.delete("another-phone")
    nextSendAnswer = null

    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
    expect(screen.getByRole("listitem")).not.toHaveClass("word-list__item--flagged")
    expect([...phoneWords.values()]).toEqual([["Cats"]])
  })

  it("doesn't recheck a refusal only this phone can fix", async () => {
    renderWithSound(<GuestScreen code="PARTY" saveDelay={0} recheckDelay={20} />)
    await screen.findByRole("heading", { name: copy.guest.title })
    nextSendAnswer = { status: 400, body: { error: "too-many-words", phoneWordLimit: 3 } }
    addPrompt("Cats")
    await screen.findByText(copy.guest.errors["too-many-words"](3))

    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(savesSoFar()).toBe(1)
  })

  it("saves again once a highlighted prompt is changed", async () => {
    await renderOpenRoom()
    nextSendAnswer = { status: 409, body: { error: "duplicate-words", words: ["Cats"] } }
    addPrompt("Cats")
    await screen.findByText(copy.guest.errors["duplicate-words"](["Cats"]))
    nextSendAnswer = null

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toHaveValue("Cats")
    // Still says what to fix, until it's fixed.
    expect(screen.getByText(copy.guest.errors["duplicate-words"](["Cats"]))).toBeInTheDocument()
    saveEdit("Kittens")

    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Kittens"]]))
    expect(screen.queryByText(copy.guest.errors["duplicate-words"](["Cats"]))).not.toBeInTheDocument()
  })

  it("puts an edited prompt back in its place", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Cats", "Dogs"]]))

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    saveEdit("Kittens")

    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Kittens", "Dogs"]]))
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Kittens", "Dogs"])
  })

  it("sends nothing when an edit changes nothing", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Cats", "Dogs"]]))
    await screen.findByText(copy.guest.status.saved)
    const saves = savesSoFar()

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toHaveValue("Cats")
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.saveEditButton }))

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Cats", "Dogs"])
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(savesSoFar()).toBe(saves)
  })

  it("cancels an edit with its × or Escape, sending nothing", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    await screen.findByText(copy.guest.status.saved)
    const saves = savesSoFar()
    const input = () => screen.getByLabelText(copy.wordEntry.inputLabel)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.change(input(), { target: { value: "Kitt" } })
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.cancelEditButton }))
    expect(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") })).toBeInTheDocument()
    expect(input()).toHaveValue("")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.keyDown(input(), { key: "Escape" })
    expect(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") })).toBeInTheDocument()

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(savesSoFar()).toBe(saves)
  })

  it("without editInPlace, says which prompt is being changed, and sends nothing unchanged", async () => {
    setFlag("editInPlace", false)
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    await waitFor(() => expect([...phoneWords.values()]).toEqual([["Cats", "Dogs"]]))
    await screen.findByText(copy.guest.status.saved)
    const saves = savesSoFar()

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    expect(screen.getByText(copy.guest.editing("Cats"))).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.saveEditButton }))

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Cats", "Dogs"])
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(savesSoFar()).toBe(saves)
  })

  it("without editInPlace, cancels an edit with Cancel or Escape, sending nothing", async () => {
    setFlag("editInPlace", false)
    await renderOpenRoom()
    addPrompt("Cats")
    await screen.findByText(copy.guest.status.saved)
    const saves = savesSoFar()
    const input = screen.getByLabelText(copy.wordEntry.inputLabel)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.change(input, { target: { value: "Kitt" } })
    fireEvent.click(screen.getByRole("button", { name: copy.guest.cancelEditButton }))
    expect(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") })).toBeInTheDocument()
    expect(input).toHaveValue("")

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))
    fireEvent.keyDown(input, { key: "Escape" })
    expect(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") })).toBeInTheDocument()

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(savesSoFar()).toBe(saves)
  })

  it("explains a full bowl", async () => {
    await renderOpenRoom()
    nextSendAnswer = { status: 409, body: { error: "room-full", spaceLeft: 0 } }
    addPrompt("Cats")

    expect(await screen.findByText(copy.guest.errors["room-full"](0))).toBeInTheDocument()
  })

  it("offers Retry when saving fails, and keeps the list", async () => {
    await renderOpenRoom()
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    addPrompt("Cats")

    expect(await screen.findByText(copy.guest.status.failed)).toBeInTheDocument()
    expect(screen.getByText("Cats")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: copy.guest.retryButton }))

    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
    expect([...phoneWords.values()]).toEqual([["Cats"]])
  })

  it("locks the list's buttons while a save is on its way, but not typing", async () => {
    await renderOpenRoom()
    let releaseSave: () => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => {
      releaseSave = () => resolve(new Response(JSON.stringify({ words: ["Cats"] })))
    }))
    addPrompt("Cats")
    await waitFor(() => expect(savesSoFar()).toBe(1))

    fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: "Dogs" } })
    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toBeEnabled()
    expect(screen.getByRole("button", { name: copy.wordEntry.addButton })).toBeDisabled()
    expect(screen.getByRole("button", { name: copy.wordEntry.removeLabel })).toBeDisabled()
    expect(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") })).toBeDisabled()

    releaseSave()

    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: copy.wordEntry.addButton })).toBeEnabled()
    expect(screen.getByRole("button", { name: copy.wordEntry.removeLabel })).toBeEnabled()
  })

  it("locks once the host starts the game", async () => {
    await renderOpenRoom()
    room = { status: "closed", wordLimit: 20, phoneWordLimit: 3 }

    addPrompt("Cats")

    expect(await screen.findByRole("heading", { name: copy.guest.closed.title })).toBeInTheDocument()
  })

  it("says when the room is already closed", async () => {
    room = { status: "closed", wordLimit: 20, phoneWordLimit: 3 }
    renderWithSound(<GuestScreen code="PARTY" />)

    expect(await screen.findByRole("heading", { name: copy.guest.closed.title })).toBeInTheDocument()
  })

  it("offers another code when the room is closed", async () => {
    room = { status: "closed", wordLimit: 20, phoneWordLimit: 3 }
    const onJoin = vi.fn()
    renderWithSound(<GuestScreen code="PARTY" onJoin={onJoin} />)
    await screen.findByRole("heading", { name: copy.guest.closed.title })

    fireEvent.change(screen.getByLabelText(copy.joinCode.inputLabel), { target: { value: "kbmg" } })
    fireEvent.click(screen.getByRole("button", { name: copy.joinCode.button }))

    expect(onJoin).toHaveBeenCalledWith("KBMG")
  })

  it("offers another code when there's no such room", async () => {
    room = null
    renderWithSound(<GuestScreen code="PARTY" />)

    await screen.findByRole("heading", { name: copy.guest.notFound.title })

    expect(screen.getByLabelText(copy.joinCode.inputLabel)).toBeInTheDocument()
  })

  it("says when there's no such room", async () => {
    room = null
    renderWithSound(<GuestScreen code="PARTY" />)

    expect(await screen.findByRole("heading", { name: copy.guest.notFound.title })).toBeInTheDocument()
  })

  it("doesn't ask the server about a code that can't exist", () => {
    renderWithSound(<GuestScreen code="NO-1" />)

    expect(screen.getByRole("heading", { name: copy.guest.notFound.title })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("can try again when the server can't be reached", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    renderWithSound(<GuestScreen code="PARTY" />)
    await screen.findByRole("heading", { name: copy.guest.unreachable.title })

    fireEvent.click(screen.getByRole("button", { name: copy.guest.unreachable.retryButton }))

    expect(await screen.findByRole("heading", { name: copy.guest.title })).toBeInTheDocument()
  })

  describe("after the start screen's Join game", () => {
    it("offers Exit, in red, from the prompt page", async () => {
      renderWithSound(<GuestScreen code="PARTY" fromStart />)
      await screen.findByRole("heading", { name: copy.guest.title })

      expect(screen.getByRole("button", { name: copy.guest.exitButton })).toHaveClass("btn--danger")
      expect(screen.queryByRole("button", { name: copy.guest.returnButton })).not.toBeInTheDocument()
    })

    it.each([
      ["a closed room", { status: "closed", wordLimit: 20, phoneWordLimit: 3 }, copy.guest.closed.title],
      ["no such room", null, copy.guest.notFound.title],
    ] as const)("offers Return to start from %s", async (_name, found, title) => {
      room = found === null ? null : { ...found }
      renderWithSound(<GuestScreen code="PARTY" fromStart />)
      await screen.findByRole("heading", { name: title })

      expect(screen.getByRole("button", { name: copy.guest.returnButton })).toHaveClass("btn--secondary")
      // Another code is the main way forward here, so Join is solid.
      expect(screen.getByRole("button", { name: copy.joinCode.button })).toHaveClass("btn--primary")
    })

    it("offers it when the server can't be reached too", async () => {
      fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
      renderWithSound(<GuestScreen code="PARTY" fromStart />)
      await screen.findByRole("heading", { name: copy.guest.unreachable.title })

      expect(screen.getByRole("button", { name: copy.guest.returnButton })).toBeInTheDocument()
    })
  })

  it("doesn't offer the way back after a scanned QR code", async () => {
    await renderOpenRoom()

    expect(screen.queryByRole("button", { name: copy.guest.returnButton })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.guest.exitButton })).not.toBeInTheDocument()
  })
})
