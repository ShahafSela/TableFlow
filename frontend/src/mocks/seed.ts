import type { Restaurant, RestaurantTable } from '../services/types'

export const seedRestaurant: Restaurant = {
  name: 'Cafe Lin',
  openHour: '12:00',
  closeHour: '23:00',
  slotDurationMinutes: 90,
}

export const seedTables: RestaurantTable[] = [
  { tableId: '1', tableNumber: 1, minSeats: 1, maxSeats: 2, isActive: true },
  { tableId: '2', tableNumber: 2, minSeats: 1, maxSeats: 2, isActive: true },
  { tableId: '3', tableNumber: 3, minSeats: 2, maxSeats: 4, isActive: true },
  { tableId: '4', tableNumber: 4, minSeats: 2, maxSeats: 4, isActive: true },
  { tableId: '5', tableNumber: 5, minSeats: 4, maxSeats: 6, isActive: true },
  { tableId: '6', tableNumber: 6, minSeats: 4, maxSeats: 8, isActive: true },
]
