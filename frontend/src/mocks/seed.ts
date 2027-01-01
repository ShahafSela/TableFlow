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

export type RestaurantSeed = { restaurantId: string; restaurant: Restaurant; tables: RestaurantTable[] }

/** The demo restaurants, matching scripts/seed_data.py and scripts/insert_restaurants.py. */
export const restaurantSeeds: RestaurantSeed[] = [
  { restaurantId: 'MAIN', restaurant: seedRestaurant, tables: seedTables },
  {
    restaurantId: 'BSTLV',
    restaurant: { name: 'Burger Saloon Tel Aviv', openHour: '12:00', closeHour: '23:30', slotDurationMinutes: 90 },
    tables: [
      { tableId: '1', tableNumber: 1, minSeats: 2, maxSeats: 2, isActive: true },
      { tableId: '2', tableNumber: 2, minSeats: 2, maxSeats: 4, isActive: true },
      { tableId: '3', tableNumber: 3, minSeats: 4, maxSeats: 6, isActive: true },
      { tableId: '4', tableNumber: 4, minSeats: 6, maxSeats: 8, isActive: true },
    ],
  },
  {
    restaurantId: 'BSH',
    restaurant: { name: 'Burger Saloon Haifa', openHour: '11:00', closeHour: '22:30', slotDurationMinutes: 90 },
    tables: [
      { tableId: '1', tableNumber: 1, minSeats: 2, maxSeats: 2, isActive: true },
      { tableId: '2', tableNumber: 2, minSeats: 2, maxSeats: 4, isActive: true },
      { tableId: '3', tableNumber: 3, minSeats: 4, maxSeats: 4, isActive: true },
      { tableId: '4', tableNumber: 4, minSeats: 4, maxSeats: 6, isActive: true },
      { tableId: '5', tableNumber: 5, minSeats: 2, maxSeats: 4, isActive: false },
    ],
  },
]
