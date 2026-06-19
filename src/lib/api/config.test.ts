/**
 * Basic test to verify test infrastructure is working.
 * Tests the shared API config module.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

describe('API Config', () => {
  const OLD_ENV = process.env

  beforeEach(() => {
    process.env = { ...OLD_ENV }
    // Clear module cache so each test gets fresh config
    vi.resetModules()
  })

  afterEach(() => {
    process.env = OLD_ENV
  })

  it('should use default backend URL when env var is not set', async () => {
    delete process.env.TRADEHUB_BACKEND_URL
    const { BACKEND_URL } = await import('./config')
    expect(BACKEND_URL).toBe('http://127.0.0.1:8765')
  })

  it('should use TRADEHUB_BACKEND_URL env var when set', async () => {
    process.env.TRADEHUB_BACKEND_URL = 'http://localhost:8888'
    const { BACKEND_URL } = await import('./config')
    expect(BACKEND_URL).toBe('http://localhost:8888')
  })

  it('should use default app URL when env var is not set', async () => {
    delete process.env.NEXT_PUBLIC_APP_URL
    const { APP_URL } = await import('./config')
    expect(APP_URL).toBe('http://localhost:3000')
  })

  it('should use NEXT_PUBLIC_APP_URL env var when set', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://trading.example.com'
    const { APP_URL } = await import('./config')
    expect(APP_URL).toBe('https://trading.example.com')
  })

  it('should use default timeout when env var is not set', async () => {
    delete process.env.TRADEHUB_TIMEOUT_MS
    const { BACKEND_TIMEOUT_MS } = await import('./config')
    expect(BACKEND_TIMEOUT_MS).toBe(10000)
  })

  it('should use TRADEHUB_TIMEOUT_MS env var when set', async () => {
    process.env.TRADEHUB_TIMEOUT_MS = '5000'
    const { BACKEND_TIMEOUT_MS } = await import('./config')
    expect(BACKEND_TIMEOUT_MS).toBe(5000)
  })
})
