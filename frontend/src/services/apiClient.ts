import { ApiError } from './errors'

type TokenProvider = () => Promise<string | null>

export function createApiClient(apiUrl: string, getIdToken: TokenProvider) {
  async function request<T>(path: string, init: RequestInit = {}, auth = false): Promise<T> {
    const headers = new Headers(init.headers)
    headers.set('Content-Type', 'application/json')

    if (auth) {
      const token = await getIdToken()
      if (!token) {
        throw new ApiError(401, 'Authentication required')
      }
      headers.set('Authorization', `Bearer ${token}`)
    }

    const response = await fetch(`${apiUrl}${path}`, {
      ...init,
      headers,
    })

    const text = await response.text()
    const body = text ? (JSON.parse(text) as { message?: string }) : {}

    if (!response.ok) {
      throw new ApiError(response.status, body.message ?? `Request failed with ${response.status}`)
    }

    return body as T
  }

  return { request }
}

export type ApiClient = ReturnType<typeof createApiClient>
