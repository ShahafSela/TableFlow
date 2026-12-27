import { createMockStore } from '../mocks/store'
import { createApiClient } from './apiClient'
import { createCognitoAuthService } from './auth/cognitoAuthService'
import { createMockAuthService } from './auth/mockAuthService'
import type { RuntimeConfig } from './config'
import {
  createHttpAvailabilityService,
  createHttpReservationCreate,
  createHttpRestaurantService,
} from './httpServices'
import type { AppServices } from './interfaces'
import {
  createMockAdminService,
  createMockAvailabilityService,
  createMockReservationService,
  createMockRestaurantService,
} from './mockServices'

export function createServices(config: RuntimeConfig): AppServices {
  if (config.authMode === 'mock' && config.dataMode === 'live') {
    throw new Error(
      'mock authentication cannot be used against live authenticated API endpoints',
    )
  }

  const store = createMockStore(import.meta.env.MODE !== 'test')
  const auth =
    config.authMode === 'cognito'
      ? createCognitoAuthService({
          userPoolId: config.userPoolId ?? '',
          userPoolClientId: config.userPoolClientId ?? '',
          region: config.region,
        })
      : createMockAuthService()

  const mockReservations = createMockReservationService(store, auth)
  const mockAdmin = createMockAdminService(store, auth)

  if (config.dataMode === 'mock') {
    return {
      mode: { dataMode: 'mock', authMode: 'mock' },
      restaurant: createMockRestaurantService(store),
      availability: createMockAvailabilityService(store),
      reservations: mockReservations,
      admin: mockAdmin,
      auth,
    }
  }

  if (!config.apiUrl) {
    throw new Error('Live mode requires VITE_API_URL')
  }

  const client = createApiClient(config.apiUrl, () => auth.getIdToken())
  const liveCreate = createHttpReservationCreate(client, config.restaurantId)

  return {
    mode: { dataMode: 'live', authMode: 'cognito' },
    restaurant: createHttpRestaurantService(client, config.restaurantId),
    availability: createHttpAvailabilityService(client, config.restaurantId),
    reservations: {
      ...mockReservations,
      create: liveCreate.create,
    },
    admin: mockAdmin,
    auth,
  }
}
