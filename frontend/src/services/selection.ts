// Implements: F-01 (remembers which restaurant was picked)
import type { RestaurantSelection } from './interfaces'

const STORAGE_KEY = 'tableflow.restaurantId'

export function createRestaurantSelection(fallbackId: string): RestaurantSelection {
  const listeners = new Set<() => void>()
  let current = localStorage.getItem(STORAGE_KEY) || fallbackId

  return {
    get: () => current,
    set(restaurantId) {
      current = restaurantId
      localStorage.setItem(STORAGE_KEY, restaurantId)
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
