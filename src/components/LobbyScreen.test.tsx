import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import LobbyScreen from "./LobbyScreen.tsx"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

const fetchMock = vi.fn()
const readyRoom: RoomState = { status: "ready", room: { code: "ABCD", hostToken: "secret" } }

function roomAnswer(wordCount: number, wordLimit = 20) {
  const room = { code: "ABCD", status: "open", wordLimit, phoneWordLimit: 5, wordCount }
  return new Response(JSON.stringify(room))
}

function closeAnswer(words: string[]) {
  return new Response(JSON.stringify({ status: "closed", words }))
}

// Answers the polls with this many prompts, and Start game with these. The
// host's own prompts start empty and are saved as sent.
function serverWith(wordCount: number, words: string[] = []) {
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === "POST") return Promise.resolve(closeAnswer(words))
    if (url.endsWith("/words")) {
      const sent = init?.method === "PUT" ? JSON.parse(String(init.body)).words : []
      return Promise.resolve(new Response(JSON.stringify({ words: sent })))
    }
    return Promise.resolve(roomAnswer(wordCount))
  })
}

function renderLobby(room: RoomState = readyRoom) {
  const onStart = vi.fn()
  const onAddHere = vi.fn()
  const view = renderWithSound(
    <LobbyScreen room={room} minWordsPerTeam={1} teamCount={2} onStart={onStart} onAddHere={onAddHere} />,
  )
  return { onStart, onAddHere, ...view }
}

const startButton = () => screen.getByRole("button", { name: copy.lobby.startButton })
const closeCalls = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")
const putCalls = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT")

const tab = (name: string) => screen.getByRole("tab", { name })

function openOwnPrompts() {
  fireEvent.click(tab(copy.lobby.tabs.own))
}

async function addOwnPrompt(word: string) {
  fireEvent.change(await screen.findByLabelText(copy.wordEntry.inputLabel), { target: { value: word } })
  fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.addButton }))
}

beforeEach(() => {
  vi.stubEnv("VITE_API_URL", "https://api.example")
  vi.stubGlobal("fetch", fetchMock)
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(window, "confirm").mockReturnValue(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe("LobbyScreen", () => {
  it("says the room is being set up, without checking for prompts", () => {
    renderLobby({ status: "creating" })

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: copy.lobby.startButton })).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows the room and how many prompts are in", async () => {
    serverWith(7)
    renderLobby()

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByText(copy.lobby.checking)).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    expect(await screen.findByText(copy.lobby.count(7, 20))).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
  })

  it("says when the server can't be reached, and offers this phone instead", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const { onAddHere } = renderLobby()

    expect(await screen.findByText(copy.lobby.unreachable)).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: copy.lobby.addHereButton }))

    expect(onAddHere).toHaveBeenCalled()
  })

  it("needs a prompt per team to start", async () => {
    serverWith(1)
    renderLobby()

    expect(await screen.findByText(copy.lobby.count(1, 20))).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    expect(startButton()).toHaveAccessibleDescription(copy.lobby.tooFew(2, 1))
  })

  it("needs more when the host raised the minimum", async () => {
    serverWith(5)
    renderWithSound(
      <LobbyScreen room={readyRoom} minWordsPerTeam={3} teamCount={2} onStart={vi.fn()} onAddHere={vi.fn()} />,
    )

    expect(await screen.findByText(copy.lobby.count(5, 20))).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    expect(startButton()).toHaveAccessibleDescription(copy.lobby.tooFew(6, 3))
  })

  it("closes the room and starts with its prompts when the bowl is full", async () => {
    serverWith(20, ["Apple", "Banana"])
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(20, 20))

    fireEvent.click(startButton())

    await waitFor(() => expect(onStart).toHaveBeenCalledWith(["Apple", "Banana"]))
    expect(window.confirm).not.toHaveBeenCalled()
    const [url, init] = closeCalls()[0]
    expect(url).toBe("https://api.example/rooms/ABCD/close")
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
  })

  it("asks before starting with a short bowl", async () => {
    serverWith(17, ["Apple"])
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(17, 20))

    fireEvent.click(startButton())

    expect(window.confirm).toHaveBeenCalledWith(copy.lobby.startShortConfirm(17, 20))
    await waitFor(() => expect(onStart).toHaveBeenCalledWith(["Apple"]))
  })

  it("keeps waiting when the host says no to a short bowl", async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    serverWith(17)
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(17, 20))

    fireEvent.click(startButton())

    expect(closeCalls()).toHaveLength(0)
    expect(onStart).not.toHaveBeenCalled()
  })

  it("lets the host try again, or use this phone, when starting fails", async () => {
    serverWith(20)
    const { onStart, onAddHere } = renderLobby()
    await screen.findByText(copy.lobby.count(20, 20))
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    fireEvent.click(startButton())

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.lobby.startFailed)
    expect(onStart).not.toHaveBeenCalled()
    expect(startButton()).toBeEnabled()

    fireEvent.click(screen.getByRole("button", { name: copy.lobby.addHereButton }))
    expect(onAddHere).toHaveBeenCalled()
  })

  it("doesn't start a game once the host has left the lobby", async () => {
    serverWith(20)
    const { onStart, unmount } = renderLobby()
    await screen.findByText(copy.lobby.count(20, 20))
    let answerClose: (response: Response) => void = () => {}
    fetchMock.mockReturnValue(new Promise((resolve) => { answerClose = resolve }))

    fireEvent.click(startButton())
    expect(screen.getByRole("button", { name: copy.lobby.starting })).toBeDisabled()
    unmount()
    answerClose(closeAnswer(["Apple"]))

    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(onStart).not.toHaveBeenCalled()
  })

  it("leaves the host's own prompts closed, without loading them", async () => {
    serverWith(3)
    renderLobby()
    await screen.findByText(copy.lobby.count(3, 20))

    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/words"))).toBe(false)
  })

  it("sends the host's own prompts to the room like a guest's", async () => {
    serverWith(3)
    renderLobby()
    openOwnPrompts()

    await addOwnPrompt("Pineapple")

    await waitFor(() => expect(putCalls()).toHaveLength(1), { timeout: 3000 })
    const [url, init] = putCalls()[0]
    expect(url).toMatch(/^https:\/\/api\.example\/rooms\/ABCD\/phones\/.+\/words$/)
    expect(JSON.parse(init.body)).toEqual({ words: ["Pineapple"] })
    expect(await screen.findByText(copy.join.status.saved)).toBeInTheDocument()
  })

  it("waits for the host's own prompts to save before starting", async () => {
    serverWith(20)
    renderLobby()
    await screen.findByText(copy.lobby.count(20, 20))
    openOwnPrompts()

    await addOwnPrompt("Pineapple")

    expect(startButton()).toBeDisabled()
    expect(startButton()).toHaveAccessibleDescription(copy.lobby.savingOwn)
    await waitFor(() => expect(startButton()).toBeEnabled(), { timeout: 3000 })
  })

  it("opens on the join code, and never shows it beside the host's prompts", async () => {
    serverWith(3)
    renderLobby()

    expect(tab(copy.lobby.tabs.join)).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("img", { name: copy.wordEntry.room.qrLabel("ABCD") })).toBeVisible()

    openOwnPrompts()

    expect(await screen.findByLabelText(copy.wordEntry.inputLabel)).toBeVisible()
    expect(screen.queryByRole("img", { name: copy.wordEntry.room.qrLabel("ABCD") })).not.toBeInTheDocument()
    // The count and Start game show on both tabs.
    expect(screen.getByText(copy.lobby.count(3, 20))).toBeInTheDocument()
    expect(startButton()).toBeInTheDocument()
  })

  it("keeps the host's prompts when switching back to the join code", async () => {
    serverWith(3)
    renderLobby()
    openOwnPrompts()
    await addOwnPrompt("Pineapple")

    fireEvent.click(tab(copy.lobby.tabs.join))
    openOwnPrompts()

    expect(screen.getByText("Pineapple")).toBeInTheDocument()
  })

  it("moves between tabs with the arrow keys", () => {
    serverWith(3)
    renderLobby()

    fireEvent.keyDown(tab(copy.lobby.tabs.join), { key: "ArrowRight" })

    expect(tab(copy.lobby.tabs.own)).toHaveAttribute("aria-selected", "true")
    expect(tab(copy.lobby.tabs.own)).toHaveFocus()
    fireEvent.keyDown(tab(copy.lobby.tabs.own), { key: "ArrowRight" })
    expect(tab(copy.lobby.tabs.join)).toHaveFocus()
  })

  it("counts the host's own prompts as soon as they're saved", async () => {
    // A room with 3 prompts from guests, plus whatever the host sends.
    let ownWords: string[] = []
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/words")) {
        if (init?.method === "PUT") ownWords = JSON.parse(String(init.body)).words
        return Promise.resolve(new Response(JSON.stringify({ words: ownWords })))
      }
      return Promise.resolve(roomAnswer(3 + ownWords.length))
    })
    renderLobby()
    await screen.findByText(copy.lobby.count(3, 20))
    openOwnPrompts()

    await addOwnPrompt("Pineapple")

    // Well before the next poll, 5 seconds after the first.
    expect(await screen.findByText(copy.lobby.count(4, 20), {}, { timeout: 2500 })).toBeInTheDocument()
  })
})
