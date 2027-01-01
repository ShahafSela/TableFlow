// Implements: F-01, F-02, F-03, F-06, F-08, F-09, F-10, F-11
import type { ApiClient } from './apiClient'
import type { AdminService, AvailabilityService, ReservationService, RestaurantService } from './interfaces'
import type {
  AdminReservationsResult,
  AvailabilityQuery,
  AvailabilityResult,
  CreateReservationInput,
  CreateReservationResult,
  DayAvailabilityQuery,
  Reservation,
  Restaurant,
  RestaurantSummary,
  RestaurantTable,
  UpdateReservationInput,
} from './types'

export function createHttpRestaurantService(client: ApiClient, restaurantId: () => string): RestaurantService {
  return {
    async listRestaurants(): Promise<RestaurantSummary[]> {
      const result = await client.request<{ restaurants: RestaurantSummary[] }>('/restaurants')
      return result.restaurants
    },
    getRestaurant(id = restaurantId()): Promise<Restaurant> {
      return client.request<Restaurant>(`/restaurant?${new URLSearchParams({ restaurantId: id })}`)
    },
  }
}

export function createHttpAvailabilityService(client: ApiClient, restaurantId: () => string): AvailabilityService {
  const path = (query: DayAvailabilityQuery & { time?: string }) => {
    const params = new URLSearchParams({
      restaurantId: query.restaurantId ?? restaurantId(),
      date: query.date,
      guests: String(query.guests),
    })
    if (query.time) params.set('time', query.time)
    if (query.excludeReservationId) params.set('excludeReservationId', query.excludeReservationId)
    return `/availability?${params}`
  }

  return {
    getAvailability(query: AvailabilityQuery): Promise<AvailabilityResult> {
      return client.request<AvailabilityResult>(path(query))
    },
    async getOpenTimes({ date, guests, excludeReservationId, restaurantId: id }: DayAvailabilityQuery): Promise<string[]> {
      const query = { date, guests, excludeReservationId, restaurantId: id }
      return (await client.request<{ openTimes: string[] }>(path(query))).openTimes
    },
  }
}

export function createHttpReservationService(client: ApiClient, restaurantId: () => string): ReservationService {
  const byId = (id: string) => `/reservations/${encodeURIComponent(id)}`

  return {
    async listMine(): Promise<Reservation[]> {
      const result = await client.request<{ reservations: Reservation[] }>('/reservations/my', {}, true)
      return result.reservations
    },
    getById(id: string): Promise<Reservation> {
      return client.request<Reservation>(byId(id), {}, true)
    },
    update(id: string, input: UpdateReservationInput): Promise<Reservation> {
      return client.request<Reservation>(byId(id), { method: 'PUT', body: JSON.stringify(input) }, true)
    },
    async cancel(id: string): Promise<void> {
      await client.request(byId(id), { method: 'DELETE' }, true)
    },
    create(input: CreateReservationInput): Promise<CreateReservationResult> {
      return client.request<CreateReservationResult>(
        '/reservations',
        {
          method: 'POST',
          body: JSON.stringify({ ...input, restaurantId: input.restaurantId ?? restaurantId() }),
        },
        true,
      )
    },
  }
}

// Implements: F-08, F-09, F-10, F-11
export function createHttpAdminService(client: ApiClient, restaurantId: () => string): AdminService {
  const send = <T>(path: string, method: string, body?: object) =>
    client.request<T>(path, { method, body: body && JSON.stringify({ ...body, restaurantId: restaurantId() }) }, true)

  async function listTables(): Promise<RestaurantTable[]> {
    const params = new URLSearchParams({ restaurantId: restaurantId() })
    const result = await client.request<{ tables: RestaurantTable[] }>(`/admin/tables?${params}`, {}, true)
    return result.tables
  }

  return {
    listTables,
    listReservations(query): Promise<AdminReservationsResult> {
      const params = new URLSearchParams({ restaurantId: restaurantId(), from: query.from, to: query.to })
      return client.request<AdminReservationsResult>(`/admin/reservations?${params}`, {}, true)
    },
    async createTable(input) {
      // The API needs an id from the client. Use the table number unless a renumbered table still holds it.
      const ids = (await listTables()).map((table) => table.tableId)
      let tableId = String(input.tableNumber)
      if (ids.includes(tableId)) {
        tableId = String(Math.max(0, ...ids.map(Number).filter(Number.isInteger)) + 1)
      }
      await send('/admin/tables', 'POST', { ...input, tableId })
      return { ...input, tableId, isActive: true }
    },
    async updateTable(tableId, input) {
      await send(`/admin/tables/${encodeURIComponent(tableId)}`, 'PUT', input)
      return { ...input, tableId }
    },
    async updateRestaurant(input) {
      await send('/admin/restaurant', 'PUT', input)
      return { ...input }
    },
    async markNoShow(id) {
      await send(`/admin/reservations/${encodeURIComponent(id)}/no-show`, 'POST')
    },
    patchReservation(id, action) {
      return send<Reservation>(`/admin/reservations/${encodeURIComponent(id)}`, 'PATCH', action)
    },
  }
}
