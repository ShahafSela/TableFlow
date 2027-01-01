import { describe, expect, it } from 'vitest'
import { resolveRuntimeConfig } from './config'
import { createServices } from './createServices'

describe('createServices', () => {
  it('returns mock implementations for every domain in default mock mode', async () => {
    const services = createServices(resolveRuntimeConfig({}))
    const restaurant = await services.restaurant.getRestaurant()
    const session = await services.auth.signIn({
      email: 'customer@tableflow.local',
      password: 'Password1',
    })

    expect(services.mode.dataMode).toBe('mock')
    expect(services.mode.authMode).toBe('mock')
    expect(restaurant.name).toBe('Cafe Lin')
    expect(session.groups).toContain('Customers')
  })

  it('shares one mock store across availability, booking, and manager actions', async () => {
    const services = createServices(resolveRuntimeConfig({}))
    await services.auth.signIn({
      email: 'customer@tableflow.local',
      password: 'Password1',
    })

    const availability = await services.availability.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })
    const tableId = availability.availableTables[0]!.tableId

    await services.reservations.create({
      customerName: 'Ada Lovelace',
      phone: '0501234567',
      date: '2026-12-21',
      timeSlot: '18:00',
      guests: 2,
      tableId,
    })

    const afterBooking = await services.availability.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })
    expect(afterBooking.availableTables.map((table) => table.tableId)).not.toContain(tableId)

    await services.auth.signOut()
    await services.auth.signIn({
      email: 'manager@tableflow.local',
      password: 'Password1',
    })
    const table = (await services.admin.listTables()).find((item) => item.tableId === tableId)!
    await services.admin.updateTable(tableId, { ...table, isActive: false })

    const afterDeactivate = await services.availability.getAvailability({
      date: '2026-12-22',
      time: '18:00',
      guests: 2,
    })
    expect(afterDeactivate.availableTables.map((table) => table.tableId)).not.toContain(tableId)
  })

  it('keeps the bookings of each demo restaurant apart', async () => {
    const services = createServices(resolveRuntimeConfig({}))
    await services.auth.signIn({ email: 'customer@tableflow.local', password: 'Password1' })
    const names = (await services.restaurant.listRestaurants()).map((item) => item.name)
    expect(names).toEqual(['Burger Saloon Haifa', 'Burger Saloon Tel Aviv', 'Cafe Lin'])

    const slot = { date: '2026-12-21', guests: 2 }
    const booked = await services.reservations.create({
      ...slot, restaurantId: 'BSH', timeSlot: '18:00', customerName: 'Ada', phone: '0501234567', tableId: '1',
    })
    const freeAt = async (restaurantId: string) =>
      (await services.availability.getAvailability({ ...slot, time: '18:00', restaurantId })).availableTables.map((table) => table.tableId)

    expect(await freeAt('BSH')).not.toContain('1')
    expect(await freeAt('MAIN')).toContain('1')
    expect(await services.reservations.getById(booked.reservationId)).toMatchObject({ restaurantId: 'BSH' })
    await expect(services.restaurant.getRestaurant('NOPE')).rejects.toMatchObject({ status: 404 })
  })

  it('requires a selected tableId when creating a reservation', async () => {
    const services = createServices(resolveRuntimeConfig({}))
    await services.auth.signIn({
      email: 'customer@tableflow.local',
      password: 'Password1',
    })

    await expect(
      services.reservations.create({
        customerName: 'Ada Lovelace',
        phone: '0501234567',
        date: '2026-12-21',
        timeSlot: '18:00',
        guests: 2,
        tableId: '',
      }),
    ).rejects.toThrow(/tableId/)
  })
})
