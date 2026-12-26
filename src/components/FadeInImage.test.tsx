import { describe, expect, it } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import FadeInImage from "./FadeInImage.tsx"

describe("FadeInImage", () => {
  it("holds its slot as loading until the image arrives", () => {
    render(<FadeInImage slotClassName="game-start__logo" src="logo.svg" alt="Logo" />)
    const image = screen.getByAltText("Logo")
    const slot = image.parentElement
    expect(slot).toHaveClass("image-slot", "game-start__logo")
    expect(slot).toHaveAttribute("data-loaded", "false")

    fireEvent.load(image)

    expect(slot).toHaveAttribute("data-loaded", "true")
  })
})
