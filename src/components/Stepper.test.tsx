import { describe, expect, it, vi } from "vitest"
import { fireEvent, screen } from "@testing-library/react"
import Stepper from "./Stepper.tsx"
import { copy } from "../copy/en.ts"
import { renderWithSound } from "../test/renderWithSound.tsx"

function renderStepper(props: Partial<Parameters<typeof Stepper>[0]> = {}) {
  const onChange = vi.fn()
  renderWithSound(<Stepper label="timer" value={60} min={15} max={300} step={15} onChange={onChange} {...props} />)
  return onChange
}

function field() {
  return screen.getByRole("textbox", { name: copy.stepper.valueLabel("timer") })
}

function type(text: string) {
  fireEvent.focus(field())
  fireEvent.change(field(), { target: { value: text } })
}

describe("Stepper", () => {
  it("steps with its buttons", () => {
    const onChange = renderStepper()
    fireEvent.click(screen.getByRole("button", { name: copy.stepper.increaseLabel("timer") }))
    fireEvent.click(screen.getByRole("button", { name: copy.stepper.decreaseLabel("timer") }))

    expect(onChange.mock.calls).toEqual([[75], [45]])
  })

  it("shows the value and its unit", () => {
    renderStepper({ unit: "s" })

    expect(field()).toHaveValue("60")
    expect(screen.getByText("s")).toBeInTheDocument()
  })

  it("takes a typed number when the field is left", () => {
    const onChange = renderStepper()
    type("90")
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.blur(field())

    expect(onChange).toHaveBeenCalledWith(90)
  })

  it("finishes on Enter, without submitting the form around it", () => {
    const onSubmit = vi.fn((e: Event) => e.preventDefault())
    const onChange = vi.fn()
    renderWithSound(
      <form onSubmit={(e) => onSubmit(e.nativeEvent)}>
        <Stepper label="timer" value={60} min={15} max={300} step={15} onChange={onChange} />
      </form>,
    )
    field().focus()
    fireEvent.change(field(), { target: { value: "120" } })
    fireEvent.keyDown(field(), { key: "Enter" })

    expect(onChange).toHaveBeenCalledWith(120)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("keeps a typed number within its limits", () => {
    const onChange = renderStepper()
    type("900")
    fireEvent.blur(field())
    type("1")
    fireEvent.blur(field())

    expect(onChange.mock.calls).toEqual([[300], [15]])
  })

  it("rounds a typed number to its step", () => {
    const onChange = renderStepper()
    type("50")
    fireEvent.blur(field())

    expect(onChange).toHaveBeenCalledWith(45)
  })

  it("goes back to the value when left blank", () => {
    const onChange = renderStepper()
    type("")
    fireEvent.blur(field())

    expect(onChange).not.toHaveBeenCalled()
    expect(field()).toHaveValue("60")
  })

  it("takes only digits", () => {
    renderStepper()
    type("4a5")

    expect(field()).toHaveValue("45")
  })
})
