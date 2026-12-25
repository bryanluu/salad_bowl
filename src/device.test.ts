import { describe, expect, it } from "vitest"
import { isPhone, trackPointer } from "./device.ts"

describe("isPhone", () => {
  it("is true for phones", () => {
    expect(isPhone("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1")).toBe(true)
    expect(isPhone("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")).toBe(true)
  })

  it("is false for tablets", () => {
    // An Android tablet leaves out "Mobile"; an iPad reports itself as a Mac.
    expect(isPhone("Mozilla/5.0 (Linux; Android 15; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(false)
    expect(isPhone("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15")).toBe(false)
  })

  it("is false for computers", () => {
    expect(isPhone("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(false)
    expect(isPhone("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(false)
  })
})

describe("trackPointer", () => {
  // jsdom has no PointerEvent: a MouseEvent with pointerType stands in.
  function pointer(type: string, pointerType: string): Event {
    return Object.assign(new MouseEvent(type, { bubbles: true }), { pointerType })
  }

  it("marks the page with the last pointer used, a finger or a cursor", () => {
    const root = document.createElement("div")
    const button = root.appendChild(document.createElement("button"))
    trackPointer(root)
    expect(root.dataset.pointer).toBeUndefined()

    button.dispatchEvent(pointer("pointerdown", "touch"))
    expect(root.dataset.pointer).toBe("touch")

    button.dispatchEvent(pointer("pointermove", "mouse"))
    expect(root.dataset.pointer).toBe("mouse")
  })
})
