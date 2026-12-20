// Implements: F-07 (safe post-sign-in redirect carried across login, sign-up and verification)

/** Only same-app paths are followed; anything else is dropped. */
export function safeNext(value: string | null): string | null {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : null
}

export function authPath(path: string, params: Record<string, string | null>): string {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value)
  })
  const text = query.toString()
  return text ? `${path}?${text}` : path
}
