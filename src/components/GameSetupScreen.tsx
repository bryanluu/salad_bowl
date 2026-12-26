import { estimateGame } from "../estimate/gameLength.ts"
import { useEffect, useState } from "react"
import Stepper from "./Stepper.tsx"
import { minPlayersPerTeam, maxPlayersForTeam, splitPlayersEvenly } from "../teams/roster.ts"
import { copy } from "../copy/en.ts"
import type { GameConfig, Team } from "../types.ts"
import { validateRoster, type Rejection as RosterRejection } from "../validation/validateRoster.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useRoomCodeAvailability } from "../hooks/useRoomCodeAvailability.ts"
import { maxRoomCodeLength, validateRoomCode, type Rejection as RoomCodeRejection } from "../validation/validateRoomCode.ts"
import { flags } from "../flags.ts"
import { playersWithoutDevice } from "../rooms/devices.ts"
import { maxPlayerNameLength, playerNumber } from "../teams/players.ts"

const minTeams = 2
const minPlayers = 4
const maxPlayers = 30
const minTimerSeconds = 15
const maxTimerSeconds = 300
const timerStepSeconds = 15
const minWordsPerPlayer = 1
const maxWordsPerPlayer = 15

type TeamRowProps = {
  team: Team
  index: number
  totalPlayers: number
  assignedPlayers: number
  // The number of the team's first player (SB-115).
  firstNumber: number
  onEditTeam: <K extends keyof Team>(field: K, value: Team[K]) => void
  onSuppressEnter: (event: React.KeyboardEvent<HTMLInputElement>) => void
}

// SB-107: a field for each of the team's players, folded away under the
// team's row. Blank fields keep the player's number. Each team gets as many
// fields as it has players, so a team of 4 next to a team of 3 shows 4 and
// 3, two to a row.
// Numbers run through the teams (SB-115): firstNumber is this team's first.
function PlayerNames({ team, index, firstNumber, onEditTeam, onSuppressEnter }: Omit<TeamRowProps, "totalPlayers" | "assignedPlayers">) {
  const names = team.playerNames ?? []
  const teamName = team.name.trim() || index + 1
  // Open from the start when names were given before (a rematch, a
  // reload). After that, only the player opens and closes it.
  const [startOpen] = useState(() => names.slice(0, team.players).some((name) => name.trim()))
  return (
    <details className="player-names" open={startOpen}>
      <summary className="player-names__toggle">{copy.gameSetup.playerNames.toggle}</summary>
      <div className="player-names__fields">
        {Array.from({ length: team.players }, (_, player) => (
          <input
            key={player}
            className="input"
            type="text"
            aria-label={copy.gameSetup.playerNames.label(teamName, firstNumber + player)}
            placeholder={copy.gameplay.playerNumber(firstNumber + player)}
            maxLength={maxPlayerNameLength}
            autoComplete="off"
            value={names[player] ?? ""}
            onChange={(e) => {
              const next = Array.from({ length: Math.max(names.length, player + 1) }, (_, i) => names[i] ?? "")
              next[player] = e.target.value
              onEditTeam("playerNames", next)
            }}
            onKeyDown={onSuppressEnter}
          />
        ))}
      </div>
    </details>
  )
}

function TeamRow({ team, index, totalPlayers, assignedPlayers, firstNumber, onEditTeam, onSuppressEnter }: TeamRowProps) {
  return (
    <div className="team">
      <div className="team-row">
        <input
          className="input"
          type="text"
          placeholder={copy.gameSetup.teamNamePlaceholder(index + 1)}
          value={team.name}
          onChange={(e) => onEditTeam("name", e.target.value)}
          onKeyDown={onSuppressEnter}
          required
        />
        <Stepper
          label={copy.gameSetup.stepperNames.teamPlayers(index + 1)}
          value={team.players}
          min={minPlayersPerTeam}
          max={maxPlayersForTeam(totalPlayers, assignedPlayers, team.players)}
          onChange={(v) => onEditTeam("players", v)}
        />
      </div>
      {flags.players &&
        <PlayerNames team={team} index={index} firstNumber={firstNumber} onEditTeam={onEditTeam} onSuppressEnter={onSuppressEnter} />}
    </div>
  )
}

// A problem that stops the game from starting, shown under the form. Team
// problems come first, then the room code's.
// The settings that are on/off switches.
type BooleanConfigField = {
  [K in keyof GameConfig]-?: GameConfig[K] extends boolean ? K : never
}[keyof GameConfig]

type SetupProblem =
  | RosterRejection["reason"]
  | RoomCodeRejection["reason"]
  | "room-code-in-use"

type GameSetupScreenProps = {
  config: GameConfig
  onSubmit: (gc: GameConfig) => void
  // Told about every edit, so leaving setup (Quit, the logo) and coming back
  // keeps the settings. Pass a stable function, like a state setter.
  onChange?: (gc: GameConfig) => void
  // What "Reset to defaults" goes back to. No reset button without it.
  defaults?: GameConfig
}

function GameSetupScreen({ config, onSubmit, onChange, defaults }: GameSetupScreenProps) {
  const { play } = useSoundEffects()
  const [newConfig, setNewConfig] = useState<GameConfig>({ ...config })
  // SB-108: devices besides this one, one per other player unless some have
  // none. At least one, or there's nobody to collect prompts from.
  const otherPlayers = Math.max(1, newConfig.totalPlayers - 1)
  const withoutDevice = playersWithoutDevice(newConfig)
  const estimate = estimateGame(newConfig.totalPlayers * newConfig.wordsPerPlayer, newConfig.timerSeconds)
  useEffect(function keepSettingsOutsideSetup() {
    onChange?.(newConfig)
  }, [newConfig, onChange])

  const maxTeams = Math.floor(newConfig.totalPlayers / minPlayersPerTeam)
  const assignedPlayers = newConfig.teams.reduce((sum, t) => sum + t.players, 0)
  const validation = validateRoster(newConfig.teams, newConfig.totalPlayers)

  // Phones have nothing to add when every prompt is generated, and the
  // phones flag hides them while the feature isn't released.
  const showPhoneOptions = flags.phones && !newConfig.generateAllWords
  const collectsFromPhones = showPhoneOptions && newConfig.collectWordsFromPhones
  // A custom code only matters when a room will be created for it.
  const wantsCustomRoomCode = collectsFromPhones && newConfig.useCustomRoomCode
  const roomCodeValidation = validateRoomCode(newConfig.customRoomCode)
  const { availability: roomCodeAvailability, checkNow: checkRoomCodeNow } = useRoomCodeAvailability(
    newConfig.customRoomCode,
    wantsCustomRoomCode && roomCodeValidation.ok,
  )
  // True while Start game waits for the server to answer about the code.
  const [isStarting, setIsStarting] = useState(false)

  let problem: SetupProblem | null = null
  if (!validation.ok) {
    problem = validation.reason
  } else if (wantsCustomRoomCode && !roomCodeValidation.ok) {
    problem = roomCodeValidation.reason
  } else if (wantsCustomRoomCode && roomCodeAvailability === "in-use") {
    problem = "room-code-in-use"
  }
  const roomCodeHasProblem = problem !== null && problem.startsWith("room-code-")
  const canStart = problem === null && !isStarting

  // Under the room code input: how the check with the server is going.
  let roomCodeHelp: string | null = null
  if (roomCodeAvailability === "checking") roomCodeHelp = copy.gameSetup.customRoomCode.checking
  if (roomCodeAvailability === "available") roomCodeHelp = copy.gameSetup.customRoomCode.available
  if (roomCodeAvailability === "unreachable") roomCodeHelp = copy.gameSetup.customRoomCode.unreachable

  // Nothing to reset (or lose) when every setting is already its default.
  // Field by field, so the order the fields were saved in doesn't matter.
  const atDefaults = defaults !== undefined && (Object.keys(defaults) as (keyof GameConfig)[])
    .every((field) => JSON.stringify(newConfig[field]) === JSON.stringify(defaults[field]))

  function handleReset() {
    // No confirmation: pressing it is the choice, and it's disabled when
    // there's nothing to reset.
    if (!defaults || atDefaults) return
    play("tap")
    setNewConfig({ ...defaults })
  }

  // Generic setter for any top-level GameConfig field.
  // A switch: the same change, with a light sound.
  function toggleConfig(field: BooleanConfigField, on: boolean) {
    play("press")
    editConfig(field, on)
  }

  function editConfig<K extends keyof GameConfig>(field: K, value: GameConfig[K]) {
    setNewConfig(prev => ({ ...prev, [field]: value }))
  }

  // Generic setter for a field on a single team.
  function editTeam<K extends keyof Team>(teamId: string, field: K, value: Team[K]) {
    setNewConfig(prev => ({
      ...prev,
      teams: prev.teams.map(t => (t.id === teamId ? { ...t, [field]: value } : t)),
    }))
  }

  // Changing team count re-splits the roster, so it's not a plain field
  // set — it gets its own handler instead of going through editConfig.
  function setTeamCount(teamCount: number) {
    setNewConfig(prev => ({
      ...prev,
      // Fewer teams drops the last ones, more teams adds blank ones. Team 1,
      // Team 2 and so on keep the names typed for them (SB-107).
      teams: splitPlayersEvenly(prev.totalPlayers, teamCount, prev.teams.map(t => t.name))
        .map((team, i) => prev.teams[i]?.playerNames ? { ...team, playerNames: prev.teams[i].playerNames } : team),
    }))
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canStart) return
    if (wantsCustomRoomCode) {
      // If the check after typing hasn't answered yet, ask now. An in-use
      // code shows its error and stops here. If the server can't be reached,
      // the game still starts, with prompts entered on this phone.
      setIsStarting(true)
      const availability = await checkRoomCodeNow()
      setIsStarting(false)
      if (availability === "in-use") return
    }
    play("tap")
    // A phones game is private, even if the host falls back to adding every
    // prompt on this phone. The checkbox keeps its tick for the next game.
    onSubmit(collectsFromPhones ? { ...newConfig, hideWordsDuringEntry: true } : newConfig)
  }

  // Enter in a team name input would implicitly submit the form, but
  // Start is the only submit path, so swallow Enter in the inputs.
  function suppressEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault()
    }
  }

  return (
    <section className="screen" aria-labelledby="game-setup-title">
      <header className="screen__header">
        <h1 className="screen__title" id="game-setup-title">
          {copy.gameSetup.title}
        </h1>
      </header>

      <form className="screen__form" aria-label={copy.gameSetup.title} onSubmit={handleSubmit}>
        <div>
          <div className="field-row">
            <span className="field-row__label">{copy.gameSetup.totalPlayersLabel}</span>
            <Stepper
              label={copy.gameSetup.stepperNames.totalPlayers}
              value={newConfig.totalPlayers}
              min={minPlayers}
              max={maxPlayers}
              onChange={(v) => {
                editConfig("totalPlayers", v)
                setTeamCount(newConfig.teams.length)
              }}
            />
          </div>
          <p className="field-row__help">{copy.gameSetup.totalPlayersHelp(maxTeams, minPlayersPerTeam)}</p>
        </div>

        <div className="field-row">
          <span className="field-row__label">{copy.gameSetup.numberOfTeamsLabel}</span>
          <Stepper
            label={copy.gameSetup.stepperNames.numberOfTeams}
            value={newConfig.teams.length}
            min={minTeams}
            max={maxTeams}
            onChange={setTeamCount}
          />
        </div>

        <p className="setup-status">{copy.gameSetup.setupStatus(assignedPlayers, newConfig.totalPlayers)}</p>

        <div className="teams">
          {newConfig.teams.map((team, index) => (
            <TeamRow
              key={team.id}
              team={team}
              index={index}
              totalPlayers={newConfig.totalPlayers}
              assignedPlayers={assignedPlayers}
              firstNumber={playerNumber(newConfig.teams, team.id, 0)}
              onEditTeam={(field, value) => editTeam(team.id, field, value)}
              onSuppressEnter={suppressEnter}
            />
          ))}
        </div>

        <div>
          <div className="field-row">
            <span className="field-row__label">{copy.gameSetup.wordsPerPlayerLabel}</span>
            <Stepper
              label={copy.gameSetup.stepperNames.wordsPerPlayer}
              value={newConfig.wordsPerPlayer}
              min={minWordsPerPlayer}
              max={maxWordsPerPlayer}
              onChange={(v) => editConfig("wordsPerPlayer", v)}
            />
          </div>
          <p className="field-row__help">{copy.gameSetup.bowlTotal(newConfig.totalPlayers * newConfig.wordsPerPlayer)}</p>
        </div>

        <div className="field-row">
          <label className="field-row__label" htmlFor="shuffle-team-order">
            {copy.gameSetup.shuffleTeamOrderLabel}
          </label>
          <input
            id="shuffle-team-order"
            className="checkbox"
            type="checkbox"
            checked={newConfig.shuffleTeamOrder}
            onChange={(e) => toggleConfig("shuffleTeamOrder", e.target.checked)}
          />
        </div>

        <div>
          <div className="field-row">
            <span className="field-row__label">{copy.gameSetup.timerLabel}</span>
            <Stepper
              label={copy.gameSetup.stepperNames.timer}
              value={newConfig.timerSeconds}
              min={minTimerSeconds}
              max={maxTimerSeconds}
              step={timerStepSeconds}
              unit={copy.gameSetup.timerUnit}
              onChange={(v) => editConfig("timerSeconds", v)}
            />
          </div>
          {/* SB-106: what the timer and the bowl mean in play, at the
              playtest's pace. */}
          <p className="field-row__help">{copy.gameSetup.timeEstimate(estimate.promptsPerTurn, estimate.minutes)}</p>
        </div>

        <div className="field-row">
          <label className="field-row__label" htmlFor="generate-all-words">
            {copy.gameSetup.generateAllWordsLabel}
          </label>
          <input
            id="generate-all-words"
            className="checkbox"
            type="checkbox"
            checked={newConfig.generateAllWords}
            onChange={(e) => toggleConfig("generateAllWords", e.target.checked)}
          />
        </div>

        {showPhoneOptions && (
          <div className="field-row">
            <label className="field-row__label" htmlFor="collect-words-from-phones">
              {copy.gameSetup.collectWordsFromPhonesLabel}
            </label>
            <input
              id="collect-words-from-phones"
              className="checkbox"
              type="checkbox"
              checked={newConfig.collectWordsFromPhones}
              onChange={(e) => toggleConfig("collectWordsFromPhones", e.target.checked)}
            />
          </div>
        )}

        {collectsFromPhones && flags.sharedPhones && (
          <div>
            <div className="field-row">
              <span className="field-row__label">{copy.gameSetup.devicesLabel}</span>
              <Stepper
                label={copy.gameSetup.stepperNames.devices}
                value={otherPlayers - withoutDevice}
                min={1}
                max={otherPlayers}
                onChange={(devices) => editConfig("playersWithoutDevice", otherPlayers - devices)}
              />
            </div>
            <p className="field-row__help">{copy.gameSetup.devicesHelp(withoutDevice, newConfig.limitWordsPerPhone)}</p>
          </div>
        )}

        {collectsFromPhones && (
          <div className="field-row">
            <label className="field-row__label" htmlFor="limit-words-per-phone">
              {copy.gameSetup.limitWordsPerPhoneLabel(newConfig.wordsPerPlayer)}
            </label>
            <input
              id="limit-words-per-phone"
              className="checkbox"
              type="checkbox"
              checked={newConfig.limitWordsPerPhone}
              onChange={(e) => toggleConfig("limitWordsPerPhone", e.target.checked)}
            />
          </div>
        )}

        {collectsFromPhones && (
          <div className="field-row">
            <label className="field-row__label" htmlFor="use-custom-room-code">
              {copy.gameSetup.customRoomCode.label}
            </label>
            <input
              id="use-custom-room-code"
              className="checkbox"
              type="checkbox"
              checked={newConfig.useCustomRoomCode}
              onChange={(e) => toggleConfig("useCustomRoomCode", e.target.checked)}
            />
          </div>
        )}

        {wantsCustomRoomCode && (
          <div className="room-code">
            <label className="sr-only" htmlFor="custom-room-code">
              {copy.gameSetup.customRoomCode.inputLabel}
            </label>
            <input
              id="custom-room-code"
              className="input room-code__input"
              type="text"
              placeholder={copy.gameSetup.customRoomCode.placeholder}
              value={newConfig.customRoomCode}
              maxLength={maxRoomCodeLength}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              autoCorrect="off"
              aria-invalid={roomCodeHasProblem}
              aria-describedby={roomCodeHasProblem ? "game-setup-error" : "custom-room-code-help"}
              onChange={(e) => editConfig("customRoomCode", e.target.value.toUpperCase())}
              onKeyDown={suppressEnter}
            />
            {roomCodeHelp && (
              <p className="field-row__help" id="custom-room-code-help" role="status">
                {roomCodeHelp}
              </p>
            )}
          </div>
        )}

        {/* Phones always keep prompts private: each phone sees only its
            own. Showing everyone's is a backlog idea for phones games. */}
        {!collectsFromPhones && (
          <div className="field-row">
            <label className="field-row__label" htmlFor="hide-words-during-entry">
              {copy.gameSetup.hideWordsDuringEntryLabel}
            </label>
            <input
              id="hide-words-during-entry"
              className="checkbox"
              type="checkbox"
              checked={newConfig.hideWordsDuringEntry}
              onChange={(e) => toggleConfig("hideWordsDuringEntry", e.target.checked)}
            />
          </div>
        )}

        {problem && (
          <p className="setup-error" id="game-setup-error" role="status">
            {copy.gameSetup.errors[problem]}
          </p>
        )}

        <button
          className="btn btn--primary"
          type="submit"
          disabled={!canStart}
          aria-describedby={problem ? "game-setup-error" : undefined}>
          {copy.gameSetup.startButton}
        </button>

        {defaults &&
          <button className="btn btn--secondary" type="button" disabled={atDefaults} onClick={handleReset}>
            {copy.gameSetup.resetButton}
          </button>}
      </form>
    </section>
  )
}

export default GameSetupScreen
