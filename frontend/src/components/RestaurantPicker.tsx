// Implements: F-01, F-08 (switch between restaurants)
import { useEffect } from 'react'
import { useRestaurantId } from '../app/useRestaurantId'
import { useServices } from '../app/useServices'
import { useResource } from '../lib/useResource'
import styles from './ui.module.css'

export function RestaurantPicker() {
  const { restaurant, selection } = useServices()
  const selected = useRestaurantId()
  const list = useResource(() => restaurant.listRestaurants(), 'restaurants')
  const options = list.data

  useEffect(() => {
    // A remembered or configured restaurant may no longer exist.
    if (options?.length && !options.some((option) => option.restaurantId === selected)) {
      selection.set(options[0].restaurantId)
    }
  }, [options, selected, selection])

  if (!options || options.length < 2) return null

  return (
    <label className={styles.picker}>
      <span>מסעדה</span>
      <select value={selected} onChange={(event) => selection.set(event.target.value)}>
        {options.map((option) => (
          <option key={option.restaurantId} value={option.restaurantId}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  )
}
