import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, act } from "@testing-library/react"
import { SoundProvider, useSoundEffects } from "./useSoundEffects.tsx"
import { soundLevels, sounds, type SoundName } from "../sounds.ts"
import { fakeSampleRate, fakeSilentSamples, installFakeAudio, settleAudio, type FakeAudio } from "../test/fakeAudio.ts"

let audio: FakeAudio
// What the ask button's dialogs answered.
let answers: boolean[] = []

// The tests drive the hook through real buttons, pointing "play" at the
// sound under test via this module-level selector.
let soundToPlay: SoundName = "tap"

function ControlPanel() {
  const { play, stop, setSoundOn, soundOn, ask } = useSoundEffects()
  return (
    <>
      <span data-testid="sound-on">{String(soundOn)}</span>
      <button data-testid="play" type="button" onClick={() => play(soundToPlay)}>{soundToPlay}</button>
      <button data-testid="stop" type="button" onClick={() => stop(soundToPlay)}>stop</button>
      <button data-testid="toggle" type="button" onClick={() => setSoundOn(!soundOn)}>toggle</button>
      <button data-testid="ask" type="button" onClick={() => ask("Sure?", soundToPlay, (yes) => { answers.push(yes) })}>ask</button>
    </>
  )
}

// Renders and lets every sound load (fetch, then decode).
async function renderLoaded() {
  soundToPlay = "tap"
  const view = render(
    <SoundProvider>
      <ControlPanel />
    </SoundProvider>,
  )
  await settleAudio()
  return view
}

function context() {
  return audio.contexts[audio.contexts.length - 1]
}

function started() {
  return audio.started
}

function gesture() {
  fireEvent.pointerDown(window)
}

function play(name: SoundName) {
  soundToPlay = name
  fireEvent.click(screen.getByTestId("play"))
}

describe("useSoundEffects", () => {
  beforeEach(() => {
    audio = installFakeAudio()
    answers = []
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("loads every sound once, when the app opens, before any gesture", async () => {
    await renderLoaded()

    expect(fetch).toHaveBeenCalledTimes(Object.keys(sounds).length)
    expect(audio.started).toHaveLength(0)
    // No audio context yet: browsers only allow one to start in a gesture.
    expect(audio.contexts).toHaveLength(0)
  })

  it("asks Safari for ambient sound: it mixes with music and respects the silent switch", async () => {
    const audioSession = { type: "auto" }
    vi.stubGlobal("navigator", { ...navigator, audioSession })

    await renderLoaded()

    expect(audioSession.type).toBe("ambient")
  })

  it("plays nothing before a user gesture, and plays after one", async () => {
    await renderLoaded()

    play("tap") // no gesture yet
    expect(audio.contexts).toHaveLength(0)

    gesture()
    play("tap")
    expect(started()).toHaveLength(1)
  })

  it("starts audio in the gesture, before the press's own sound", async () => {
    await renderLoaded()

    gesture()

    expect(context().resume).toHaveBeenCalledTimes(1)
  })

  it("also starts on a keyboard gesture", async () => {
    await renderLoaded()

    fireEvent.keyDown(window, { key: "Enter" })
    play("tap")

    expect(started()).toHaveLength(1)
  })

  it("wakes audio again on the next press after iOS suspends it", async () => {
    await renderLoaded()
    gesture()
    await act(async () => { await Promise.resolve() })
    expect(context().state).toBe("running")

    // Back from the background: iOS has interrupted the audio.
    context().state = "interrupted" as AudioContextState
    gesture()

    expect(context().resume).toHaveBeenCalledTimes(2)
    expect(audio.contexts).toHaveLength(1)
  })

  it("starts each sound past its file's leading silence", async () => {
    await renderLoaded()
    gesture()

    play("tick")

    // The fake files' silence, less the 5 ms lead-in that keeps the attack.
    expect(started()[0].startedAt?.[0]).toBe(0)
    expect(started()[0].startedAt?.[1]).toBeCloseTo(fakeSilentSamples / fakeSampleRate - 0.005)
  })

  it("plays each sound at its own level", async () => {
    await renderLoaded()
    gesture()

    play("tick")
    play("win")

    const [tick, win] = audio.gains
    expect(tick.gain.value).toBeCloseTo(10 ** (soundLevels.tick / 20))
    expect(win.gain.value).toBeCloseTo(10 ** (soundLevels.win / 20))
  })

  it("lets two different sounds play at the same time", async () => {
    await renderLoaded()
    gesture()

    play("win")
    play("buzzer")

    expect(started()).toHaveLength(2)
    expect(started().every((source) => source.stoppedAt === null)).toBe(true)
  })

  it("fades a sound out and starts it again when it's asked for while playing", async () => {
    await renderLoaded()
    gesture()

    play("tick")
    play("tick")

    const [first, second] = started()
    expect(first.stoppedAt).not.toBeNull()
    expect(audio.gains[0].gain.setTargetAtTime).toHaveBeenCalledWith(0, 0, expect.any(Number))
    expect(second.stoppedAt).toBeNull()
  })

  it("is muted from the start when a previous session left it off", async () => {
    localStorage.setItem("salad-bowl:sound-on", "off")
    await renderLoaded()
    gesture()

    expect(screen.getByTestId("sound-on")).toHaveTextContent("false")
    play("tap")
    expect(started()).toHaveLength(0)
  })

  it("persists the mute choice across providers (reload)", async () => {
    const first = await renderLoaded()
    fireEvent.click(screen.getByTestId("toggle"))
    first.unmount()

    await renderLoaded()

    expect(screen.getByTestId("sound-on")).toHaveTextContent("false")
  })

  it("confirms turning sound on with a blip, stays silent turning it off, and stops what's playing", async () => {
    await renderLoaded()
    gesture()
    play("win")

    fireEvent.click(screen.getByTestId("toggle")) // off
    expect(started()[0].stoppedAt).not.toBeNull()
    expect(started()).toHaveLength(1)

    fireEvent.click(screen.getByTestId("toggle")) // on: a tap blip
    expect(started()).toHaveLength(2)
  })

  describe("stop", () => {
    it("fades a playing sound out", async () => {
      await renderLoaded()
      gesture()
      play("celebration")

      fireEvent.click(screen.getByTestId("stop"))

      expect(started()[0].stoppedAt).not.toBeNull()
    })

    it("only stops the sound it is asked to", async () => {
      await renderLoaded()
      gesture()
      play("win")
      play("celebration")

      fireEvent.click(screen.getByTestId("stop")) // celebration

      expect(started()[0].stoppedAt).toBeNull()
      expect(started()[1].stoppedAt).not.toBeNull()
    })

    it("does nothing for a sound that isn't playing", async () => {
      await renderLoaded()

      expect(() => fireEvent.click(screen.getByTestId("stop"))).not.toThrow()
    })
  })

  describe("when a file can't be loaded", () => {
    it("warns each time the sound is asked for, naming the file", async () => {
      audio.missing.add(sounds.buzzer)
      const warn = vi.spyOn(console, "warn").mockImplementation(() => { })
      await renderLoaded()
      gesture()

      play("buzzer")
      play("buzzer")

      expect(warn).toHaveBeenCalledTimes(2)
      expect(warn.mock.calls[0][0]).toContain(sounds.buzzer)
      expect(warn.mock.calls[0][0]).toContain("HTTP 404")
      expect(started()).toHaveLength(0)
    })

    it("still plays the other sounds", async () => {
      audio.missing.add(sounds.buzzer)
      vi.spyOn(console, "warn").mockImplementation(() => { })
      await renderLoaded()
      gesture()

      play("tick")

      expect(started()).toHaveLength(1)
    })
  })

  it("wakes audio that a dialog or call suspended, when a sound plays", async () => {
    await renderLoaded()
    gesture()
    await act(async () => { await Promise.resolve() })
    context().state = "suspended"

    play("tap")

    expect(context().resume).toHaveBeenCalledTimes(2)
    expect(started()).toHaveLength(1)
  })

  describe("while audio is paused (iOS, after a dialog or a call)", () => {
    async function pausedAudio() {
      await renderLoaded()
      gesture()
      await act(async () => { await Promise.resolve() })
      context().state = "suspended"
    }

    it("drops a sound that waited too long, instead of playing it late", async () => {
      await pausedAudio()
      const now = vi.spyOn(performance, "now").mockReturnValue(1000)
      // iOS refuses to resume outside a press: audio stays paused.
      context().resume.mockImplementationOnce(async () => { })
      play("tick") // a tick in a paused turn: it waits for audio

      now.mockReturnValue(1300)
      await act(async () => { gesture(); await Promise.resolve() })

      expect(started()[0].stoppedAt).not.toBeNull()
    })

    it("plays a sound once audio comes back right away", async () => {
      await pausedAudio()
      const now = vi.spyOn(performance, "now").mockReturnValue(1000)
      play("tap") // the press that wakes audio

      now.mockReturnValue(1020)
      await act(async () => { await Promise.resolve() })

      expect(started()[0].stoppedAt).toBeNull()
    })
  })

  describe("ask", () => {
    beforeEach(() => { vi.spyOn(window, "confirm").mockReturnValue(true) })

    it("asks at once when nothing is playing", async () => {
      await renderLoaded() // no gesture: nothing plays

      fireEvent.click(screen.getByTestId("ask"))

      expect(window.confirm).toHaveBeenCalledWith("Sure?")
      expect(answers).toEqual([true])
    })

    it("plays the press, lets it play out, then asks", async () => {
      await renderLoaded()
      gesture()
      vi.useFakeTimers()
      try {
        fireEvent.click(screen.getByTestId("ask"))
        expect(audio.plays("press")).toBe(1)
        expect(window.confirm).not.toHaveBeenCalled()

        // The fake sound runs 0.9 s, past the longest wait.
        act(() => { vi.advanceTimersByTime(349) })
        expect(window.confirm).not.toHaveBeenCalled()
        act(() => { vi.advanceTimersByTime(1) })
        expect(answers).toEqual([true])
      } finally {
        vi.useRealTimers()
      }
    })

    it("sounds the given sound when confirmed, and cancel when not", async () => {
      await renderLoaded()
      gesture()
      vi.useFakeTimers()
      try {
        soundToPlay = "quit"
        fireEvent.click(screen.getByTestId("ask"))
        act(() => { vi.advanceTimersByTime(350) })
        expect(audio.plays("quit")).toBe(1)
        expect(audio.plays("cancel")).toBe(0)

        vi.mocked(window.confirm).mockReturnValue(false)
        fireEvent.click(screen.getByTestId("ask"))
        act(() => { vi.advanceTimersByTime(350) })
        expect(audio.plays("quit")).toBe(1)
        expect(audio.plays("cancel")).toBe(1)
        expect(answers).toEqual([true, false])
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it("closes the audio when the provider goes away", async () => {
    const view = await renderLoaded()
    gesture()

    view.unmount()

    expect(context().close).toHaveBeenCalled()
  })
})
