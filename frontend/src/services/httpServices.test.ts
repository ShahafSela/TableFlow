import { describe, expect, it, vi } from 'vitest'
import type { ApiClient } from './apiClient'
import { createHttpAdminService, createHttpAvailabilityService, createHttpReservationService, createHttpRestaurantService } from './httpServices'

describe('http services', () => {
  it('scope every request to the configured restaurant', async () => {
    const request = vi.fn().mockResolvedValue({})
    const client = { request } as unknown as ApiClient

    await createHttpRestaurantService(client, () => 'BSTLV').getRestaurant()
    await createHttpAvailabilityService(client, () => 'BSTLV').getAvailability({ date: '2026-12-24', time: '20:00', guests: 2 })
    await createHttpReservationService(client, () => 'BSTLV').create({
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

  it('lists restaurants and lets a booking override the selected one', async () => {
    const request = vi.fn().mockResolvedValue({ restaurants: [{ restaurantId: 'BSH', name: 'Haifa' }] })
    const client = { request } as unknown as ApiClient

    await expect(createHttpRestaurantService(client, () => 'BSTLV').listRestaurants()).resolves.toHaveLength(1)
    await createHttpRestaurantService(client, () => 'BSTLV').getRestaurant('BSH')
    await createHttpAvailabilityService(client, () => 'BSTLV').getAvailability({
      date: '2026-12-24', time: '20:00', guests: 2, restaurantId: 'BSH',
    })

    expect(request.mock.calls[0][0]).toBe('/restaurants')
    expect(request.mock.calls[1][0]).toBe('/restaurant?restaurantId=BSH')
    expect(request.mock.calls[2][0]).toContain('restaurantId=BSH')
  })

  it('books at the restaurant named in the booking, not the selected one', async () => {
    const request = vi.fn().mockResolvedValue({})
    await createHttpReservationService({ request } as unknown as ApiClient, () => 'BSTLV').create({
      restaurantId: 'BSH', customerName: 'Dana', phone: '0501234567', date: '2026-12-24', timeSlot: '20:00', guests: 2, tableId: '1',
    })
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ restaurantId: 'BSH' })
  })

  it('asks for the open times of a whole day in one request', async () => {
    const request = vi.fn().mockResolvedValue({ openTimes: ['18:00', '18:15'] })
    const service = createHttpAvailabilityService({ request } as unknown as ApiClient, () => 'BSTLV')

    await expect(service.getOpenTimes({ date: '2026-12-24', guests: 2, excludeReservationId: 'abc' })).resolves.toEqual(['18:00', '18:15'])
    expect(request.mock.calls).toEqual([
      ['/availability?restaurantId=BSTLV&date=2026-12-24&guests=2&excludeReservationId=abc'],
    ])
  })

  it('reads and changes the signed-in customer reservations with a token', async () => {
    const request = vi.fn().mockResolvedValue({ reservations: [] })
    const reservations = createHttpReservationService({ request } as unknown as ApiClient, () => 'BSTLV')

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

  it('sends every manager request with a token and the restaurant', async () => {
    const request = vi.fn().mockResolvedValue({ tables: [] })
    const admin = createHttpAdminService({ request } as unknown as ApiClient, () => 'BSTLV')

    await admin.listTables()
    await admin.listReservations({ from: '2026-12-24', to: '2026-12-30' })
    await admin.updateTable('a/1', { tableNumber: 1, minSeats: 1, maxSeats: 2, isActive: false })
    await admin.updateRestaurant({ name: 'Cafe', openHour: '12:00', closeHour: '22:00', slotDurationMinutes: 90 })
    await admin.markNoShow('abc12345')
    await admin.patchReservation('abc12345', { action: 'CHECK_IN' })

    expect(request.mock.calls.map(([path, init, auth]) => [path, init.method ?? 'GET', auth])).toEqual([
      ['/admin/tables?restaurantId=BSTLV', 'GET', true],
      ['/admin/reservations?restaurantId=BSTLV&from=2026-12-24&to=2026-12-30', 'GET', true],
      ['/admin/tables/a%2F1', 'PUT', true],
      ['/admin/restaurant', 'PUT', true],
      ['/admin/reservations/abc12345/no-show', 'POST', true],
      ['/admin/reservations/abc12345', 'PATCH', true],
    ])
    expect(JSON.parse(request.mock.calls[2][1].body)).toEqual({
      restaurantId: 'BSTLV', tableNumber: 1, minSeats: 1, maxSeats: 2, isActive: false,
    })
    expect(JSON.parse(request.mock.calls[3][1].body)).toMatchObject({ restaurantId: 'BSTLV', name: 'Cafe' })
    expect(JSON.parse(request.mock.calls[5][1].body)).toEqual({ restaurantId: 'BSTLV', action: 'CHECK_IN' })
  })

  it.each([
    { held: ['1', '2'], tableNumber: 5, expected: '5' },
    { held: ['1', '3', 'patio'], tableNumber: 3, expected: '4' },
  ])('gives a new table an unused id ($expected)', async ({ held, tableNumber, expected }) => {
    const request = vi.fn().mockResolvedValue({ tables: held.map((tableId) => ({ tableId })) })
    const admin = createHttpAdminService({ request } as unknown as ApiClient, () => 'BSTLV')

    const created = await admin.createTable({ tableNumber, minSeats: 2, maxSeats: 4 })

    expect(created.tableId).toBe(expected)
    expect(JSON.parse(request.mock.calls[1][1].body)).toMatchObject({ restaurantId: 'BSTLV', tableId: expected, tableNumber })
  })
})
