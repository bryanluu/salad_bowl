import { describe, expect, it, vi } from "vitest"
import { screen } from "@testing-library/react"
import StartScreen from "./StartScreen.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

describe("StartScreen", () => {
  it("describes the logo for screen readers", () => {
    renderWithSound(<StartScreen onStart={vi.fn()} />)

    expect(screen.getByRole("img", { name: copy.start.logoAlt })).toBeInTheDocument()
  })
})
