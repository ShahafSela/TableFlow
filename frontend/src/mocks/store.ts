import { ApiError } from '../services/errors'
import type {
  AvailabilityQuery,
  AvailabilityResult,
  CreateReservationInput,
  ManagerReservationAction,
  Reservation,
  Restaurant,
  RestaurantTable,
  UpdateRestaurantInput,
  UpdateTableInput,
} from '../services/types'
import { buildDemoReservations } from './demo'
import { restaurantSeeds, type RestaurantSeed } from './seed'

import { parseIsoDate, slotMinutes } from '../lib/dates'
import { isLive, NO_SHOW_GRACE_MINUTES } from '../lib/noShow'

function cloneRestaurant(restaurant: Restaurant): Restaurant {
  return { ...restaurant }
}

function cloneTable(table: RestaurantTable): RestaurantTable {
  return { ...table }
}

function cloneReservation(reservation: Reservation): Reservation {
  return { ...reservation }
}

const STORE_KEY = 'tableflow.mock.store.v4'

type StoreSnapshot = {
  restaurant: Restaurant
  tables: RestaurantTable[]
  reservations: Reservation[]
  nextTableNumber: number
  nextReservation: number
}

export function createMockStore(persist = false, seed: RestaurantSeed = restaurantSeeds[0]) {
  const { restaurantId } = seed
  const storeKey = `${STORE_KEY}.${restaurantId}`
  let restaurant = cloneRestaurant(seed.restaurant)
  let tables = seed.tables.map(cloneTable)
  const reservations = new Map<string, Reservation>()
  let nextTableNumber = tables.length + 1
  let nextReservation = 1

  function save() {
    if (!persist) {
      return
    }
    const snapshot: StoreSnapshot = {
      restaurant,
      tables,
      reservations: [...reservations.values()],
      nextTableNumber,
      nextReservation,
    }
    sessionStorage.setItem(storeKey, JSON.stringify(snapshot))
  }

  if (persist) {
    const raw = sessionStorage.getItem(storeKey)
    if (!raw) {
      // Browser mock mode starts with a realistic week of bookings; tests start empty.
      buildDemoReservations(restaurant, tables, restaurantId).forEach((reservation) => {
        reservations.set(reservation.reservationId, reservation)
      })
    }
    if (raw) {
      try {
        const snapshot = JSON.parse(raw) as StoreSnapshot
        restaurant = snapshot.restaurant
        tables = snapshot.tables
        snapshot.reservations.forEach((reservation) => {
          reservations.set(reservation.reservationId, reservation)
        })
        nextTableNumber = snapshot.nextTableNumber
        nextReservation = snapshot.nextReservation
      } catch {
        sessionStorage.removeItem(storeKey)
      }
    }
  }

  function getTable(tableId: string): RestaurantTable {
    const table = tables.find((item) => item.tableId === tableId)
    if (!table) {
      throw new ApiError(404, `Table ${tableId} was not found`)
    }
    return table
  }

  /** Like the API, a booking holds its table for the whole seating, not just its start time. */
  function isTaken(date: string, time: string, tableId: string, exceptId?: string): boolean {
    return [...reservations.values()].some(
      (item) =>
        isLive(item) &&
        item.reservationId !== exceptId &&
        item.date === date &&
        item.tableId === tableId &&
        Math.abs(slotMinutes(item.timeSlot) - slotMinutes(time)) < restaurant.slotDurationMinutes,
    )
  }

  function getReservation(reservationId: string): Reservation {
    const reservation = reservations.get(reservationId)
    if (!reservation) {
      throw new ApiError(404, `Reservation ${reservationId} was not found`)
    }
    return cloneReservation(reservation)
  }

  return {
    getRestaurant(): Restaurant {
      return cloneRestaurant(restaurant)
    },

    updateRestaurant(input: Omit<UpdateRestaurantInput, 'name'> & { name?: string }): Restaurant {
      restaurant = {
        name: input.name ?? restaurant.name,
        openHour: input.openHour,
        closeHour: input.closeHour,
        slotDurationMinutes: input.slotDurationMinutes,
        reminderHoursBefore: input.reminderHoursBefore ?? restaurant.reminderHoursBefore,
      }
      save()
      return cloneRestaurant(restaurant)
    },

    listTables(): RestaurantTable[] {
      return tables.map(cloneTable)
    },

    createTable(input: { tableNumber: number; minSeats: number; maxSeats: number }): RestaurantTable {
      const table: RestaurantTable = {
        tableId: String(nextTableNumber),
        tableNumber: input.tableNumber,
        minSeats: input.minSeats,
        maxSeats: input.maxSeats,
        isActive: true,
      }
      nextTableNumber += 1
      tables = [...tables, table]
      save()
      return cloneTable(table)
    },

    updateTable(tableId: string, input: Partial<UpdateTableInput>): RestaurantTable {
      const table = getTable(tableId)
      const updated: RestaurantTable = {
        ...table,
        ...input,
      }
      tables = tables.map((item) => (item.tableId === tableId ? updated : item))
      save()
      return cloneTable(updated)
    },

    getAvailability(query: AvailabilityQuery): AvailabilityResult {
      const isFree = (tableId: string) =>
        !isTaken(query.date, query.time, tableId, query.excludeReservationId)
      const availableTables = tables
        .filter(
          (table) =>
            table.isActive &&
            table.minSeats <= query.guests &&
            query.guests <= table.maxSeats &&
            isFree(table.tableId),
        )
        .map((table) => ({
          tableId: table.tableId,
          tableNumber: table.tableNumber,
          minSeats: table.minSeats,
          maxSeats: table.maxSeats,
        }))

      return {
        date: query.date,
        time: query.time,
        guests: query.guests,
        availableTables,
      }
    },

    createReservation(
      input: CreateReservationInput & { userId: string },
    ): Reservation {
      if (!input.tableId) {
        throw new ApiError(400, 'Missing required field: tableId')
      }

      const table = getTable(input.tableId)
      if (
        !table.isActive ||
        input.guests < table.minSeats ||
        input.guests > table.maxSeats
      ) {
        throw new ApiError(400, 'Selected table cannot seat this party')
      }

      if (isTaken(input.date, input.timeSlot, input.tableId)) {
        throw new ApiError(409, 'Table is already booked for this date and time slot')
      }

      const reservation: Reservation = {
        reservationId: `mock-${restaurantId.toLowerCase()}-${String(nextReservation).padStart(4, '0')}`,
        restaurantId,
        userId: input.userId,
        customerName: input.customerName,
        customerEmail: input.customerEmail ?? '',
        phone: input.phone,
        date: input.date,
        timeSlot: input.timeSlot,
        guests: input.guests,
        tableId: input.tableId,
        status: 'CONFIRMED',
        createdAt: new Date().toISOString(),
      }
      nextReservation += 1
      reservations.set(reservation.reservationId, reservation)
      save()
      return cloneReservation(reservation)
    },

    getReservation,

    hasReservation(reservationId: string): boolean {
      return reservations.has(reservationId)
    },

    listReservationsForUser(userId: string): Reservation[] {
      return [...reservations.values()]
        .filter((reservation) => reservation.userId === userId)
        .map(cloneReservation)
    },

    listReservationsInRange(from: string, to: string): Reservation[] {
      return [...reservations.values()]
        .filter((reservation) => reservation.date >= from && reservation.date <= to)
        .map(cloneReservation)
    },

    updateReservation(
      reservationId: string,
      userId: string,
      input: { date: string; timeSlot: string; guests: number; tableId: string },
    ): Reservation {
      const current = reservations.get(reservationId)
      if (!current || current.userId !== userId) {
        throw new ApiError(404, `Reservation ${reservationId} was not found`)
      }
      if (current.status === 'CANCELLED') {
        throw new ApiError(400, 'Cancelled reservations cannot be updated')
      }

      const table = getTable(input.tableId)
      if (!table.isActive || input.guests < table.minSeats || input.guests > table.maxSeats) {
        throw new ApiError(400, 'Selected table cannot seat this party')
      }

      if (isTaken(input.date, input.timeSlot, input.tableId, reservationId)) {
        throw new ApiError(409, 'Table is already booked for this date and time slot')
      }

      const updated: Reservation = {
        ...current,
        date: input.date,
        timeSlot: input.timeSlot,
        guests: input.guests,
        tableId: input.tableId,
      }
      reservations.set(reservationId, updated)
      save()
      return cloneReservation(updated)
    },

    cancelReservation(reservationId: string, userId: string): void {
      const current = reservations.get(reservationId)
      if (!current || current.userId !== userId) {
        throw new ApiError(404, `Reservation ${reservationId} was not found`)
      }
      current.status = 'CANCELLED'
      save()
    },

    markNoShow(reservationId: string, now: Date): Reservation {
      const current = reservations.get(reservationId)
      if (!current) {
        throw new ApiError(404, 'Reservation not found')
      }
      if (current.status !== 'CONFIRMED') {
        throw new ApiError(409, `Cannot mark as no-show from status ${current.status}`)
      }
      const start = parseIsoDate(current.date)
      start.setMinutes(slotMinutes(current.timeSlot) + NO_SHOW_GRACE_MINUTES)
      if (now.getTime() < start.getTime()) {
        throw new ApiError(400, 'Cannot mark as no-show before 15 minutes have passed')
      }
      current.status = 'NO_SHOW'
      save()
      return cloneReservation(current)
    },

    patchReservationAsManager(
      reservationId: string,
      action: ManagerReservationAction,
    ): Reservation {
      const current = reservations.get(reservationId)
      if (!current) {
        throw new ApiError(404, `Reservation ${reservationId} was not found`)
      }

      switch (action.action) {
        case 'CHECK_IN':
          current.status = 'CHECKED_IN'
          save()
          return cloneReservation(current)
        case 'CANCEL':
          current.status = 'CANCELLED'
          save()
          return cloneReservation(current)
        case 'UPDATE': {
          // Check before mutating so a rejected update leaves the booking untouched.
          if (isTaken(action.date, action.timeSlot, action.tableId, reservationId)) {
            throw new ApiError(409, 'Table is already booked for this date and time slot')
          }
          current.date = action.date
          current.timeSlot = action.timeSlot
          current.guests = action.guests
          current.tableId = action.tableId
          current.customerName = action.customerName
          current.phone = action.phone
          save()
          return cloneReservation(current)
        }
        default: {
          const exhaustive: never = action
          throw new ApiError(400, `Unsupported manager action: ${JSON.stringify(exhaustive)}`)
        }
      }
    },
  }
}

export type MockStore = ReturnType<typeof createMockStore>

/** One store per demo restaurant. `selectedId` is used when a call names no restaurant. */
export function createMockStores(persist: boolean, selectedId: () => string) {
  const stores = new Map(restaurantSeeds.map((seed) => [seed.restaurantId, createMockStore(persist, seed)]))

  return {
    entries: () => [...stores.entries()],
    of(restaurantId = selectedId()): MockStore {
      const store = stores.get(restaurantId)
      if (!store) throw new ApiError(404, `Restaurant '${restaurantId}' not found`)
      return store
    },
    holding(reservationId: string): MockStore {
      const store = [...stores.values()].find((item) => item.hasReservation(reservationId))
      if (!store) throw new ApiError(404, `Reservation ${reservationId} was not found`)
      return store
    },
  }
}

export type MockStores = ReturnType<typeof createMockStores>
