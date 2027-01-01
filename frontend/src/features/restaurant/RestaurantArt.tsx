// Implements: F-01 (picks the illustration of a restaurant)
import { restaurantCard } from '../../content/restaurant'
import { BurgerArt } from './BurgerArt'
import { PlateArt } from './PlateArt'

export function RestaurantArt({ restaurantId, className }: { restaurantId: string; className?: string }) {
  const Art = restaurantCard(restaurantId).art === 'burger' ? BurgerArt : PlateArt
  return <Art className={className} />
}
