// How long a game takes, for setup's hint under the timer (SB-106).
//
// From the 2026-12-25 playtest (10 players, 3 teams, 20 prompts, 60 s
// turns, 16 minutes from round 1 to the final scores): seconds on the clock per prompt guessed, in
// each round, and the time between turns (the recap, passing the phone,
// the double tap to go). Tune these as more games are logged: the debug
// log's summary() gives them.
export const secondsPerPrompt = [10, 14, 9] as const
export const secondsBetweenTurns = 22
// Each round's intro and scores.
export const secondsBetweenRounds = 40

export type GameEstimate = {
  // Prompts a team gets through in a turn, on average over the rounds.
  promptsPerTurn: number
  // The whole game, from the first round's intro to the final scores.
  minutes: number
}

export function estimateGame(bowlSize: number, turnSeconds: number): GameEstimate {
  let seconds = 0
  for (const pace of secondsPerPrompt) {
    const onTheClock = bowlSize * pace
    const turns = Math.ceil(onTheClock / turnSeconds)
    seconds += onTheClock + turns * secondsBetweenTurns + secondsBetweenRounds
  }
  const averagePace = secondsPerPrompt.reduce((sum, pace) => sum + pace, 0) / secondsPerPrompt.length
  return {
    promptsPerTurn: Math.max(1, Math.round(turnSeconds / averagePace)),
    minutes: Math.max(1, Math.round(seconds / 60)),
  }
}
