import { afterEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import { renderWithSound } from "../test/renderWithSound.tsx"
import RoomPanel from "./RoomPanel.tsx"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { joinUrl } from "../rooms/joinUrl.ts"

const readyRoom: RoomState = { status: "ready", room: { code: "ABCD", hostToken: "secret" } }

afterEach(() => {
  vi.restoreAllMocks()
})

describe("RoomPanel", () => {
  it("shows the room code and its QR code", () => {
    renderWithSound(<RoomPanel state={readyRoom} />)

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: copy.wordEntry.room.qrLabel("ABCD") })).toBeInTheDocument()
  })

  it("has no join link to copy: guests join with the code", () => {
    renderWithSound(<RoomPanel state={readyRoom} />)

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.queryByText(joinUrl("ABCD"))).not.toBeInTheDocument()
  })

  it("copies the room code, not the link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    renderWithSound(<RoomPanel state={readyRoom} />)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyCodeLabel("ABCD") }))

    expect(writeText).toHaveBeenCalledWith("ABCD")
    expect(await screen.findByRole("button", { name: copy.wordEntry.room.copiedLabel })).toBeInTheDocument()
  })

  it("selects the code when copying is refused", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Not allowed"))
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    vi.spyOn(console, "warn").mockImplementation(() => { })
    renderWithSound(<RoomPanel state={readyRoom} />)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyCodeLabel("ABCD") }))

    await waitFor(() => expect(window.getSelection()?.toString()).toBe("ABCD"))
    expect(screen.getByRole("button", { name: copy.wordEntry.room.copyCodeLabel("ABCD") })).toBeInTheDocument()
  })
})
