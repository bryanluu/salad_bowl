import { assetUrl } from "./assets.ts"

// Swap any file in public/sounds/ for a different sound — the names here
// are the contract, nothing else needs to change (set its level in
// soundLevels below). A sound whose file can't be loaded or decoded plays
// nothing, with a console warning each time it's asked for (see
// src/hooks/useSoundEffects.tsx). Where each sound is called:
//
//   tap         generic action buttons — Start "Play", Setup "Start game",
//               WordEntry "Done" / "Start game", RoundIntroCurtain
//               "Begin", TurnCurtain "Go", scoreboard "Continue" /
//               "New game" — and the mute toggle's "on" confirmation blip
//   press       a lighter tap, for small changes: setup's steppers and
//               switches, editing or removing a prompt, the first press
//               of TurnCurtain's press-twice button, and any press that
//               opens a dialog (see ask in useSoundEffects.tsx), and
//               opening or closing How to play (useHowToPlay.tsx)
//   cancel      a lower tap, for a dialog answered Cancel
//   quit        the footer quit button and logo (deliberately distinct,
//               lower-key): on the press when it leaves at once, or once
//               its dialog is confirmed
//   win         a word is won               — GameplayScreen.winWord
//   skip        a word is skipped           — GameplayScreen.skipWord
//   tick        a beat at the start of every turn (startTurn/startRound),
//               then once per second while a turn is live, twice a
//               second in its last 10 (see TICK_LAST_N_SECONDS and
//               urgentTickSeconds in GameplayScreen)
//   buzzer      the turn timer expires      — GameplayScreen.handleTimerExpiry
//   celebration final scoreboard appears, one winner — ScoreboardScreen
//   tie         final scoreboard appears, a tie      — ScoreboardScreen
//   bump        a skip of the last prompt was tried, which isn't allowed —
//               TurnScreen's onSkipBlocked, from GameplayScreen
//   round       round-complete sting, every round including the last —
//               GameplayScreen.endRound, the moment the last card of the
//               round is won
export const sounds = {
  tap: assetUrl("sounds/tap.mp3"),
  press: assetUrl("sounds/press.mp3"),
  cancel: assetUrl("sounds/cancel.mp3"),
  quit: assetUrl("sounds/quit.mp3"),
  win: assetUrl("sounds/win.mp3"),
  skip: assetUrl("sounds/skip.mp3"),
  tick: assetUrl("sounds/tick.mp3"),
  buzzer: assetUrl("sounds/buzzer.mp3"),
  celebration: assetUrl("sounds/celebration.mp3"),
  tie: assetUrl("sounds/tie.mp3"),
  round: assetUrl("sounds/round.mp3"),
  bump: assetUrl("sounds/bump.mp3"),
} as const

export type SoundName = keyof typeof sounds

// Each sound's volume change, in decibels, so the set sounds even: quick
// feedback (tap, tick, bump, quit) at one level, press a little under it
// (its file is quieter), the bigger moments (win, skip, round, buzzer, the
// final scores) a little louder. Skip sits with win: the guessers across
// the room need to hear both, and its file was brightened for that (see
// public/sounds/CREDITS.md). The files came
// from different places at very different levels: these were set from
// each file's loudest moment (ffmpeg's ebur128 filter, momentary max),
// aiming at about -20 LUFS for feedback and -14 for moments, without
// pushing a peak past -1 dBFS. Tune by ear here.
export const soundLevels: Record<SoundName, number> = {
  tap: 5,
  press: 5,
  cancel: 5,
  quit: 0,
  win: -2,
  skip: 0,
  tick: 10,
  buzzer: -2,
  celebration: 0,
  tie: 0,
  round: -1,
  bump: 0,
}

// Quieter than this counts as silence: -50 dBFS.
const silenceThreshold = 10 ** (-50 / 20)
// Kept before the first sound, so its attack isn't cut.
const leadInSeconds = 0.005

// Where a sound really starts, in seconds. The files are trimmed to start
// 5 ms before their sound (see public/sounds/CREDITS.md), but an MP3
// decoder can add a few ms of silence of its own, and a new file may not
// be trimmed: playback starts here instead of at 0, so a sound is never
// late.
export function soundStart(channels: Float32Array[], sampleRate: number): number {
  let first = Infinity
  for (const samples of channels) {
    for (let i = 0; i < samples.length && i < first; i++) {
      if (Math.abs(samples[i]) > silenceThreshold) {
        first = i
        break
      }
    }
  }
  if (first === Infinity) return 0
  return Math.max(0, first / sampleRate - leadInSeconds)
}

// How long the tap sound lasts (0.1 s), with a little to spare.
const tapSoundMs = 150

// Opens url once a tap's sound has played: leaving a page stops its audio
// at once.
export function openAfterTap(url: string) {
  window.setTimeout(() => window.location.assign(url), tapSoundMs)
}
