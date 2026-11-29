import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'demo-api-key')
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'demo-metroai.firebaseapp.com')
  vi.stubEnv('VITE_FIREBASE_APP_ID', 'demo-metroai')
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'demo-metroai')
  vi.stubEnv('VITE_USE_FIREBASE_EMULATORS', 'true')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('browser Firebase mode', () => {
  it.each(['localhost', '127.0.0.1', '[::1]'])('allows explicitly selected demo emulators on %s', async (hostname) => {
    vi.stubGlobal('location', { hostname })
    const config = await import('./firebase')
    expect(config.firebaseEmulated).toBe(true)
    expect(config.firebaseConfigured).toBe(true)
  })

  it.each(['localhost.example.test', '192.168.1.2', '', undefined])('disables demo Firebase on non-loopback origin %s', async (hostname) => {
    vi.stubGlobal('location', hostname === undefined ? undefined : { hostname })
    const config = await import('./firebase')
    expect(config.firebaseEmulated).toBe(false)
    expect(config.firebaseConfigured).toBe(false)
  })

  it('rejects a non-demo project when emulator mode is selected, even on loopback', async () => {
    vi.stubGlobal('location', { hostname: '127.0.0.1' })
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'production-firebase-project')
    const config = await import('./firebase')
    expect(config.firebaseEmulated).toBe(false)
    expect(config.firebaseConfigured).toBe(false)
  })

  it('keeps normal Firebase configuration when emulator mode is off', async () => {
    vi.stubGlobal('location', { hostname: 'preview.example.test' })
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'production-firebase-project')
    vi.stubEnv('VITE_USE_FIREBASE_EMULATORS', undefined)
    const config = await import('./firebase')
    expect(config.firebaseEmulated).toBe(false)
    expect(config.firebaseConfigured).toBe(true)
  })
})
