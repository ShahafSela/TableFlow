// Implements: F-01, F-02, F-03, F-06, F-08, F-09, F-10 (mock services)
import { addDays, slotMinutes } from '../lib/dates'
import { isLive } from '../lib/noShow'
import { generateTimeSlots } from '../lib/slots'
import { slotStarted } from '../features/booking/slotRules'
import { ApiError } from './errors'
import type {
  AdminService,
  AuthService,
  AvailabilityService,
  ReservationService,
  RestaurantService,
} from './interfaces'
import type { MockStores } from '../mocks/store'
import type {
  CreateReservationInput,
  ManagerReservationAction,
} from './types'

async function requireSession(auth: AuthService) {
  const session = await auth.getSession()
  if (!session) {
    throw new ApiError(401, 'Authentication required')
  }
  return session
}

export function createMockRestaurantService(stores: MockStores): RestaurantService {
  return {
    async listRestaurants() {
      return stores
        .entries()
        .map(([restaurantId, store]) => {
          const { name, openHour, closeHour } = store.getRestaurant()
          return { restaurantId, name, openHour, closeHour }
        })
        .sort((a, b) => a.name.localeCompare(b.name))
    },
    async getRestaurant(restaurantId) {
      return stores.of(restaurantId).getRestaurant()
    },
  }
}

export function createMockAvailabilityService(stores: MockStores): AvailabilityService {
  return {
    async getAvailability(query) {
      return stores.of(query.restaurantId).getAvailability(query)
    },
    async getOpenTimes(query) {
      const store = stores.of(query.restaurantId)
      return generateTimeSlots(store.getRestaurant()).filter(
        (time) =>
          !slotStarted(query.date, time, new Date()) &&
          store.getAvailability({ ...query, time }).availableTables.length > 0,
      )
    },
  }
}

export function createMockReservationService(
  stores: MockStores,
  auth: AuthService,
): ReservationService {
  return {
    async create(input: CreateReservationInput) {
      if (!input.tableId) {
        throw new ApiError(400, 'Missing required field: tableId')
      }
      const session = await requireSession(auth)
      const reservation = stores.of(input.restaurantId).createReservation({
        ...input,
        userId: session.sub,
        customerEmail: input.customerEmail ?? session.email,
      })
      return {
        message: 'Reservation confirmed',
        reservationId: reservation.reservationId,
        date: reservation.date,
        timeSlot: reservation.timeSlot,
        tableId: reservation.tableId,
        guests: reservation.guests,
      }
    },

    async listMine() {
      const session = await requireSession(auth)
      return stores.entries().flatMap(([, store]) => store.listReservationsForUser(session.sub))
    },

    async getById(id: string) {
      const session = await requireSession(auth)
      const reservation = stores.holding(id).getReservation(id)
      if (reservation.userId !== session.sub) {
        throw new ApiError(404, `Reservation ${id} was not found`)
      }
      return reservation
    },

    async update(id, input) {
      const session = await requireSession(auth)
      return stores.holding(id).updateReservation(id, session.sub, input)
    },

    async cancel(id: string) {
      const session = await requireSession(auth)
      stores.holding(id).cancelReservation(id, session.sub)
    },
  }
}

export function createMockAdminService(stores: MockStores, auth: AuthService): AdminService {
  async function requireManager() {
    const session = await requireSession(auth)
    if (!session.groups.includes('Managers')) {
      throw new ApiError(403, 'Managers group membership required')
    }
    return session
  }

  return {
    async listReservations(query) {
      await requireManager()
      const store = stores.of()
      const reservations = store.listReservationsInRange(query.from, query.to)
      const activeIds = new Set(store.listTables().filter((table) => table.isActive).map((table) => table.tableId))
      const { openHour, closeHour, slotDurationMinutes } = store.getRestaurant()
      const capacity = activeIds.size * (slotMinutes(closeHour) - slotMinutes(openHour))
      const dates: string[] = []
      for (let date = query.from; date <= query.to; date = addDays(date, 1)) dates.push(date)
      return {
        reservations,
        occupancy: dates.map((date) => {
          const booked = reservations.filter((reservation) => reservation.date === date && isLive(reservation))
          const minutes = booked.filter((reservation) => activeIds.has(reservation.tableId)).length * slotDurationMinutes
          return {
            date,
            bookedTables: booked.length,
            activeTables: activeIds.size,
            percent: capacity <= 0 ? 0 : Math.min(100, Math.round((minutes / capacity) * 100)),
          }
        }),
      }
    },

    async patchReservation(id: string, action: ManagerReservationAction) {
      await requireManager()
      return stores.of().patchReservationAsManager(id, action)
    },

    async markNoShow(id: string) {
      await requireManager()
      stores.of().markNoShow(id, new Date())
    },

    async listTables() {
      await requireManager()
      return stores.of().listTables()
    },

    async createTable(input) {
      await requireManager()
      return stores.of().createTable(input)
    },

    async updateTable(tableId, input) {
      await requireManager()
      return stores.of().updateTable(tableId, input)
    },

    async updateRestaurant(input) {
      await requireManager()
      return stores.of().updateRestaurant(input)
    },
  }
}
