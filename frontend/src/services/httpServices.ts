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
      return client.request<AvailabilityResult>(`/availability?${params.toString()}`)
    },
  }
}

export function createHttpReservationCreate(
  client: ApiClient,
  restaurantId: string,
): Pick<ReservationService, 'create'> {
  return {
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
