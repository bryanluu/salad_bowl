import { useEffect } from "react"
import type { Scores, TeamScore } from "../types.ts"
import { copy } from "../copy/en.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useQuietFocus } from "../hooks/useQuietFocus.ts"
import { flags } from "../flags.ts"

function total(rounds: readonly number[]): number {
  return rounds.reduce((sum, score) => sum + score, 0)
}

// Highest total first. Array.prototype.sort is stable in modern JS engines,
// so tied teams keep their original relative order rather than reshuffling
// on every render. Sorts a copy — scores is owned by the caller (GameplayScreen),
// so mutating it in place would be a surprising side effect.
function sortByScoreDescending(scores: Scores): Scores {
  return [...scores].sort((a, b) => total(b.rounds) - total(a.rounds))
}

function computeWinners(scores: Scores) {
  return scores.reduce((best: TeamScore[], team: TeamScore) => {
    if (best.length === 0) return [team]

    const teamTotal = total(team.rounds)
    const bestTotal = total(best[0].rounds)
    if (teamTotal > bestTotal)
      return [team]
    else if (teamTotal === bestTotal)
      return [...best, team]
    else
      return best
  }, [])
}

function ScoreboardScreen({ scores, onNext = () => { }, onHome }:
  {
    scores: Scores,
    onNext: () => void,
    // Offered on the final scores only, beside New game.
    onHome?: () => void,
  }) {
  const { play, stop } = useSoundEffects()
  const quietFocus = useQuietFocus()
  const round = scores[0].rounds.length
  const winners = computeWinners(scores)
  // Bold in the message under the table.
  const winnerNames = winners.map((team) => <strong key={team.id}>{team.name}</strong>)
  // Teams in setup's order, so each keeps its row from one round to the
  // next. With the rankScores flag, highest first instead (SB-103).
  const shownScores = flags.rankScores ? sortByScoreDescending(scores) : scores

  function hasTopScore(team: TeamScore) {
    return winners.find((t) => t.id === team.id)
  }

  function isTied() {
    return winners.length > 1
  }

  // The scoreboard is the game's verdict, once all 3 rounds are done —
  // fires once, on mount. A between-round (round < 3) scoreboard plays
  // nothing here, and the final one adds the verdict on top of a `round`
  // sting that has already fired: every round's sting plays the moment its
  // last word is won (see GameplayScreen.endRound), not when the player
  // gets here after dismissing the recap curtain. `round` and
  // `isTied` are fixed for this component's lifetime — a scoreboard is
  // always a fresh mount when it appears — so they're deliberately not deps.
  //
  // The verdict is a long sting, so it's cut off when this screen goes
  // away — New game and Quit (a confirmed quit unmounts the whole game)
  // both unmount it — rather than playing on over whatever screen comes
  // next.
  useEffect(function playGameEndSting() {
    if (round !== 3) return

    const verdict = isTied() ? "tie" : "celebration"
    play(verdict)
    return function stopGameEndSting() {
      stop(verdict)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    // Between rounds, the round that just ended keeps its colour, like the
    // curtain before it. The final scoreboard stays plain: it's the game's.
    <section
      className={round < 3 ? "screen round-colour" : "screen"}
      data-round={round < 3 ? round : undefined}
      aria-labelledby="scoreboard-title"
    >
      <header className="screen__header">
        <h1 className="screen__title" id="scoreboard-title">
          {copy.gameplay.scoreboard.title(round)}
        </h1>
      </header>

      <table className="score-table">
        <thead>
          <tr>
            <th scope="col">{copy.gameplay.scoreboard.tableHeader.team}</th>
            {scores[0].rounds.map((_score, idx) => {
              // Each round's column wears its colour, like its pill in play.
              return <th scope="col" key={idx}>
                <span className="badge badge--round round-colour score-table__round" data-round={idx + 1}>
                  {copy.gameplay.scoreboard.tableHeader.round(idx + 1)}
                </span>
              </th>
            })}
            <th scope="col">{copy.gameplay.scoreboard.tableHeader.total}</th>
          </tr>
        </thead>
        <tbody>
          {shownScores.map((team) => (
            <tr key={team.id}
              className={hasTopScore(team) ?
                (isTied() ? "is-tied" : "is-winner") : undefined}>
              <td>{team.name}</td>
              {team.rounds.map((score, index) => (
                <td key={index}>{score}</td>
              ))}
              <td>{total(team.rounds)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p>
        {round < 3 ?
          copy.gameplay.scoreboard.results.preliminary(winnerNames) :
          copy.gameplay.scoreboard.results.final(winnerNames)}
      </p>

      <button className="btn btn--primary" onClick={() => { play("tap"); onNext() }} type="button" autoFocus {...quietFocus}>
        {round < 3 ? copy.gameplay.scoreboard.button.continue : copy.gameplay.scoreboard.button.newGame}
      </button>
      {round === 3 && onHome &&
        <button className="btn btn--secondary" onClick={() => { play("tap"); onHome() }} type="button">
          {copy.gameplay.scoreboard.button.home}
        </button>}
    </section>
  )
}

export default ScoreboardScreen

