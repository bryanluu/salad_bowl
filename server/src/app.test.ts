import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.ts'
import { openDatabase } from './db.ts'

let app: ReturnType<typeof createApp>

// Every test starts with its own empty database.
beforeEach(() => {
  app = createApp(openDatabase(':memory:'))
})

describe('GET /health', () => {
  it('responds with status ok', async () => {
    const response = await app.request('/health')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
  })
})

describe('CORS', () => {
  it('allows a listed origin', async () => {
    const response = await app.request('/health', {
      headers: { Origin: 'https://allowed.example' },
    })

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://allowed.example')
  })

  it('does not allow other origins', async () => {
    const response = await app.request('/health', {
      headers: { Origin: 'https://other.example' },
    })

    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  // Before some requests, such as a JSON POST, the browser sends an OPTIONS
  // request to ask for permission. This is called a preflight.
  it('answers a preflight request', async () => {
    const response = await app.request('/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://allowed.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    })

    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://allowed.example')
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('content-type')
  })
})

function postRoom(body: string) {
  return app.request('/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  })
}

async function createTestRoom(): Promise<{ code: string; hostToken: string }> {
  const response = await postRoom(JSON.stringify({ wordLimit: 20 }))
  return (await response.json()) as { code: string; hostToken: string }
}

function postClose(code: string, hostToken?: string) {
  return app.request(`/rooms/${code}/close`, {
    method: 'POST',
    headers: hostToken === undefined ? {} : { Authorization: `Bearer ${hostToken}` },
  })
}

describe('POST /rooms', () => {
  it('responds with a code and a host token', async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20 }))

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({
      code: expect.stringMatching(/^[A-Z]{4}$/),
      hostToken: expect.any(String),
    })
  })

  it.each([
    '{}',
    '{"wordLimit":0}',
    '{"wordLimit":451}',
    '{"wordLimit":2.5}',
    '{"wordLimit":"20"}',
    'null',
    'not json',
  ])('rejects the body %s', async (body) => {
    const response = await postRoom(body)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid-word-limit' })
  })
})

describe('POST /rooms with a chosen code', () => {
  it('creates the room with that code, in capitals', async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20, code: 'party' }))

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ code: 'PARTY' })
  })

  it.each(['"ABC"', '"AB-D"', '"PARTY25"', '"ABCDEFGHI"', '42', 'null'])('rejects the code %s', async (code) => {
    const response = await postRoom(`{"wordLimit":20,"code":${code}}`)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid-room-code' })
  })

  it('responds with 409 while the code is in use', async () => {
    await postRoom(JSON.stringify({ wordLimit: 20, code: 'PARTY' }))

    const response = await postRoom(JSON.stringify({ wordLimit: 20, code: 'PARTY' }))

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'room-code-in-use' })
  })
})

describe('GET /rooms/:code', () => {
  it('responds with the room, without its host token', async () => {
    const { code } = await createTestRoom()

    const response = await app.request(`/rooms/${code}`)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      code,
      wordLimit: 20,
      phoneWordLimit: null,
      status: 'open',
      wordCount: 0,
    })
  })

  it('responds with 404 for an unknown code', async () => {
    const response = await app.request('/rooms/ABCD')

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'room-not-found' })
  })
})

describe('POST /rooms/:code/close', () => {
  it('closes the room for its host', async () => {
    const { code, hostToken } = await createTestRoom()

    const response = await postClose(code, hostToken)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'closed' })
  })

  it.each([undefined, 'wrong'])('rejects the host token %s', async (hostToken) => {
    const { code } = await createTestRoom()

    const response = await postClose(code, hostToken)

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: 'wrong-host-token' })
  })

  it('responds with 404 for an unknown code', async () => {
    const response = await postClose('ABCD', 'any-token')

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: 'room-not-found' })
  })
})
