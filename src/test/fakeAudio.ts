import { act, fireEvent } from "@testing-library/react"
import { vi } from "vitest"
import { sounds, type SoundName } from "../sounds.ts"

// jsdom has no Web Audio. installFakeAudio stubs just enough of it for
// SoundProvider (src/hooks/useSoundEffects.tsx), and records which sounds
// were played and stopped, by name. Undo it with vi.unstubAllGlobals().
//
// Every file "decodes" to a 1 s buffer at 1 kHz whose first 100 samples
// (0.1 s) are silent, so playback should start just before 0.1 s.

export const fakeSampleRate = 1000
export const fakeSilentSamples = 100

class FakeSource {
  buffer: (AudioBuffer & { soundName?: SoundName }) | null = null
  onended: (() => void) | null = null
  startedAt: [number, number] | null = null
  stoppedAt: number | null = null
  private readonly audio: FakeAudio
  constructor(audio: FakeAudio) { this.audio = audio }
  connect<T>(node: T): T { return node }
  start(when: number, offset: number) {
    this.startedAt = [when, offset]
    this.audio.started.push(this)
  }
  stop(when: number) { this.stoppedAt = when }
  get soundName(): SoundName | undefined { return this.buffer?.soundName }
}

class FakeGain {
  gain = { value: 1, setTargetAtTime: vi.fn() }
  connect<T>(node: T): T { return node }
}

export type FakeAudio = {
  // The audio contexts created (one, after the first gesture).
  contexts: FakeContextInstance[]
  // Every sound started, in order.
  started: FakeSource[]
  // Gain nodes, in the order sounds were started.
  gains: FakeGain[]
  // URLs that fail to load (404).
  missing: Set<string>
  plays: (name: SoundName) => number
  stops: (name: SoundName) => number
  // Forgets what has played so far.
  reset: () => void
}

type FakeContextInstance = {
  state: AudioContextState
  currentTime: number
  resume: ReturnType<typeof vi.fn>
  close: ReturnType<typeof vi.fn>
}

export function installFakeAudio(): FakeAudio {
  const audio: FakeAudio = {
    contexts: [],
    started: [],
    gains: [],
    missing: new Set(),
    plays: (name) => audio.started.filter((source) => source.soundName === name).length,
    stops: (name) => audio.started.filter((source) => source.soundName === name && source.stoppedAt !== null).length,
    reset: () => {
      audio.started.length = 0
      audio.gains.length = 0
    },
  }
  const urlOf = new WeakMap<ArrayBuffer, string>()
  const nameOf = (url: string) => (Object.keys(sounds) as SoundName[]).find((name) => sounds[name] === url)

  class FakeContext {
    state: AudioContextState = "suspended"
    currentTime = 0
    destination = {}
    listeners: (() => void)[] = []
    resume = vi.fn(async () => {
      this.state = "running"
      this.listeners.forEach((listener) => listener())
    })
    addEventListener(_type: "statechange", listener: () => void) { this.listeners.push(listener) }
    close = vi.fn(async () => { this.state = "closed" })
    constructor() { audio.contexts.push(this) }
    createBufferSource() { return new FakeSource(audio) }
    createGain() {
      const gain = new FakeGain()
      audio.gains.push(gain)
      return gain
    }
  }

  class FakeOfflineContext {
    async decodeAudioData(data: ArrayBuffer) {
      const samples = new Float32Array(fakeSampleRate)
      samples.fill(0.5, fakeSilentSamples)
      return {
        numberOfChannels: 1,
        sampleRate: fakeSampleRate,
        duration: samples.length / fakeSampleRate,
        getChannelData: () => samples,
        soundName: nameOf(urlOf.get(data) ?? ""),
      }
    }
  }

  vi.stubGlobal("AudioContext", FakeContext)
  vi.stubGlobal("OfflineAudioContext", FakeOfflineContext)
  // Only the sound files: anything else goes to the fetch already in place
  // (a test's own mock, say).
  const realFetch = globalThis.fetch
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (!nameOf(url)) return realFetch(input, init)
    if (audio.missing.has(url)) return { ok: false, status: 404 }
    const data = new ArrayBuffer(8)
    urlOf.set(data, url)
    return { ok: true, status: 200, arrayBuffer: async () => data }
  }))
  return audio
}

// Lets the sounds load (fetch, then decode): a few rounds of promises.
export async function settleAudio() {
  await act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve()
  })
}

// Sound stays off until a gesture, and a synthetic click doesn't count as
// one: a press on the page does. Loads first, so the sounds are ready.
export async function unlockAudio() {
  await settleAudio()
  await act(async () => {
    fireEvent.pointerDown(window)
    await Promise.resolve()
  })
}
