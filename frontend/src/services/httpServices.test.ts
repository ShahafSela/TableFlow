import { describe, expect, it, vi } from 'vitest'
import type { ApiClient } from './apiClient'
import { createHttpAvailabilityService, createHttpReservationService, createHttpRestaurantService } from './httpServices'

describe('http services', () => {
  it('scope every request to the configured restaurant', async () => {
    const request = vi.fn().mockResolvedValue({})
    const client = { request } as unknown as ApiClient

    await createHttpRestaurantService(client, 'BSTLV').getRestaurant()
    await createHttpAvailabilityService(client, 'BSTLV').getAvailability({ date: '2026-12-24', time: '20:00', guests: 2 })
    await createHttpReservationService(client, 'BSTLV').create({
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

  it('reads and changes the signed-in customer reservations with a token', async () => {
    const request = vi.fn().mockResolvedValue({ reservations: [] })
    const reservations = createHttpReservationService({ request } as unknown as ApiClient, 'BSTLV')

    await expect(reservations.listMine()).resolves.toEqual([])
    await reservations.getById('abc12345')
    await reservations.update('abc12345', { date: '2026-12-24', timeSlot: '20:00', guests: 2, tableId: '1' })
    await reservations.cancel('abc12345')

    expect(request.mock.calls.map(([path, init, auth]) => [path, init.method ?? 'GET', auth])).toEqual([
      ['/reservations/my', 'GET', true],
      ['/reservations/abc12345', 'GET', true],
      ['/reservations/abc12345', 'PUT', true],
      ['/reservations/abc12345', 'DELETE', true],
    ])
  })
})
