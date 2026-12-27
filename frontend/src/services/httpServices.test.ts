import { describe, expect, it, vi } from 'vitest'
import type { ApiClient } from './apiClient'
import { createHttpAvailabilityService, createHttpReservationCreate, createHttpRestaurantService } from './httpServices'

describe('http services', () => {
  it('scope every request to the configured restaurant', async () => {
    const request = vi.fn().mockResolvedValue({})
    const client = { request } as unknown as ApiClient

    await createHttpRestaurantService(client, 'BSTLV').getRestaurant()
    await createHttpAvailabilityService(client, 'BSTLV').getAvailability({ date: '2026-12-24', time: '20:00', guests: 2 })
    await createHttpReservationCreate(client, 'BSTLV').create({
      customerName: 'Dana',
      phone: '0501234567',
      date: '2026-12-24',
      timeSlot: '20:00',
      guests: 2,
      tableId: '1',
    })

    expect(request.mock.calls[0][0]).toBe('/restaurant?restaurantId=BSTLV')
    expect(request.mock.calls[1][0]).toContain('restaurantId=BSTLV')
    expect(JSON.parse(request.mock.calls[2][1].body)).toMatchObject({ restaurantId: 'BSTLV', tableId: '1' })
  })
})
