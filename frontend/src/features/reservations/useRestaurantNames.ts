// Implements: F-06 (name the restaurant of each reservation)
import { useServices } from '../../app/useServices'
import { useResource } from '../../lib/useResource'

export function useRestaurantNames() {
  const { restaurant } = useServices()
  const list = useResource(() => restaurant.listRestaurants(), 'restaurant-names')
  return (restaurantId?: string) => list.data?.find((item) => item.restaurantId === restaurantId)?.name
}
