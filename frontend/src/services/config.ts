export type DataMode = 'mock' | 'live'
export type AuthMode = 'mock' | 'cognito'

export type RuntimeEnv = {
  VITE_USE_MOCKS?: string
  VITE_API_URL?: string
  VITE_AWS_REGION?: string
  VITE_USER_POOL_ID?: string
  VITE_USER_POOL_CLIENT_ID?: string
  VITE_AUTH_MODE?: string
}

export type RuntimeConfig = {
  dataMode: DataMode
  authMode: AuthMode
  apiUrl: string | null
  region: string
  userPoolId: string | null
  userPoolClientId: string | null
}

function readEnv(env: RuntimeEnv, key: keyof RuntimeEnv): string {
  return env[key]?.trim() ?? ''
}

function mocksEnabled(env: RuntimeEnv): boolean {
  const value = readEnv(env, 'VITE_USE_MOCKS').toLowerCase()
  return value !== 'false' && value !== '0'
}

export function resolveRuntimeConfig(env: RuntimeEnv = import.meta.env): RuntimeConfig {
  const region = readEnv(env, 'VITE_AWS_REGION') || 'eu-north-1'
  const apiUrl = readEnv(env, 'VITE_API_URL') || null
  const userPoolId = readEnv(env, 'VITE_USER_POOL_ID') || null
  const userPoolClientId = readEnv(env, 'VITE_USER_POOL_CLIENT_ID') || null

  if (mocksEnabled(env)) {
    return {
      dataMode: 'mock',
      authMode: 'mock',
      apiUrl,
      region,
      userPoolId,
      userPoolClientId,
    }
  }

  if (readEnv(env, 'VITE_AUTH_MODE').toLowerCase() === 'mock') {
    throw new Error(
      'mock authentication cannot be used against live authenticated API endpoints',
    )
  }

  if (!apiUrl) {
    throw new Error('Live mode requires VITE_API_URL')
  }

  if (!userPoolId || !userPoolClientId) {
    throw new Error('Live mode requires Cognito VITE_USER_POOL_ID and VITE_USER_POOL_CLIENT_ID')
  }

  return {
    dataMode: 'live',
    authMode: 'cognito',
    apiUrl,
    region,
    userPoolId,
    userPoolClientId,
  }
}
