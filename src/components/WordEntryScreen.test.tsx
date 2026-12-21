import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import WordEntryScreen from './WordEntryScreen'
import { LocalWordSource } from '../wordSources/LocalWordSource'
import { copy } from '../copy/en'
import type { GameConfig } from '../types'
import type { RoomState } from '../hooks/useRoom'
import { renderWithSound } from '../test/renderWithSound'

const fetchMock = vi.fn()
const readyRoom: RoomState = { status: 'ready', room: { code: 'ABCD', hostToken: 'secret' } }

const config: GameConfig = {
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
  useCustomRoomCode: false,
  customRoomCode: '',
}

// A bowl with room for one prompt, already filled, so Done is enabled.
function fullSource() {
  const source = new LocalWordSource(1)
  source.addWord('Apple')
  return source
}

function renderScreen(room: RoomState, source = new LocalWordSource(20), onSubmitWords = vi.fn()) {
  renderWithSound(<WordEntryScreen config={config} source={source} room={room} onSubmitWords={onSubmitWords} />)
  return onSubmitWords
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
  it('shows nothing about rooms without one', () => {
    renderScreen({ status: 'off' })

    expect(screen.queryByText(copy.wordEntry.room.codeLabel)).not.toBeInTheDocument()
    expect(screen.queryByText(copy.wordEntry.room.creating)).not.toBeInTheDocument()
  })

  it('says when the room is being set up', () => {
    renderScreen({ status: 'creating' })

    expect(screen.getByText(copy.wordEntry.room.creating)).toBeInTheDocument()
  })

  it('shows the room code and its QR code', () => {
    renderScreen(readyRoom)

    expect(screen.getByText('ABCD')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: copy.wordEntry.room.qrLabel('ABCD') })).toBeInTheDocument()
  })

  it('lets the host add prompts when the server is unreachable', () => {
    renderScreen({ status: 'failed', reason: 'unreachable' })

    expect(screen.getByText(copy.wordEntry.room.failed)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(copy.wordEntry.placeholder)).toBeEnabled()
  })

  it('explains when the custom room code was taken', () => {
    renderScreen({ status: 'failed', reason: 'code-in-use' })

    expect(screen.getByText(copy.wordEntry.room.codeTaken)).toBeInTheDocument()
  })

  it('closes the room and starts the game on Done', () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ status: 'closed' })))
    const onSubmitWords = renderScreen(readyRoom, fullSource())

    fireEvent.click(screen.getByRole('button', { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.example/rooms/ABCD/close')
    expect(init.headers).toEqual({ Authorization: 'Bearer secret' })
  })

  it('starts the game even if closing the room fails', () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const onSubmitWords = renderScreen(readyRoom, fullSource())

    fireEvent.click(screen.getByRole('button', { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
  })

  it('does not try to close a room that was never created', () => {
    const onSubmitWords = renderScreen({ status: 'failed', reason: 'unreachable' }, fullSource())

    fireEvent.click(screen.getByRole('button', { name: copy.wordEntry.doneButton }))

    expect(onSubmitWords).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
