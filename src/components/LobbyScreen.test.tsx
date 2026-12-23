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

// Answers the polls with this many prompts, and Start game with these.
function serverWith(wordCount: number, words: string[] = []) {
  fetchMock.mockImplementation((_url: string, init?: RequestInit) => Promise.resolve(
    init?.method === "POST" ? closeAnswer(words) : roomAnswer(wordCount),
  ))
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
})
