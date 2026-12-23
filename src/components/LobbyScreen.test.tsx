import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import LobbyScreen from "./LobbyScreen.tsx"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"

const fetchMock = vi.fn()
const readyRoom: RoomState = { status: "ready", room: { code: "ABCD", hostToken: "secret" } }

function roomAnswer(wordCount: number) {
  const room = { code: "ABCD", status: "open", wordLimit: 20, phoneWordLimit: 5, wordCount }
  return new Response(JSON.stringify(room))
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
  it("says the room is being set up, without checking for prompts", () => {
    render(<LobbyScreen room={{ status: "creating" }} />)

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows the room and how many prompts are in", async () => {
    fetchMock.mockResolvedValue(roomAnswer(7))
    render(<LobbyScreen room={readyRoom} />)

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByText(copy.lobby.checking)).toBeInTheDocument()
    expect(await screen.findByText(copy.lobby.count(7, 20))).toBeInTheDocument()
  })

  it("says when the server can't be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    render(<LobbyScreen room={readyRoom} />)

    expect(await screen.findByText(copy.lobby.unreachable)).toBeInTheDocument()
  })
})
