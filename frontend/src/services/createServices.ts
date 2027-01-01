import { createMockStores } from '../mocks/store'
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

  const auth =
    config.authMode === 'cognito'
      ? createCognitoAuthService({
          userPoolId: config.userPoolId ?? '',
          userPoolClientId: config.userPoolClientId ?? '',
          region: config.region,
        })
      : createMockAuthService()

  const selection = createRestaurantSelection(config.restaurantId)
  if (config.dataMode === 'mock') {
    const stores = createMockStores(import.meta.env.MODE !== 'test', selection.get)
    return {
      selection,
      mode: { dataMode: 'mock', authMode: 'mock' },
      restaurant: createMockRestaurantService(stores),
      availability: createMockAvailabilityService(stores),
      reservations: createMockReservationService(stores, auth),
      admin: createMockAdminService(stores, auth),
      auth,
    }
  }

  if (!config.apiUrl) {
    throw new Error('Live mode requires VITE_API_URL')
  }

  const client = createApiClient(config.apiUrl, () => auth.getIdToken())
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
