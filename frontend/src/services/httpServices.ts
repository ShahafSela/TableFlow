// Implements: F-01, F-02, F-03
import type { ApiClient } from './apiClient'
import type { AvailabilityService, ReservationService, RestaurantService } from './interfaces'
import type {
  AvailabilityQuery,
  AvailabilityResult,
  CreateReservationInput,
  CreateReservationResult,
  Restaurant,
} from './types'

export function createHttpRestaurantService(client: ApiClient): RestaurantService {
  return {
    getRestaurant(): Promise<Restaurant> {
      return client.request<Restaurant>('/restaurant')
    },
  }
}

export function createHttpAvailabilityService(client: ApiClient): AvailabilityService {
  return {
    getAvailability(query: AvailabilityQuery): Promise<AvailabilityResult> {
      const params = new URLSearchParams({
        date: query.date,
        time: query.time,
        guests: String(query.guests),
      })
      return client.request<AvailabilityResult>(`/availability?${params.toString()}`)
    },
  }
}

export function createHttpReservationCreate(
  client: ApiClient,
): Pick<ReservationService, 'create'> {
  return {
    create(input: CreateReservationInput): Promise<CreateReservationResult> {
      return client.request<CreateReservationResult>(
        '/reservations',
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
        true,
      )
    },
  }
}
