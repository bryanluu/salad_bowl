import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import WordEntryScreen from './WordEntryScreen'
import { LocalWordSource } from '../wordSources/LocalWordSource'
import { copy } from '../copy/en'
import type { GameConfig } from '../types'
import { renderWithSound } from '../test/renderWithSound'

const fetchMock = vi.fn()

function buildConfig(overrides: Partial<GameConfig> = {}): GameConfig {
  return {
    totalPlayers: 4,
    teams: [
      { id: 'team-1', name: 'Team 1', players: 2 },
      { id: 'team-2', name: 'Team 2', players: 2 },
    ],
    timerSeconds: 60,
    wordsPerPlayer: 5,
    shuffleTeamOrder: false,
    hideWordsDuringEntry: false,
    generateAllWords: false,
    collectWordsFromPhones: true,
    ...overrides,
  }
}

function renderScreen(config: GameConfig, source = new LocalWordSource(20), onSubmitWords = () => {}) {
  renderWithSound(<WordEntryScreen config={config} source={source} onSubmitWords={onSubmitWords} />)
}

function respondWithRoom() {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ code: 'ABCD', hostToken: 'secret' }), { status: 201 }),
  )
}

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.example')
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('WordEntryScreen room', () => {
  it('creates a room for the whole bowl and shows its code', async () => {
    respondWithRoom()

    renderScreen(buildConfig())

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
    expect(await screen.findByText('ABCD')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: copy.wordEntry.room.qrLabel('ABCD') })).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ wordLimit: 20 })
  })

  it('lets the host add prompts when the server is unreachable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    renderScreen(buildConfig())

    expect(await screen.findByText(copy.wordEntry.room.failed)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
  })

  it('does not create a room when the option is off', () => {
    renderScreen(buildConfig({ collectWordsFromPhones: false }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.queryByText(copy.wordEntry.room.creating)).not.toBeInTheDocument()
  })

  it('does not create a room when every prompt is generated', () => {
    renderScreen(buildConfig({ generateAllWords: true }))

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('closes the room and starts the game on Done', async () => {
    respondWithRoom()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'closed' })))
    const source = new LocalWordSource(1)
    source.addWord('Apple')
    const onSubmitWords = vi.fn()
    renderScreen(buildConfig(), source, onSubmitWords)
    await screen.findByText('ABCD')

    fireEvent.click(screen.getByRole('button', { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('https://api.example/rooms/ABCD/close')
    expect(init.headers).toEqual({ Authorization: 'Bearer secret' })
  })

  it('starts the game even if closing the room fails', async () => {
    respondWithRoom()
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const source = new LocalWordSource(1)
    source.addWord('Apple')
    const onSubmitWords = vi.fn()
    renderScreen(buildConfig(), source, onSubmitWords)
    await screen.findByText('ABCD')

    fireEvent.click(screen.getByRole('button', { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
  })
})
