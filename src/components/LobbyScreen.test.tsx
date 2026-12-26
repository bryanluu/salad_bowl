import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import LobbyScreen from "./LobbyScreen.tsx"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"
import { answerQuestion, openQuestion } from "../test/dialog.ts"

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

function renderLobby(room: RoomState = readyRoom, withoutDevice?: { players: number, limited: boolean }) {
  const onStart = vi.fn()
  const onAddHere = vi.fn()
  const view = renderWithSound(
    <LobbyScreen room={room} onStart={onStart} onAddHere={onAddHere} withoutDevice={withoutDevice} />,
  )
  return { onStart, onAddHere, ...view }
}

// "Start game", or "Start game anyway" while the bowl isn't full.
const startButton = () => screen.getByRole("button", { name: /^Start game/ })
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
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe("LobbyScreen", () => {
  it("says the room is being set up, in the ready lobby's layout, without checking for prompts", () => {
    renderLobby({ status: "creating" })

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
    // Everything the ready lobby has, so nothing moves when it's ready, but
    // nothing works yet: My prompts and Start game wait for the room.
    expect(screen.getByRole("tab", { name: copy.lobby.tabs.join })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: copy.lobby.tabs.own })).toBeDisabled()
    expect(screen.getByText(copy.wordEntry.room.codeLabel)).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("offers Cancel game, while the room is set up and once it's ready", () => {
    const onCancel = vi.fn()
    const creating = renderWithSound(
      <LobbyScreen room={{ status: "creating" }} onStart={vi.fn()} onAddHere={vi.fn()} onCancel={onCancel} />,
    )
    fireEvent.click(screen.getByRole("button", { name: copy.lobby.cancelButton }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    creating.unmount()

    serverWith(3)
    renderWithSound(<LobbyScreen room={readyRoom} onStart={vi.fn()} onAddHere={vi.fn()} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole("button", { name: copy.lobby.cancelButton }))
    expect(onCancel).toHaveBeenCalledTimes(2)
  })

  it("shows the room and how many prompts are in", async () => {
    serverWith(7)
    renderLobby()

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByText(copy.lobby.checking)).toBeInTheDocument()
    expect(startButton()).toBeDisabled()
    // Until the count is in, it looks short (white), not green.
    expect(startButton()).toHaveTextContent(copy.lobby.startAnywayButton)
    expect(startButton()).toHaveClass("btn--outline")
    expect(await screen.findByText(copy.lobby.count(7, 20))).toBeInTheDocument()
    expect(startButton()).toBeEnabled()
  })

  it("offers this phone when the server was never reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const { onAddHere } = renderLobby()

    expect(await screen.findByText(copy.lobby.unreachable)).toBeInTheDocument()
    const button = screen.getByRole("button", { name: copy.lobby.addHereButton })
    expect(button).toHaveAccessibleDescription(copy.lobby.addHereNote)
    fireEvent.click(button)
    answerQuestion(true, copy.lobby.addHereConfirm)

    expect(onAddHere).toHaveBeenCalled()
  })

  it("doesn't offer this phone for a failed check once a count came back", async () => {
    serverWith(3)
    renderLobby()
    await screen.findByText(copy.lobby.count(3, 20))
    // Then the server goes quiet.
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))

    await screen.findByText(copy.lobby.unreachable, {}, { timeout: 6000 })

    expect(screen.queryByRole("button", { name: copy.lobby.addHereButton })).not.toBeInTheDocument()
  }, 8000)

  it("keeps the lobby when the host says no to filling the bowl here", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    const { onAddHere } = renderLobby()

    fireEvent.click(await screen.findByRole("button", { name: copy.lobby.addHereButton }))
    answerQuestion(false, copy.lobby.addHereConfirm)

    expect(onAddHere).not.toHaveBeenCalled()
  })

  it("closes the room and starts with its prompts when the bowl is full", async () => {
    serverWith(20, ["Apple", "Banana"])
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(20, 20))

    fireEvent.click(startButton())

    await waitFor(() => expect(onStart).toHaveBeenCalledWith(["Apple", "Banana"]))
    expect(openQuestion()).toBeNull()
    const [url, init] = closeCalls()[0]
    expect(url).toBe("https://api.example/rooms/ABCD/close")
    expect(init.headers).toEqual({ Authorization: "Bearer secret" })
  })

  it("says Start game anyway, in outline, while the bowl isn't full", async () => {
    serverWith(17)
    renderLobby()

    const button = await screen.findByRole("button", { name: copy.lobby.startAnywayButton })

    expect(button).toHaveClass("btn--outline")
  })

  it("says Start game, in solid green, once the bowl is full", async () => {
    serverWith(20)
    renderLobby()

    const button = await screen.findByRole("button", { name: copy.lobby.startButton })

    expect(button).toHaveClass("btn--primary")
  })

  it("asks before starting with a short bowl", async () => {
    serverWith(17, ["Apple"])
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(17, 20))

    fireEvent.click(startButton())
    answerQuestion(true, copy.lobby.startShortConfirm(17, 20))

    await waitFor(() => expect(onStart).toHaveBeenCalledWith(["Apple"]))
  })

  it("keeps waiting when the host says no to a short bowl", async () => {
    serverWith(17)
    const { onStart } = renderLobby()
    await screen.findByText(copy.lobby.count(17, 20))

    fireEvent.click(startButton())
    answerQuestion(false)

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
    answerQuestion(true)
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

  it("loads the host's own prompts before their tab opens", async () => {
    serverWith(3)
    renderLobby()

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/words"))).toBe(true))
    // Ready, but hidden behind the Join code tab.
    expect(screen.queryByLabelText(copy.wordEntry.inputLabel)).not.toBeVisible()
    openOwnPrompts()
    expect(screen.getByLabelText(copy.wordEntry.inputLabel)).toBeVisible()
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
    expect(await screen.findByText(copy.guest.status.saved)).toBeInTheDocument()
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

// SB-113: setup said some players have no device.
describe("LobbyScreen players without a device", () => {
  beforeEach(() => serverWith(3))

  it("says how their prompts get in, under the count", async () => {
    renderLobby(readyRoom, { players: 1, limited: true })

    expect(await screen.findByText(copy.lobby.withoutDevice(1, true))).toBeInTheDocument()
    expect(copy.lobby.withoutDevice(1, true)).toContain(copy.guest.sharing.addButton)
  })

  it("says anyone can add theirs when devices aren't limited", async () => {
    renderLobby(readyRoom, { players: 2, limited: false })

    expect(await screen.findByText(copy.lobby.withoutDevice(2, false))).toBeInTheDocument()
  })

  it("says nothing when everyone has a device", async () => {
    renderLobby(readyRoom, { players: 0, limited: true })

    await screen.findByText(copy.lobby.count(3, 20))
    expect(screen.queryByText(/no device/)).not.toBeInTheDocument()
  })
})
