// Implements: F-01 (the selected restaurant, re-rendering when it changes)
import { useSyncExternalStore } from 'react'
import { useServices } from './useServices'

export function useRestaurantId() {
  const { selection } = useServices()
  return useSyncExternalStore(selection.subscribe, selection.get)
}
