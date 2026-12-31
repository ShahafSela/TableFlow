import { createMockStore } from '../mocks/store'
import { createApiClient } from './apiClient'
import { createCognitoAuthService } from './auth/cognitoAuthService'
import { createMockAuthService } from './auth/mockAuthService'
import type { RuntimeConfig } from './config'
import {
  createHttpAdminService,
  createHttpAvailabilityService,
  createHttpReservationService,
  createHttpRestaurantService,
} from './httpServices'
import type { AppServices } from './interfaces'
import {
  createMockAdminService,
  createMockAvailabilityService,
  createMockReservationService,
  createMockRestaurantService,
} from './mockServices'
import { createRestaurantSelection } from './selection'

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

  if (config.dataMode === 'mock') {
    return {
      // The mock store holds one restaurant, so there is nothing to remember.
      selection: { get: () => config.restaurantId, set: () => {}, subscribe: () => () => {} },
      mode: { dataMode: 'mock', authMode: 'mock' },
      restaurant: createMockRestaurantService(store, config.restaurantId),
      availability: createMockAvailabilityService(store),
      reservations: createMockReservationService(store, auth),
      admin: createMockAdminService(store, auth),
      auth,
    }
  }

  if (!config.apiUrl) {
    throw new Error('Live mode requires VITE_API_URL')
  }

  const client = createApiClient(config.apiUrl, () => auth.getIdToken())
  const selection = createRestaurantSelection(config.restaurantId)
  return {
    selection,
    mode: { dataMode: 'live', authMode: 'cognito' },
    restaurant: createHttpRestaurantService(client, selection.get),
    availability: createHttpAvailabilityService(client, selection.get),
    reservations: createHttpReservationService(client, selection.get),
    admin: createHttpAdminService(client, selection.get),
    auth,
  }
}
