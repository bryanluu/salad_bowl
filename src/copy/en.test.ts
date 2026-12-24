import { describe, expect, it } from "vitest"
import { copy } from "./en.ts"

describe("word counters", () => {
  it("counts the host's bowl toward its size", () => {
    expect(copy.wordEntry.counter(3, 20)).toBe("3 of 20 in the bowl")
  })

  it("shows a phone's limit as a maximum", () => {
    const { limited } = copy.guest.counter
    expect(limited(0, 5)).toBe("Up to 5 prompts")
    expect(limited(0, 1)).toBe("Up to 1 prompt")
    expect(limited(3, 5)).toBe("3 added · max 5")
    expect(limited(5, 5)).toBe("5 added · max reached")
  })

  it("counts down the bowl's space without a limit", () => {
    const { open } = copy.guest.counter
    expect(open(0, 17)).toBe("Room for 17 prompts")
    expect(open(0, 1)).toBe("Room for 1 prompt")
    expect(open(3, 17)).toBe("3 added · 14 spots left")
    expect(open(3, 4)).toBe("3 added · 1 spot left")
    expect(open(3, 3)).toBe("3 added · bowl full")
    expect(open(0, 0)).toBe("Bowl full")
  })
})

describe("prompts left in a turn", () => {
  it("says prompt for one", () => {
    expect(copy.gameplay.wordsLeft(2)).toBe("2 prompts left")
    expect(copy.gameplay.wordsLeft(1)).toBe("1 prompt left")
    expect(copy.gameplay.wordsLeft(0)).toBe("0 prompts left")
  })
})

describe("duplicate message", () => {
  it("lists the prompts", () => {
    const message = copy.guest.errors["duplicate-words"]
    expect(message(["Cats"])).toBe('Someone already tossed in "Cats". Swap it for something else.')
    expect(message(["Cats", "Dogs", "Mice"])).toBe('Someone already tossed in "Cats", "Dogs" and "Mice". Swap them for something else.')
  })
})

describe("the turn curtain's button", () => {
  // jsdom has no touch screen, so this is the mouse wording; on a touch
  // screen it says "Double-tap" and "Tap again".
  it("asks for a double click, then one more", () => {
    expect(copy.gameplay.turnCurtain.goButton(false)).toBe("Double-click to go")
    expect(copy.gameplay.turnCurtain.goButton(true)).toBe("Double-click to continue")
    expect(copy.gameplay.turnCurtain.pressAgainButton(false)).toBe("Click again to go")
    expect(copy.gameplay.turnCurtain.pressAgainButton(true)).toBe("Click again to continue")
  })

  it("lists tied teams with \"and\"", () => {
    const { results } = copy.gameplay.scoreboard
    expect(results.preliminary(["Red", "Blue"]).join("")).toBe("Red and Blue are tied.")
    expect(results.final(["Red", "Blue", "Green"]).join("")).toBe("Red, Blue and Green tied...")
    expect(results.final(["Red"]).join("")).toBe("Red wins! 🎉")
  })
})
