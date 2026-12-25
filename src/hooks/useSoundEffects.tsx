import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { soundLevels, soundStart, sounds, type SoundName } from "../sounds.ts"
import { record } from "../debug/debugLog.ts"

// The one deliberate exception to the no-persistence architecture (see the
// comment on App's handleQuit): sound on/off is a user preference, not game
// state, so — and only so — it survives a reload.
const STORAGE_KEY = "salad-bowl:sound-on"

type SoundApi = {
  soundOn: boolean
  setSoundOn: (on: boolean) => void
  play: (name: SoundName) => void
  // Cuts a sound off mid-play. For long stings (the game verdict) that
  // would otherwise outlive the screen that triggered them.
  stop: (name: SoundName) => void
}

const SoundContext = createContext<SoundApi | null>(null)

function readStoredSoundOn(): boolean {
  try {
    // On by default; only an explicit 'off' mutes.
    return localStorage.getItem(STORAGE_KEY) !== "off"
  } catch {
    // Storage unavailable (blocked, private mode) — fall back to the default.
    return true
  }
}

// A sound ready to play: decoded once, with where it really starts (past
// the file's leading silence) and its volume.
type LoadedSound = { buffer: AudioBuffer, offset: number, gain: number }
// A sound that couldn't be loaded, and why: warned about when it's played.
type FailedSound = { reason: string }
// One sound playing now, so it can be faded out.
// queuedAt: when it was played while audio was paused (performance.now()),
// so it waits for audio to come back; null once it's sounding.
type Voice = { source: AudioBufferSourceNode, gain: GainNode, queuedAt: number | null }

// A sound that waited longer than this for paused audio is dropped when
// audio comes back, not played late: on iOS a dialog or a call pauses
// audio, and the sounds played meanwhile came out at the next press, out of
// place (a stray tick). A press's own sound waits only for the resume it
// started, a few ms.
const staleAfterMs = 250

// How long a sound takes to fade out when stopped or restarted, rather than
// cutting off with a click.
const fadeOutSeconds = 0.02

// Safari's Audio Session API: "ambient" sound mixes with other audio on the
// phone (music keeps playing) and respects the silent switch, as games'
// sound effects usually do. Not in TypeScript's DOM types yet.
// https://w3c.github.io/audio-session/
type AudioSession = EventTarget & { type: string, state?: string }
type NavigatorWithAudioSession = Navigator & { audioSession?: AudioSession }

function decibelsToGain(decibels: number): number {
  return 10 ** (decibels / 20)
}

// Plays the game's sounds through the Web Audio API.
// https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API
//
// Each file is fetched and decoded once, when the app loads, so a sound
// starts the moment it's asked for: no element to rewind or reload, which
// is what made <audio> sounds late or silently skipped on iOS. Playback
// starts past each file's leading silence (soundStart), at its level
// (soundLevels).
//
// Browsers keep audio off until the page has had a gesture, so the audio
// context is created on the first press or key. iOS also suspends it when
// the app goes to the background (or a call comes in), so every press
// wakes it again if it needs to.
//
// SB-50: sounds are independent of each other — no priority system — so
// two different sounds can play at once (a word won on the exact second
// the buzzer fires). Asking for the same sound again while it's playing
// fades the old one out and starts it again from the top.
export function SoundProvider({ children }: { children: ReactNode }) {
  const [soundOn, setSoundOnState] = useState(readStoredSoundOn)
  // Ref mirror, kept current inside handleSetSoundOn so play() sees the
  // latest value even before the re-render has landed.
  const soundOnRef = useRef(soundOn)
  // Nothing may sound before a gesture, so the first sound always traces
  // back to something the player did, never to a mount.
  const unlockedRef = useRef(false)
  const contextRef = useRef<AudioContext | null>(null)
  // Held in state for their stable identity; the Maps are mutated in place.
  const [loaded] = useState(() => new Map<SoundName, LoadedSound>())
  const [failed] = useState(() => new Map<SoundName, FailedSound>())
  const [voices] = useState(() => new Map<SoundName, Voice>())

  useEffect(function setAmbientAudioSession() {
    const session = (navigator as NavigatorWithAudioSession).audioSession
    if (!session) return
    session.type = "ambient"
    // Debug mode (SB-100): iOS can interrupt the session (a call, Siri,
    // another app's audio), which may be when sound came back quieter.
    function recordSessionState() {
      record("audio-session", { state: session?.state })
    }
    recordSessionState()
    // Not in every version that has audioSession.
    if (typeof session.addEventListener !== "function") return
    session.addEventListener("statechange", recordSessionState)
    return () => session.removeEventListener("statechange", recordSessionState)
  }, [])

  useEffect(function loadEverySound() {
    // No Web Audio (jsdom in the tests): nothing to load, nothing plays.
    if (typeof OfflineAudioContext === "undefined") return
    let cancelled = false
    // Decoding doesn't need the page's audio context, which can't start
    // before a gesture: a small offline one does it now, so the sounds are
    // ready by the first press.
    const decoder = new OfflineAudioContext(1, 1, 48000)
    for (const name of Object.keys(sounds) as SoundName[]) {
      fetch(sounds[name])
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          return response.arrayBuffer()
        })
        .then((data) => decoder.decodeAudioData(data))
        .then((buffer) => {
          if (cancelled) return
          const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))
          loaded.set(name, {
            buffer,
            offset: soundStart(channels, buffer.sampleRate),
            gain: decibelsToGain(soundLevels[name]),
          })
        })
        .catch((error: unknown) => {
          if (cancelled) return
          failed.set(name, { reason: error instanceof Error ? `${error.name}: ${error.message}` : String(error) })
        })
    }
    return () => { cancelled = true }
  }, [loaded, failed])

  useEffect(function wakeAudioOnEveryGesture() {
    function dropStaleSounds() {
      if (contextRef.current?.state !== "running") return
      const now = performance.now()
      for (const [name, voice] of voices) {
        if (voice.queuedAt === null) continue
        if (now - voice.queuedAt > staleAfterMs) {
          record("audio", { dropped: name, waitedMs: Math.round(now - voice.queuedAt) })
          voices.delete(name)
          voice.source.stop()
        } else {
          voice.queuedAt = null
        }
      }
    }
    function wake() {
      unlockedRef.current = true
      if (typeof AudioContext === "undefined") return
      let context = contextRef.current
      if (!context) {
        // "interactive": the shortest delay the device offers.
        context = new AudioContext({ latencyHint: "interactive" })
        contextRef.current = context
        context.addEventListener("statechange", dropStaleSounds)
        // Debug mode (SB-100): each change of state, with the rates, as
        // iOS can bring audio back after an interruption at another
        // sample rate, which may be why sound went quiet until a reload.
        const created = context
        const recordContextState = () => record("audio", {
          state: created.state,
          sampleRate: created.sampleRate,
          baseLatency: created.baseLatency,
          outputLatency: created.outputLatency,
        })
        recordContextState()
        context.addEventListener("statechange", recordContextState)
      }
      // Suspended before the first gesture, and by iOS after the app was
      // in the background ("interrupted"). Resuming inside the gesture is
      // what browsers allow.
      if (context.state !== "running") {
        context.resume().catch((error: unknown) => {
          console.warn("[sound] Could not start audio:", error)
        })
      }
    }
    // Capture, so it runs before the press's own click handler plays a sound.
    window.addEventListener("pointerdown", wake, true)
    window.addEventListener("keydown", wake, true)
    return function removeWakeListeners() {
      window.removeEventListener("pointerdown", wake, true)
      window.removeEventListener("keydown", wake, true)
    }
  }, [voices])

  const fadeOut = useCallback(function fadeOutVoice(name: SoundName) {
    const voice = voices.get(name)
    const context = contextRef.current
    if (!voice || !context) return
    voices.delete(name)
    const now = context.currentTime
    voice.gain.gain.setTargetAtTime(0, now, fadeOutSeconds / 4)
    voice.source.stop(now + fadeOutSeconds)
  }, [voices])

  // If the provider unmounts (dev HMR), stop everything and let the audio
  // context go rather than letting it outlive the app.
  useEffect(function closeAudioOnUnmount() {
    return function closeAudio() {
      for (const name of [...voices.keys()]) fadeOut(name)
      contextRef.current?.close().catch(() => { })
      contextRef.current = null
    }
  }, [voices, fadeOut])

  const play = useCallback(function playSound(name: SoundName) {
    if (!unlockedRef.current || !soundOnRef.current) return
    const context = contextRef.current
    if (!context) return
    const sound = loaded.get(name)
    if (!sound) {
      const failure = failed.get(name)
      if (failure) {
        console.warn(`[sound] "${name}" could not be loaded from ${sounds[name]} (${failure.reason}): ` +
          "the file is missing, or in a format this browser can't decode.")
      }
      // Otherwise it's still loading, a moment after the app opened.
      return
    }
    fadeOut(name)
    const source = context.createBufferSource()
    source.buffer = sound.buffer
    const gain = context.createGain()
    gain.gain.value = sound.gain
    source.connect(gain).connect(context.destination)
    const paused = context.state !== "running"
    const voice: Voice = { source, gain, queuedAt: paused ? performance.now() : null }
    source.onended = () => {
      if (voices.get(name) === voice) voices.delete(name)
    }
    voices.set(name, voice)
    // A dialog or a call can suspend audio without a press to wake it.
    if (paused) context.resume().catch(() => { })
    source.start(0, sound.offset)
  }, [loaded, failed, voices, fadeOut])

  const stop = useCallback(function stopSound(name: SoundName) {
    // Not gated on the gesture or mute: stopping is always safe, and must
    // still work if the player mutes mid-sound.
    fadeOut(name)
  }, [fadeOut])

  const handleSetSoundOn = useCallback(function setSoundOnAndPersist(on: boolean) {
    soundOnRef.current = on
    setSoundOnState(on)
    try {
      localStorage.setItem(STORAGE_KEY, on ? "on" : "off")
    } catch {
      // Storage unavailable — the preference applies for this session only.
    }
    if (on) {
      // Only the "on" state confirms with a blip; "off" stays silent. Not a
      // functional setState updater above, so this side effect running in
      // the same function body is safe — see useTimer.ts for why a
      // *functional* updater is the wrong place for one.
      play("tap")
    } else {
      // Muting also stops whatever is sounding right now.
      for (const name of [...voices.keys()]) fadeOut(name)
    }
  }, [play, voices, fadeOut])

  const value = useMemo(
    function buildSoundApi() {
      return { soundOn, setSoundOn: handleSetSoundOn, play, stop }
    },
    [soundOn, handleSetSoundOn, play, stop],
  )

  return (
    <SoundContext.Provider value={value}>
      {children}
    </SoundContext.Provider>
  )
}

// Shares the file with SoundProvider on purpose — the hook is the whole
// consumer-facing API, and fast refresh's component-only preference is the
// lesser evil here (it's a dev-HMR nicety, not a correctness rule).
// eslint-disable-next-line react-refresh/only-export-components
export function useSoundEffects(): SoundApi {
  const api = useContext(SoundContext)
  if (!api) {
    throw new Error("useSoundEffects must be used inside <SoundProvider>")
  }
  return api
}
