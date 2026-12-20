import { describe, expect, it } from 'vitest'
import { app } from './app.ts'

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
