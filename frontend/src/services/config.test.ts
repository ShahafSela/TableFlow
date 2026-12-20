import { describe, expect, it } from 'vitest'
import { resolveRuntimeConfig } from './config'

describe('resolveRuntimeConfig', () => {
  it('defaults to mock data and mock auth when env is empty', () => {
    const config = resolveRuntimeConfig({})

    expect(config.dataMode).toBe('mock')
    expect(config.authMode).toBe('mock')
    expect(config.apiUrl).toBeNull()
  })

  it('stays in mock mode unless live mode is explicitly enabled', () => {
    const config = resolveRuntimeConfig({
      VITE_API_URL: 'https://example.execute-api.eu-north-1.amazonaws.com',
      VITE_USER_POOL_ID: 'eu-north-1_example',
      VITE_USER_POOL_CLIENT_ID: 'client123',
    })

    expect(config.dataMode).toBe('mock')
    expect(config.authMode).toBe('mock')
  })

  it('enables live APIs and Cognito only when mocks are disabled and required values exist', () => {
    const config = resolveRuntimeConfig({
      VITE_USE_MOCKS: 'false',
      VITE_API_URL: 'https://example.execute-api.eu-north-1.amazonaws.com',
      VITE_AWS_REGION: 'eu-north-1',
      VITE_USER_POOL_ID: 'eu-north-1_example',
      VITE_USER_POOL_CLIENT_ID: 'client123',
    })

    expect(config.dataMode).toBe('live')
    expect(config.authMode).toBe('cognito')
    expect(config.apiUrl).toBe('https://example.execute-api.eu-north-1.amazonaws.com')
  })

  it('rejects live mode without an API URL', () => {
    expect(() =>
      resolveRuntimeConfig({
        VITE_USE_MOCKS: 'false',
        VITE_USER_POOL_ID: 'eu-north-1_example',
        VITE_USER_POOL_CLIENT_ID: 'client123',
      }),
    ).toThrow(/VITE_API_URL/)
  })

  it('rejects live mode without Cognito pool settings', () => {
    expect(() =>
      resolveRuntimeConfig({
        VITE_USE_MOCKS: 'false',
        VITE_API_URL: 'https://example.execute-api.eu-north-1.amazonaws.com',
      }),
    ).toThrow(/Cognito/)
  })

  it('rejects mock authentication paired with live authenticated APIs', () => {
    expect(() =>
      resolveRuntimeConfig({
        VITE_USE_MOCKS: 'false',
        VITE_API_URL: 'https://example.execute-api.eu-north-1.amazonaws.com',
        VITE_AUTH_MODE: 'mock',
        VITE_USER_POOL_ID: 'eu-north-1_example',
        VITE_USER_POOL_CLIENT_ID: 'client123',
      }),
    ).toThrow(/mock authentication/)
  })
})
