// Implements: F-01, F-02, F-03, F-06
import type { ApiClient } from './apiClient'
import type { AvailabilityService, ReservationService, RestaurantService } from './interfaces'
import type {
  AvailabilityQuery,
  AvailabilityResult,
  CreateReservationInput,
  CreateReservationResult,
  Reservation,
  Restaurant,
  UpdateReservationInput,
} from './types'

export function createHttpRestaurantService(client: ApiClient, restaurantId: string): RestaurantService {
  return {
    getRestaurant(): Promise<Restaurant> {
      return client.request<Restaurant>(`/restaurant?${new URLSearchParams({ restaurantId })}`)
    },
  }
}

export function createHttpAvailabilityService(client: ApiClient, restaurantId: string): AvailabilityService {
  return {
    getAvailability(query: AvailabilityQuery): Promise<AvailabilityResult> {
      const params = new URLSearchParams({
        restaurantId,
        date: query.date,
        time: query.time,
        guests: String(query.guests),
      })
      if (query.excludeReservationId) params.set('excludeReservationId', query.excludeReservationId)
      return client.request<AvailabilityResult>(`/availability?${params.toString()}`)
    },
  }
}

export function createHttpReservationService(client: ApiClient, restaurantId: string): ReservationService {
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
          body: JSON.stringify({ ...input, restaurantId }),
        },
        true,
      )
    },
  }
}
