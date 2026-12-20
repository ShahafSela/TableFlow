// Implements: F-01, F-02, F-08 (shared async loading for service calls)
import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { errorMessage } from './errors'

type Settled<T> = { key: string; data?: T; error?: string }

export type Resource<T> = {
  /** Latest successfully loaded value — may belong to a previous key while `loading`. */
  data: T | undefined
  error: string | null
  loading: boolean
  /** True once data for the current key has arrived. */
  fresh: boolean
  reload: () => void
}

/**
 * Loads `load()` whenever `key` changes. State is only set from promise callbacks,
 * so effects never trigger synchronous re-renders. Stale data is kept while the next
 * key loads, letting screens dim content instead of flashing skeletons.
 */
export function useResource<T>(load: () => Promise<T>, key: string): Resource<T> {
  const [nonce, setNonce] = useState(0)
  const [settled, setSettled] = useState<Settled<T>>({ key: '' })
  const [last, setLast] = useState<T | undefined>(undefined)
  const requestKey = `${key}::${nonce}`
  const run = useEffectEvent(load)

  useEffect(() => {
    let active = true
    run().then(
      (data) => {
        if (active) {
          setSettled({ key: requestKey, data })
          setLast(data)
        }
      },
      (caught: unknown) => {
        if (active) {
          setSettled({ key: requestKey, error: errorMessage(caught) })
        }
      },
    )
    return () => {
      active = false
    }
  }, [requestKey])

  const isCurrent = settled.key === requestKey
  const reload = useCallback(() => setNonce((value) => value + 1), [])

  return {
    data: isCurrent && settled.data !== undefined ? settled.data : last,
    error: isCurrent ? (settled.error ?? null) : null,
    loading: !isCurrent,
    fresh: isCurrent && settled.data !== undefined,
    reload,
  }
}
