import { afterEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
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
    render(<RoomPanel state={readyRoom} />)

    expect(screen.getByText("ABCD")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: copy.wordEntry.room.qrLabel("ABCD") })).toBeInTheDocument()
  })

  it("shows the join link as text", () => {
    render(<RoomPanel state={readyRoom} />)

    const link = screen.getByLabelText(copy.wordEntry.room.joinLinkLabel)
    expect(link).toHaveValue(joinUrl("ABCD"))
    expect(link).toHaveAttribute("readonly")
  })

  it("copies the join link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    render(<RoomPanel state={readyRoom} />)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel }))

    expect(writeText).toHaveBeenCalledWith(joinUrl("ABCD"))
    expect(await screen.findByRole("button", { name: copy.wordEntry.room.copiedLabel })).toBeInTheDocument()
  })

  it("selects the join link when copying is refused", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Not allowed"))
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    render(<RoomPanel state={readyRoom} />)
    const link = screen.getByLabelText<HTMLInputElement>(copy.wordEntry.room.joinLinkLabel)

    fireEvent.click(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel }))

    await waitFor(() => expect(link.selectionEnd).toBe(link.value.length))
    expect(link.selectionStart).toBe(0)
    expect(screen.getByRole("button", { name: copy.wordEntry.room.copyLinkLabel })).toBeInTheDocument()
  })
})
