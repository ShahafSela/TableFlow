import type { AuthUser } from '../services/types'

export const MOCK_PASSWORD = 'Password1'

export const mockUsers: Array<AuthUser & { password: string }> = [
  {
    sub: 'mock-customer-sub',
    email: 'customer@tableflow.local',
    groups: ['Customers'],
    password: MOCK_PASSWORD,
  },
  {
    sub: 'mock-manager-sub',
    email: 'manager@tableflow.local',
    groups: ['Managers'],
    password: MOCK_PASSWORD,
  },
]
