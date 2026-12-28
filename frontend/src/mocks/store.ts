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
import { seedRestaurant, seedTables } from './seed'

import { parseIsoDate, slotMinutes } from '../lib/dates'
import { NO_SHOW_GRACE_MINUTES } from '../lib/noShow'

type LockKey = string

function lockKey(date: string, timeSlot: string, tableId: string): LockKey {
  return `${date}#${timeSlot}#${tableId}`
}

function cloneRestaurant(restaurant: Restaurant): Restaurant {
  return { ...restaurant }
}

function cloneTable(table: RestaurantTable): RestaurantTable {
  return { ...table }
}

function cloneReservation(reservation: Reservation): Reservation {
  return { ...reservation }
}

const STORE_KEY = 'tableflow.mock.store.v2'

type StoreSnapshot = {
  restaurant: Restaurant
  tables: RestaurantTable[]
  reservations: Reservation[]
  locks: Array<[LockKey, string]>
  nextTableNumber: number
  nextReservation: number
}

export function createMockStore(persist = false) {
  let restaurant = cloneRestaurant(seedRestaurant)
  let tables = seedTables.map(cloneTable)
  const reservations = new Map<string, Reservation>()
  const locks = new Map<LockKey, string>()
  let nextTableNumber = 7
  let nextReservation = 1

  function save() {
    if (!persist) {
      return
    }
    const snapshot: StoreSnapshot = {
      restaurant,
      tables,
      reservations: [...reservations.values()],
      locks: [...locks.entries()],
      nextTableNumber,
      nextReservation,
    }
    sessionStorage.setItem(STORE_KEY, JSON.stringify(snapshot))
  }

  if (persist) {
    const raw = sessionStorage.getItem(STORE_KEY)
    if (!raw) {
      // Browser mock mode starts with a realistic week of bookings; tests start empty.
      buildDemoReservations(restaurant, tables).forEach((reservation) => {
        reservations.set(reservation.reservationId, reservation)
        if (reservation.status !== 'CANCELLED' && reservation.status !== 'NO_SHOW') {
          locks.set(
            lockKey(reservation.date, reservation.timeSlot, reservation.tableId),
            reservation.reservationId,
          )
        }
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
        snapshot.locks.forEach(([key, reservationId]) => {
          locks.set(key, reservationId)
        })
        nextTableNumber = snapshot.nextTableNumber
        nextReservation = snapshot.nextReservation
      } catch {
        sessionStorage.removeItem(STORE_KEY)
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
      const isFree = (tableId: string) => {
        const holder = locks.get(lockKey(query.date, query.time, tableId))
        return holder === undefined || holder === query.excludeReservationId
      }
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

      const key = lockKey(input.date, input.timeSlot, input.tableId)
      if (locks.has(key)) {
        throw new ApiError(409, 'Table is already booked for this date and time slot')
      }

      const reservation: Reservation = {
        reservationId: `mock${String(nextReservation).padStart(4, '0')}`,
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
      locks.set(key, reservation.reservationId)
      save()
      return cloneReservation(reservation)
    },

    getReservation,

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

      const previousKey = lockKey(current.date, current.timeSlot, current.tableId)
      const nextKey = lockKey(input.date, input.timeSlot, input.tableId)
      locks.delete(previousKey)
      if (locks.has(nextKey)) {
        locks.set(previousKey, reservationId)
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
      locks.set(nextKey, reservationId)
      save()
      return cloneReservation(updated)
    },

    cancelReservation(reservationId: string, userId: string): void {
      const current = reservations.get(reservationId)
      if (!current || current.userId !== userId) {
        throw new ApiError(404, `Reservation ${reservationId} was not found`)
      }
      current.status = 'CANCELLED'
      locks.delete(lockKey(current.date, current.timeSlot, current.tableId))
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
      locks.delete(lockKey(current.date, current.timeSlot, current.tableId))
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
          locks.delete(lockKey(current.date, current.timeSlot, current.tableId))
          save()
          return cloneReservation(current)
        case 'UPDATE': {
          const previousKey = lockKey(current.date, current.timeSlot, current.tableId)
          const nextKey = lockKey(action.date, action.timeSlot, action.tableId)
          // Check before mutating so a rejected update leaves the booking untouched.
          if (nextKey !== previousKey && locks.has(nextKey)) {
            throw new ApiError(409, 'Table is already booked for this date and time slot')
          }
          locks.delete(previousKey)
          current.date = action.date
          current.timeSlot = action.timeSlot
          current.guests = action.guests
          current.tableId = action.tableId
          current.customerName = action.customerName
          current.phone = action.phone
          locks.set(nextKey, reservationId)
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
