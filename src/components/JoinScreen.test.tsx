import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, within } from "@testing-library/react"
import JoinScreen from "./JoinScreen.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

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

async function renderOpenRoom() {
  renderWithSound(<JoinScreen code="PARTY" />)
  await screen.findByRole("heading", { name: copy.join.title })
}

function addPrompt(word: string) {
  fireEvent.change(screen.getByLabelText(copy.wordEntry.inputLabel), { target: { value: word } })
  fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))
}

function sendButton() {
  return screen.getByRole("button", { name: copy.join.sendButton })
}

describe("JoinScreen", () => {
  it("shows the room and counts against the phone's limit", async () => {
    await renderOpenRoom()

    expect(screen.getByText(copy.join.roomLabel("PARTY"))).toBeInTheDocument()
    expect(screen.getByText(copy.wordEntry.counter(0, 3))).toBeInTheDocument()
    expect(sendButton()).toBeDisabled()
  })

  it("counts against the space left in the bowl when phones have no limit", async () => {
    room = { status: "open", wordLimit: 20, phoneWordLimit: null }
    phoneWords.set("another-phone", ["Cats", "Dogs", "Mice"])
    await renderOpenRoom()

    expect(screen.getByText(copy.wordEntry.counter(0, 17))).toBeInTheDocument()
  })

  it("sends the list and says so", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    expect(screen.getByText(copy.join.status.unsent)).toBeInTheDocument()

    fireEvent.click(sendButton())

    expect(await screen.findByText(copy.join.status.sent)).toBeInTheDocument()
    expect([...phoneWords.values()]).toEqual([["Cats", "Dogs"]])
    expect(sendButton()).toBeDisabled()
  })

  it("brings back what this phone sent before", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    fireEvent.click(sendButton())
    await screen.findByText(copy.join.status.sent)

    // A reload: a new page, with the same localStorage.
    document.body.innerHTML = ""
    await renderOpenRoom()

    expect(await screen.findByText("Cats")).toBeInTheDocument()
    expect(screen.getByText(copy.join.status.sent)).toBeInTheDocument()
  })

  it("moves to + after generating, then back to Generate after adding", async () => {
    await renderOpenRoom()
    const generateButton = screen.getByRole("button", { name: copy.wordEntry.generateButton })
    const addButton = screen.getByRole("button", { name: copy.wordEntry.addButton })

    fireEvent.click(generateButton)
    expect(addButton).toHaveFocus()

    fireEvent.click(addButton)
    expect(generateButton).toHaveFocus()
  })

  it("moves to Send once the phone's limit is reached", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    addPrompt("Mice")

    expect(sendButton()).toHaveFocus()
  })

  it("hides the input once the phone's limit is reached", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    addPrompt("Mice")

    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.wordEntry.generateButton })).not.toBeInTheDocument()
    expect(screen.getByText(copy.wordEntry.counter(3, 3))).toBeInTheDocument()
  })

  it("highlights prompts another phone already sent", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    addPrompt("Dogs")
    nextSendAnswer = { status: 409, body: { error: "duplicate-words", words: ["Cats"] } }

    fireEvent.click(sendButton())

    expect(await screen.findByText(copy.join.errors["duplicate-words"](["Cats"]))).toBeInTheDocument()
    const [cats, dogs] = screen.getAllByRole("listitem")
    expect(cats).toHaveClass("word-list__item--flagged")
    expect(dogs).not.toHaveClass("word-list__item--flagged")

    // Removing it clears the message and the highlight.
    fireEvent.click(within(cats).getByRole("button", { name: copy.wordEntry.removeLabel }))
    expect(screen.queryByText(copy.join.errors["duplicate-words"](["Cats"]))).not.toBeInTheDocument()
    expect(screen.getByText(copy.join.status.unsent)).toBeInTheDocument()
  })

  it("lets a highlighted prompt be changed by tapping it", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    nextSendAnswer = { status: 409, body: { error: "duplicate-words", words: ["Cats"] } }
    fireEvent.click(sendButton())
    await screen.findByText(copy.join.errors["duplicate-words"](["Cats"]))

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.editLabel("Cats") }))

    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toHaveValue("Cats")
    expect(screen.queryAllByRole("listitem")).toHaveLength(0)
    expect(screen.queryByText(copy.join.errors["duplicate-words"](["Cats"]))).not.toBeInTheDocument()
  })

  it("explains a full bowl", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    nextSendAnswer = { status: 409, body: { error: "room-full", spaceLeft: 0 } }

    fireEvent.click(sendButton())

    expect(await screen.findByText(copy.join.errors["room-full"](0))).toBeInTheDocument()
  })

  it("asks to try again when sending fails", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))

    fireEvent.click(sendButton())

    expect(await screen.findByText(copy.join.errors.unreachable)).toBeInTheDocument()
    expect(sendButton()).toBeEnabled()
  })

  it("locks once the host starts the game", async () => {
    await renderOpenRoom()
    addPrompt("Cats")
    room = { status: "closed", wordLimit: 20, phoneWordLimit: 3 }

    fireEvent.click(sendButton())

    expect(await screen.findByRole("heading", { name: copy.join.closed.title })).toBeInTheDocument()
  })

  it("says when the room is already closed", async () => {
    room = { status: "closed", wordLimit: 20, phoneWordLimit: 3 }
    renderWithSound(<JoinScreen code="PARTY" />)

    expect(await screen.findByRole("heading", { name: copy.join.closed.title })).toBeInTheDocument()
  })

  it("says when there's no such room", async () => {
    room = null
    renderWithSound(<JoinScreen code="PARTY" />)

    expect(await screen.findByRole("heading", { name: copy.join.notFound.title })).toBeInTheDocument()
  })

  it("doesn't ask the server about a code that can't exist", () => {
    renderWithSound(<JoinScreen code="NO-1" />)

    expect(screen.getByRole("heading", { name: copy.join.notFound.title })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("can try again when the server can't be reached", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    renderWithSound(<JoinScreen code="PARTY" />)
    await screen.findByRole("heading", { name: copy.join.unreachable.title })

    fireEvent.click(screen.getByRole("button", { name: copy.join.unreachable.retryButton }))

    expect(await screen.findByRole("heading", { name: copy.join.title })).toBeInTheDocument()
  })
})
