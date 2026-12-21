import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeRoom, createRoom } from './roomsApi'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubEnv('VITE_API_URL', 'https://api.example/')
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status })
}

describe('createRoom', () => {
  it('posts the word limit and returns the new room', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 'ABCD', hostToken: 'secret' }, 201))

    await expect(createRoom(20)).resolves.toEqual({ code: 'ABCD', hostToken: 'secret' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.example/rooms')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ wordLimit: 20 })
  })

  it('rejects when the server responds with an error', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'invalid-word-limit' }, 400))

    await expect(createRoom(0)).rejects.toThrow('status 400')
  })

  it('rejects an unexpected response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 'ABCD' }, 201))

    await expect(createRoom(20)).rejects.toThrow('unexpected response')
  })

  it('rejects when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(createRoom(20)).rejects.toThrow('Failed to fetch')
  })

  it('rejects without calling the server when no address is set', async () => {
    vi.stubEnv('VITE_API_URL', '')

    await expect(createRoom(20)).rejects.toThrow('VITE_API_URL is not set')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('closeRoom', () => {
  it('sends the host token', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 'closed' }))

    await closeRoom({ code: 'ABCD', hostToken: 'secret' })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.example/rooms/ABCD/close')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ Authorization: 'Bearer secret' })
  })

  it('rejects when the server refuses', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'wrong-host-token' }, 403))

    await expect(closeRoom({ code: 'ABCD', hostToken: 'wrong' })).rejects.toThrow('status 403')
  })
})
